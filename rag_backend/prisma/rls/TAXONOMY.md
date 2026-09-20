# RLS scoping taxonomy - all 91 tables

Phase 3 of the project-centric RBAC rollout. This is the design input for
the policy generator (`prisma/rls/generate.ts`). Nothing here touches the
database; policies are emitted and applied per-cluster in Phase 4+.

## The claim contract

Every RLS-scoped query runs inside a transaction that first executes
`set_config('request.jwt.claims', '<json>', true)`. Policies read it with
`current_setting('request.jwt.claims', true)::json ->> '<key>'`.

| key | source | example |
|---|---|---|
| `empno` | `User.employee_id` | `ORG-001` |
| `role` | `User.role` | `EMPLOYEE` \| `HR` \| `ADMIN` |
| `department_id` | `User.department_id` | `dept-pmg`, `dept-hr`, `dept-fin` |
| `email` | `User.email` | `x@example.com` |

A helper SQL function set is emitted once and reused by every policy:

```sql
create schema if not exists rls;

create or replace function rls.claim(k text) returns text
  language sql stable as
  $$ select nullif(current_setting('request.jwt.claims', true), '')::json ->> k $$;

create or replace function rls.empno()   returns text language sql stable as $$ select rls.claim('empno') $$;
create or replace function rls.role()    returns text language sql stable as $$ select coalesce(rls.claim('role'), 'EMPLOYEE') $$;
create or replace function rls.dept()    returns text language sql stable as $$ select rls.claim('department_id') $$;
create or replace function rls.is_admin() returns boolean language sql stable as $$ select rls.claim('role') = 'ADMIN' $$;

-- Is the caller an active HR-department user? (mirrors rbac.ts isHrDepartmentUser)
create or replace function rls.is_hr() returns boolean language sql stable as
  $$ select rls.claim('role') = 'HR' and rls.claim('department_id') = 'dept-hr' $$;

-- Project access: does the caller hold an active grant on this project id,
-- at or above the given visibility level?
create or replace function rls.project_visible(pid text, min_level text default 'Basic')
  returns boolean language sql stable as $$
  select exists (
    select 1 from pmg_project_access a
    where a.project_id = pid
      and a.employee_id = rls.empno()
      and a.is_active
      and (
        min_level = 'Basic'
        or (min_level = 'Financials' and a.visibility_level in ('Financials','Full'))
        or (min_level = 'Full' and a.visibility_level = 'Full')
      )
  )
  -- PMG department and ADMIN see every project.
  or rls.claim('department_id') = 'dept-pmg'
  or rls.claim('role') = 'ADMIN'
$$;

create or replace function rls.project_editable(pid text)
  returns boolean language sql stable as $$
  select exists (
    select 1 from pmg_project_access a
    where a.project_id = pid and a.employee_id = rls.empno()
      and a.is_active and a.can_edit
  )
  or rls.claim('department_id') = 'dept-pmg'
  or rls.claim('role') = 'ADMIN'
$$;
```

## Categories

### 1. PROJECT - gated by `pmg_project_access`

Row visible when `rls.project_visible(<row>.project_id)`; writable when
`rls.project_editable(<row>.project_id)`. `pmg_projects` itself: any
authenticated user may `SELECT` (project list is not secret), but a row is
only visible in full through its children; write = PMG/ADMIN only.

### 2. PROJECT_FINANCIAL - project + `visibility_level >= 'Financials'`

`SELECT` requires `rls.project_visible(pid, 'Financials')`;
`INSERT/UPDATE/DELETE` require `rls.project_editable(pid)`. Billing,
collections, and finance records.

### 3. EMPLOYEE - HR data, per-employee ownership (mirrors `rbac.ts`)

`SELECT`: `emp = rls.empno()` (self) OR `rls.is_hr()` OR
(`rls.claim('role')='ADMIN'` only for Employee master / shared reads).
Reporting-manager visibility is enforced in the app layer as today
(`directReportEmpnos`), not in RLS, because it needs a recursive lookup
that is cheaper in JS - RLS is the backstop, not the whole check.
`INSERT/UPDATE/DELETE`: `rls.is_hr()` (some tables also self-insert, e.g.
leave applications, grievances - noted per row).

### 4. DOMAIN - department-owned workflow (export / procurement)

`SELECT/write`: `rls.claim('department_id') = '<owning dept>'` OR
`rls.is_admin()`. Vendor-facing token routes stay on the global (bypass)
client - they are pre-auth by design and already isolated by
unguessable tokens.

### 5. REFERENCE - company-wide lookups

`SELECT`: any authenticated caller (`rls.empno() is not null` or
`rls.claim('email') is not null`). `write`: owning role only.

### 6. SYSTEM - identity / audit / infra

`User`, `Personalization`: self row (`email`/`employee_id` match) or
`rls.is_hr()`/`rls.is_admin()`. `RefreshToken`: never through the RLS
client (auth uses the global client pre-JWT). `audit_logs`: insert for any
authenticated caller, `SELECT` for ADMIN/HR only. `_prisma_migrations`:
RLS enabled, no policy (only the migration role, which bypasses, touches
it).

---

## Full classification

Legend: **P**=PROJECT, **PF**=PROJECT_FINANCIAL, **E**=EMPLOYEE,
**D**=DOMAIN, **R**=REFERENCE, **S**=SYSTEM. "client" = which Prisma client
the routes use after migration (`req.db` = RLS, `global` = bypass).

| table | rows | cat | client | notes |
|---|---:|:--:|:--:|---|
| `pmg_projects` | 8 | P | req.db | SELECT: any auth; write: PMG/ADMIN |
| `pmg_project_access` | 0 | P | req.db | SELECT: self grants + PMG/ADMIN + HOD of grantee; write: PMG (grant), HOD (toggle) |
| `pmg_project_assignments` | 10 | P | req.db | staffing; write PMG/ADMIN |
| `pmg_scrum_tasks` | 5 | P | req.db | |
| `pmg_premortems` | 4 | P | req.db | |
| `pmg_www_items` | 4 | P | req.db | |
| `pmg_deliverables` | 10 | P | req.db | drawing register OWNED by the design department: a design HOD/member reads+writes their own department's rows (Mechanical banded by sub-discipline) on every project, no project grant. PMG side keeps the project-access gate (PMG/ADMIN/delivery, or non-design caller with a grant). |
| `pmg_drawing_revisions` | 0 | P | req.db | new; a revision inherits its drawing's project + design-department ownership (EXISTS over pmg_deliverables) |
| `pmg_hod_weekly_updates` | 0 | P | req.db | |
| `pmg_delivery_head_remarks` | 0 | P | req.db | delivery-head/PMG write |
| `pmg_billing_collection_entries` | 5 | PF | req.db | Financials+; edit = can_edit |
| `pmg_billing_collection_months` | 3 | PF | req.db | via parent entry's project (join in policy) |
| `project_finance_records` | 0 | PF | req.db | new; OCR pipeline writes here |
| `data_flags` | ? | P | req.db | entityType/entityId point at project rows; scope by referenced project when resolvable, else PMG/ADMIN |
| `travel_claims` | 8 | PF* | req.db | *deferred: project_code seed data; Finance phase adds real project_id FK |
| `Employee` | 33 | E | req.db | self / HR / ADMIN(master read) |
| `payslips` | 135 | E | req.db | self / HR |
| `hr_salary_structures` | ? | E | req.db | self / HR |
| `hr_leave_balances` | 99 | E | req.db | self / HR |
| `hr_leave_applications` | 73 | E | req.db | self (own + insert) / HR |
| `hr_leave_accrual_logs` | 99 | E | req.db | self read / HR |
| `hr_comp_off_credits` | ? | E | req.db | self read / HR |
| `hr_attendance_records` | 477 | E | req.db | self (own + punch) / HR |
| `hr_employee_documents` | 66 | E | req.db | self / HR |
| `hr_grievances` | ? | E | req.db | self (own + insert) / HR |
| `hr_notifications` | 70 | E | req.db | recipient only + HR/ADMIN |
| `hr_policy_acknowledgments` | 74 | E | req.db | self (own + insert, never update) / HR |
| `hr_approval_requests` | ? | E | req.db | applicant + approver-in-chain + HR |
| `hr_approval_steps` | ? | E | req.db | via parent request |
| `OnboardingSubmission` | 45 | E | req.db | HR only (pre-employee data) |
| `ESISubmission` | 21 | E | req.db | HR only |
| `EPFSubmission` | 16 | E | req.db | HR only |
| `NominationSubmission` | 16 | E | req.db | HR only |
| `ExitClearance` | ? | E | req.db | self read / HR |
| `ExitFeedback` | ? | E | req.db | self insert / HR |
| `exit_cases` | new | E | req.db | HR only; umbrella exit record (JSON slices) |
| `channels` | new | P | req.db | team chat; visible to members (rls.channel_member); manager/owner manages |
| `channel_members` | new | P | req.db | via channel; owner adds/removes, member updates own lastReadAt / leaves |
| `channel_messages` | new | P | req.db | member reads; post as self; edit own; owner/admin removes any |
| `message_attachments` | new | P | req.db | inherits its message channel visibility |
| `AssetAssignment` | 3 | E | req.db | self read / Admin-dept manage |
| `ITAssetDetail` | 3 | E | req.db | via parent assignment |
| `OfferLetter` | ? | E | req.db | HR only |
| `recruitment_candidates` | new | E | req.db | HR only; interview forms filled via token on the bypass client |
| `interview_rounds` | new | E | req.db | HR only |
| `recruitment_form_submissions` | new | E | req.db+token | HR read/manage; candidate + interviewer submit via `/api/public/recruitment-form/:token` on the bypass client |
| `hr_salary_structures` | ? | E | req.db | (dup row above - single entry) |
| `vendors` | 1 | D | req.db | dept-procurement / ADMIN |
| `vendor_registration_requests` | 8 | D | req.db+token | procurement; vendor fills via token on global client |
| `vendor_registration_data` | 5 | D | req.db+token | via parent |
| `vendor_documents` | 2 | D | req.db+token | via parent |
| `vendor_escalation_contacts` | 36 | D | req.db+token | via parent |
| `vendor_audit_logs` | ? | D | req.db | procurement read; insert any procurement action |
| `vendor_sequence` | 1 | R | global | counter, procurement only |
| `vendor_document_types` | 1 | R | req.db | any auth read; procurement write |
| `export_vendors` | 7 | D | req.db | dept-export / ADMIN |
| `export_vendor_submissions` | 7 | D | req.db+token | export; vendor fills via token |
| `export_vendor_submission_revisions` | 1 | D | req.db+token | via parent |
| `export_inquiries` | 43 | D | req.db+token | dept-export; vendor via assignment token |
| `inquiry_vendor_assignments` | 48 | D | req.db+token | |
| `inquiry_submissions` | 13 | D | req.db+token | |
| `approved_inquiry_archives` | 5 | D | req.db | export read-only archive |
| `inquiry_audit_logs` | 0 | D | req.db | export |
| `inquiry_reference_sequences` | 1 | R | global | counter |
| `rag_documents` | 1093 | R | req.db | any auth read; ADMIN/ingestion write |
| `rag_document_chunks` | 847894 | R | req.db | any auth read (via parent) |
| `rag_ingestion_jobs` | 1435 | R | req.db | ADMIN read; ingestion writes on global client |
| `hr_policy_config` | 54 | R | req.db | any auth read; HR write |
| `hr_policy_documents` | ? | R | req.db | any auth read; HR write |
| `Department` | 19 | R | req.db | any auth read; ADMIN write |
| `User` | 20 | S | req.db+global | self row / HR / ADMIN; login uses global |
| `RefreshToken` | 343 | S | global | auth only, pre-JWT |
| `Personalization` | 20 | S | req.db | self row only |
| `ChatSession` | 1 | S | req.db | owner (user_id) only; +optional project link later |
| `Message` | ? | S | req.db | via parent session |
| `audit_logs` | 257 | S | req.db | insert: any auth; SELECT: ADMIN/HR |
| `_prisma_migrations` | 27 | S | (none) | RLS on, no policy; migration role bypasses |
| `VendorAssetRecord` | 1 | E | req.db | Admin-dept asset tracking |
| `GeneralAssetDetail` | 1 | E | req.db | via parent |

Count: 91 tables (90 models + `_prisma_migrations`).

---

## Open decisions

1. **Vendor / export / inquiry project-linkage.** You asked for these to be
   project-linked. They currently have no `project_id` and semantically map
   to the **procurement / export departments**, not one project (a vendor
   registration or an ocean-freight RFQ isn't scoped to a single PMG
   project). Options:
   - **(recommended)** Scope them as DOMAIN (by `department_id`) now;
     revisit an optional `project_id` link as a later enhancement if real
     workflows need it.
   - Add a nullable `project_id` to the top-level tables
     (`vendors`, `export_inquiries`, `vendor_registration_requests`) in a
     new migration and scope PROJECT-or-department.

2. **`ChatSession` project link.** Easy to add an optional `project_id`
   (it already has `department_id`). Do it now, or leave chat owner-scoped?

3. **Reporting-manager row visibility** stays in the app layer (JS
   `directReportEmpnos`) rather than RLS, because the recursive report
   lookup is cheaper there and RLS is the backstop. Confirm that's
   acceptable (RLS alone would hide a direct report's row from their
   manager on a `req.db` query).

4. **Vendor/export token routes** (pre-auth vendor form filling) keep using
   the global bypass client - they have no JWT. Confirm.

---

## Rollout order (Phase 4+)

Each step = enable RLS + policies for the cluster, migrate that cluster's
routes to `req.db`, verify, commit.

1. **PROJECT + PROJECT_FINANCIAL** (pmg_* + finance) - the pilot. ~13 tables,
   `pmg.routes.ts` + finance routes. Needs `pmg_project_access` grants
   backfilled first.
2. **EMPLOYEE** (hr_* + employee/asset/onboarding) - largest; ~25 tables,
   ~10 route files.
3. **DOMAIN** (vendor + export + inquiry) - ~18 tables.
4. **REFERENCE + SYSTEM** - ~12 tables.
