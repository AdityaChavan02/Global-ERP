# Global-ERP — Security, RBAC & Row-Level Security Specification

| | |
|---|---|
| **Document** | Security, RBAC & RLS Specification — Global-ERP |
| **Document ID** | GLOBALERP-SEC |
| **Version** | 1.1 |
| **Version date** | 2026-09-10 |
| **Status** | Draft |
| **Owner** | Engineering / Security |
| **Applies to** | Global-ERP — the organization's internal ERP |

### Change log
| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-09-03 | — | Initial. Consolidates `docs/RBAC-implementation-plan.md`, `rag_backend/prisma/rls/*`, and the role rollout. |
| 1.1 | 2026-09-10 | Engineering | Added the recruitment and offer / agreement table policy rows to section 7. |

---

## 1. Security model in one paragraph

Global-ERP is **project-centric and defence-in-depth**. Every request carries a
signed JWT. The backend turns that JWT into a small set of **claims**
(`empno`, `role`, `department_id`, `email`) and injects them into the database
transaction. Every table has **PostgreSQL Row-Level Security** policies that
read those claims and decide, row by row, what the caller may `SELECT`,
`INSERT`, `UPDATE`, `DELETE`. Application code adds a second layer (route
guards, `canEdit` flags in the UI) but is never the *only* thing standing
between a user and a row. If a route forgets a check, RLS still holds.

---

## 2. Identity & authentication

### 2.1 Accounts

- A **login** is a `User` row: `email` (unique), `password_hash` (bcrypt),
  `role` (`Role` enum), `department_id`.
- A `User` is linked to an `Employee` by `User.employee_id = Employee.EMPNO`.
- Logins are created during **onboarding** (HR converts an approved
  `OnboardingSubmission` into an `Employee`, and optionally a `User` with a
  chosen role) or by seed scripts. There is no self-service signup.

### 2.2 Login flow

**Figure 2.1 — Authentication**

```mermaid
sequenceDiagram
  participant U as Browser
  participant API as Express API
  participant DB as Postgres

  U->>API: 1. POST /api/login { email, password }
  API->>DB: 2. SELECT User WHERE email (superuser read)
  API->>API: 3. bcrypt.compare(password, password_hash)
  alt no user or mismatch
    API-->>U: 4a. 401 Invalid credentials
  else match
    API->>API: 5. sign access JWT (short TTL) + refresh JWT
    API->>DB: 6. INSERT RefreshToken
    API-->>U: 7. 200 { user } + Set-Cookie (httpOnly access + refresh)
  end
  U->>API: 8. GET /api/... (cookie sent automatically)
  API->>API: 9. authMiddleware verifies JWT -> req.user
  API->>DB: 10. attachRlsDb opens a txn and sets request.jwt.claims from empno / role / department_id / email
  API->>DB: 11. query on req.db  (RLS policies now apply)
  DB-->>API: 12. only rows the policies allow
  API-->>U: 13. 200 { data }
```

### 2.3 Tokens

| Token | Lifetime | Storage | Purpose |
|---|---|---|---|
| Access JWT | short (minutes) | httpOnly cookie | authenticates each API call |
| Refresh JWT | long (days) | httpOnly cookie + `RefreshToken` row | mints a new access token at `/api/refresh` |

- Logout deletes the `RefreshToken` row and clears cookies.
- **NFR-SEC.1** — access tokens SHALL be rejected once expired; the client
  SHALL transparently retry through `/api/refresh` once before surfacing a
  401.
- **NFR-SEC.2** — password hashes SHALL never leave the database layer;
  no endpoint returns `password_hash`.

---

## 3. The claims contract

Set once per request, inside the transaction, by `attachRlsDb`
(`rag_backend/src/middleware/rlsContext.ts` → `rag_backend/src/prisma/rlsClient.ts`):

```sql
SELECT set_config('request.jwt.claims',
  '{"empno":"EMP123","role":"JUNIOR","department_id":"dept-mechanical","email":"a@example.com"}',
  true);   -- true = transaction-local
```

Rules:

- **BR-SEC.1** — the value is written with `$executeRawUnsafe` (simple query
  protocol), never a parameterised `$executeRaw`. The Supabase transaction
  pooler drops named prepared statements between pooled checkouts, which
  produced the `26000 / prepared statement "sNN" does not exist` incident.
- **BR-SEC.2** — the claims JSON is `JSON.stringify(claims).replace(/'/g, "''")`
  escaped; claim values originate from a verified JWT, not from request
  bodies.
- **BR-SEC.3** — helper `rls.claim(k)` returns `NULL` when the GUC is unset
  (the unauthenticated path, e.g. candidate form uploads). Policies must
  treat `NULL` claims as "deny", except on the handful of tables that are
  deliberately public.

Accessors (`rag_backend/prisma/rls/helpers.sql`):

| Function | Returns |
|---|---|
| `rls.empno()` | the `empno` claim |
| `rls.role()` | the `role` claim, defaulting to `'EMPLOYEE'` |
| `rls.dept()` | the `department_id` claim |
| `rls.email()` | the `email` claim |
| `rls.is_authenticated()` | `empno` or `email` present |

---

## 4. Role model

### 4.1 The `Role` enum

```mermaid
flowchart TD
  subgraph Heads["Heads — see every project, top of approval chain"]
    TL[TEAM_LEADER]
    SM[SENIOR_MANAGER]
    MG[MANAGEMENT]
  end
  subgraph IC["Individual contributors — see only assigned projects"]
    JR[JUNIOR]
    EM["EMPLOYEE (legacy = JUNIOR)"]
  end
  subgraph Functional["Functional — cross-cutting reach in their domain"]
    HR[HR + dept-hr]
    AD[ADMIN + dept-admin]
  end
```

### 4.2 Role capability matrix

| Capability | JUNIOR / EMPLOYEE | TEAM_LEADER / SENIOR_MANAGER / MANAGEMENT | HR | ADMIN | PMG dept | Finance dept | Delivery dept |
|---|---|---|---|---|---|---|---|
| See a project | if `pmg_project_assignments` row | all | never | all | all | all (financials) | all |
| Edit project delivery content | if `can_edit` grant | if `can_edit` grant | no | yes | yes | no | no |
| See project financials | if grant ≥ `Financials` | if grant ≥ `Financials` | no | yes | yes | yes | yes |
| Edit billing / collections | if `can_edit` grant | if `can_edit` grant | no | yes | yes | yes | no |
| Own HRMS records (all employees) | own only | own + direct reports | all | read | own | own | own |
| Approve leave (stage MANAGER) | if has direct reports | if has direct reports | — | — | — | — | — |
| Approve leave (stage HR) | no | no | yes | no | — | — | — |
| Approve leave (MANAGEMENT_OVERRIDE) | no | `MANAGEMENT` only | no | no | — | — | — |
| Admin console | no | no | no | yes (`dept-admin`) | no | no | no |
| See own tasks & assigned tasks | yes | yes | yes | yes | yes | yes | yes |
| See all tasks | no | yes | no | yes | yes | no | no |

### 4.3 Derived predicates (helpers.sql)

| Helper | Definition |
|---|---|
| `rls.is_admin()` | `role = 'ADMIN'` |
| `rls.is_admin_dept()` | `role = 'ADMIN' AND department_id = 'dept-admin'` |
| `rls.is_hr()` | `role = 'HR' AND department_id = 'dept-hr'` |
| `rls.is_pmg()` | `department_id = 'dept-pmg'` |
| `rls.is_finance()` | `department_id IN ('dept-fin','dept-finance')` |
| `rls.is_delivery()` | `department_id = 'dept-delivery'` |
| `rls.is_head()` | `role IN ('TEAM_LEADER','SENIOR_MANAGER','MANAGEMENT') AND department_id <> 'dept-hr'` |
| `rls.is_junior()` | `role IN ('JUNIOR','EMPLOYEE')` |

---

## 5. Project access

### 5.1 The rule (as agreed with the product owner)

> Access to projects = every department except HR; only employees onboarded
> to a project see it; the HOD sees all.

Formalised:

- **BR-PROJ.1** — HR (`rls.is_hr()`) never has project access, regardless of
  any grant row.
- **BR-PROJ.2** — a head (`rls.is_head()`) sees every project at `Basic` and
  `Financials` levels.
- **BR-PROJ.3** — a junior sees a project only if a `pmg_project_assignments`
  row staffs them on it (`rls.project_assigned(pid)`), at `Basic` and
  `Financials` levels.
- **BR-PROJ.4** — `Full` visibility and any edit right always require an
  explicit `pmg_project_access` row (`is_active`, `visibility_level`,
  `can_edit`).
- **BR-PROJ.5** — PMG and ADMIN see and edit every project. Delivery sees
  every project. Finance sees every project's financials and edits
  billing / collections / finance records company-wide.

### 5.2 `rls.project_visible(pid, min_level)`

```
is_pmg()
OR is_admin()
OR is_delivery()
OR (is_finance() AND min_level IN ('Basic','Financials'))
OR (min_level IN ('Basic','Financials') AND (is_head() OR project_assigned(pid)))
OR EXISTS (active pmg_project_access row at or above min_level)
```

`SECURITY DEFINER`, `search_path` pinned, so the lookup against
`pmg_project_access` is not itself RLS-filtered (which would recurse).

### 5.3 `rls.project_editable(pid)` / `rls.project_financial_editable(pid)`

```
project_editable          = is_pmg() OR is_admin() OR (active grant AND can_edit)
project_financial_editable = is_finance() OR project_editable(pid)
```

### 5.4 Department scope (design departments)

`rls.project_dept_in_scope(project_id, department)` — `SECURITY DEFINER`:

```
EXISTS (
  pmg_project_department_scope row for (project_id, department)
  AND (
    sub_disciplines is empty        -- every band
    OR rls.design_sub() IS NULL     -- caller is HOD / generalist / non-Mechanical
    OR rls.design_sub() = ANY(sub_disciplines)  -- caller's own band is in scope
  )
)
```

- **BR-SCOPE.1** — the band check is against the **caller's own**
  `Employee.designSubDiscipline` (`rls.design_sub()`), never the register
  row's `sub_discipline`. (v1 checked the row and leaked unbanded rows to
  out-of-band members; fixed in v2.)
- **BR-SCOPE.2** — a project created with a department unchecked has **no**
  scope row for it, so `project_dept_in_scope` is false and that
  department's members see nothing on the project.
- **BR-SCOPE.3** — all pre-rollout projects were backfilled with a full
  scope (all five departments, empty `sub_disciplines`).

### 5.5 Design register ownership

The six design tables (`pmg_deliverables`, `pmg_drawing_revisions`,
`pmg_design_inspections`, `pmg_design_materials`, `pmg_design_bim_models`,
`pmg_design_specs`) are **owned by the design department**, not gated by
`pmg_project_access`:

- **BR-DESIGN.1** — a design HOD / member reads and writes their own
  department's rows on **every** project, provided
  `project_dept_in_scope` is true, with no `pmg_project_access` grant.
- **BR-DESIGN.2** — Mechanical members are additionally banded by
  `rls.is_design_member('Mechanical', row.sub_discipline)`: a banded caller
  sees their own band plus unbanded rows; an unbanded caller (HOD) sees all.
- **BR-DESIGN.3** — PMG keeps full visibility of every register; other
  non-design departments cannot see design rows.
- **BR-DESIGN.4** — `pmg_scrum_tasks` and `pmg_hod_weekly_updates` follow
  the same ownership rule for the design side: a design HOD / member may
  read and write their own department's rows (the delivery board and the
  "Weekly Status & Planning Update" box) on any project
  `project_dept_in_scope` is true for, with no `pmg_project_access` grant.
  The PMG / Finance / Delivery / head visibility of these two tables via
  `project_visible` / `project_editable` is unchanged.

---

## 6. Task & calendar access

Tasks and `task_assignees` reference each other, so the checks run as
`SECURITY DEFINER` helpers that read the tables directly:

| Helper | A task is … to |
|---|---|
| `rls.task_visible(id)` | creator, any assignee, heads / PMG / admin, anyone who can see its project |
| `rls.task_editable(id)` | creator, any assignee, heads / PMG / admin — status, checklist, comments |
| `rls.task_manageable(id)` | creator, heads / PMG / admin — assignee list, delete |
| `rls.task_assignee_of(id)` | true if the caller is in `task_assignees` |

- **BR-TASK.1** — task `INSERT` requires `created_by = rls.empno() AND NOT rls.is_hr()`.
- **BR-TASK.2** — `task_time_entries` are visible to the owning employee
  (`employee_id = rls.empno()`) or anyone who can manage the task.
- Calendar events use the analogous `rls.cal_event_visible(id)` /
  `rls.cal_event_manageable(id)`.

---

## 7. HRMS access

| Table group | SELECT | INSERT / UPDATE |
|---|---|---|
| `Employee` | self; direct-report chain (via `reportingManagerId`); HR; ADMIN read | HR; ADMIN; self for a limited profile subset |
| `hr_salary_structures`, `payslips` | self; HR | HR only (versioned insert, never in-place) |
| `hr_leave_*`, `hr_comp_off_credits` | self; the approver chain; HR | self (apply); approvers (decide); system jobs (accrual) |
| `hr_approval_requests` / `_steps` | applicant; any approver in the chain; HR (`rls.approval_visible()`) | approvers advance their own step; HR |
| `hr_attendance_records` | self; manager; HR | self (punch); system (penalty); HR (correction) |
| `hr_grievances` | self; HR | self (raise); HR (progress / resolve) |
| `recruitment_roles`, `recruitment_candidates`, `interview_rounds`, `recruitment_form_submissions` | HR (`rls.is_hr()`, `FOR ALL`) | HR only. The requester-side routes (JD upload, application decision) run on the **bypass client** with a `WHERE` clause on the caller's EMPNO, not RLS. |
| `OfferLetter`, `agreements` | HR | HR create / update; the candidate accept / sign routes run on the **bypass client**, gated by the unguessable `acceptance_token` / `candidateToken` and a deadline. `agreements` CEO-sign is gated by `User.is_ceo`. |
| `hr_employee_documents` | self; HR | self; HR |
| `hr_policy_documents` | all authenticated | HR upload only |
| `hr_policy_acknowledgments` | self; HR | self, create-only (never update / delete) |
| `hr_policy_config` | all authenticated (read business constants) | HR / ADMIN, every write mirrored to `audit_logs` |

- **BR-HR.1** — the free-text `Employee.reportingManager` is display-only;
  all approval / read-scope logic uses `reportingManagerId`.
- **BR-HR.2** — "Reporting Manager" is derived: any employee with ≥ 1 direct
  report is a manager for the `MANAGER` approval stage.

---

## 8. Export & procurement access

| Table group | Rule |
|---|---|
| `export_inquiries`, `inquiry_submissions`, `inquiry_vendor_assignments` | EXIM department (creator) + ADMIN; vendors reach their own submission only through a tokenised link (unauthenticated, token-scoped route, not RLS) |
| `approved_inquiry_archives` | EXIM + ADMIN, read-only (immutable) |
| `export_vendor_submissions` / `_revisions` | EXIM + ADMIN; vendor writes via token link |
| `export_vendors` | EXIM + ADMIN |
| `vendor_registration_requests` + children | Procurement department + ADMIN; vendor fills via token link |
| `vendors` | Procurement + ADMIN; department-scoped read for the owning `department_id` |

- **BR-VEND.1** — tokenised vendor routes bypass RLS by design (no login
  exists yet). They are scoped by an unguessable `formToken` / `accessToken`
  and a `submissionDeadline`. After the deadline the form auto-submits
  (`autoSubmittedAt`) and the token stops accepting writes.

---

## 9. Cross-cutting tables

| Table | Rule |
|---|---|
| `audit_logs` | INSERT by any authenticated action; SELECT by ADMIN and by the acting user for their own rows |
| `hr_notifications` | SELECT / UPDATE where `recipient_employee_id = rls.empno()`; INSERT by system |
| `data_flags` | SELECT by the flagging user and the `targetDept`; INSERT by any authenticated user; resolve by the `targetDept` |
| `rag_documents` / `rag_document_chunks` | department-scoped to the uploader's department; ADMIN all |
| `ChatSession` / `Message` | `user_id = current user` only |

---

## 10. The RLS build & apply pipeline

```mermaid
flowchart LR
  cfg[prisma/rls/config.ts<br/>rule table] --> gen[prisma/rls/generate.ts]
  helpers[prisma/rls/helpers.sql] --> gen
  gen --> out[generated/*.sql]
  gen -. check .-> chk{rule count matches schema table count}
  out --> apply[psql DIRECT_URL -1 -f RLS_apply.sql]
  apply --> prod[(Supabase Postgres)]
```

- **BR-RLS.1** — after any `config.ts` edit: run
  `npx tsx prisma/rls/generate.ts` then `--check`. The check MUST report
  the rule count equal to the schema table count (currently **83 == 83**).
- **BR-RLS.2** — helpers that read a table referenced by another table's
  policy MUST be `SECURITY DEFINER` with a pinned `search_path`, to avoid
  `42P17 infinite recursion detected in policy`.
- **BR-RLS.3** — `RLS_apply.sql` is idempotent: `DROP POLICY IF EXISTS`
  then `CREATE POLICY`, applied in one transaction
  (`psql "$DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f RLS_apply.sql`).
- **BR-RLS.4** — every migration folder ships both `migration.sql`
  (additive, guarded, auto-applied by `prisma migrate deploy`) and
  `RLS_apply.sql` (hand-applied). See `RUNBOOK.md` §5.

---

## 11. Threat model (STRIDE, abridged)

| Threat | Vector | Mitigation |
|---|---|---|
| **Spoofing** | forged JWT | tokens signed server-side; `authMiddleware` verifies signature and expiry before any claim is trusted |
| **Tampering** | client sends `empno` / `role` in the body to widen access | claims are taken **only** from the verified JWT, never the request body; RLS reads only `request.jwt.claims` |
| **Tampering** | direct DB access with the app role | the app role does not have `BYPASSRLS`; only the migration role does, and it is not used at runtime |
| **Repudiation** | "I didn't approve that" | `audit_logs`, `task_activity`, `hr_approval_steps.decidedAt/approverEmployeeId`, tamper-evident `hr_policy_acknowledgments` with content-hash snapshot |
| **Information disclosure** | a route forgets a `where` clause | RLS still filters every row; the route can only ever leak what the policy already allows |
| **Information disclosure** | cross-project data via a relational join | `pmg_*` child policies each call `rls.project_visible(project_id)`, so a join cannot widen visibility |
| **Information disclosure** | password hash in an API response | no endpoint selects `password_hash`; `User` responses are shaped |
| **Denial of service** | prepared-statement leak crashes pooled connections | fixed: RLS claim injection uses simple-protocol `$executeRawUnsafe`; `?pgbouncer=true` forced |
| **Elevation of privilege** | RLS policy recursion opens a table wide | `--check` gate on rule==table count; `SECURITY DEFINER` helpers for cross-referencing policies; e2e isolation tests per release (`TEST-PLAN.md` §7) |
| **Elevation of privilege** | tokenised vendor link guessed / shared | 128-bit unguessable token; per-inquiry / per-assignment scope; `submissionDeadline`; no PII returned beyond that vendor's own submission |

### 11.1 Known residual risks / open items

| ID | Risk | Status |
|---|---|---|
| SEC-OPEN.1 | 62 prod tables had RLS enabled with **zero policies** (deny-all landmine) at the start of the rollout; each cluster is being given real policies as it is migrated. | In progress — tracked in `docs/reference/rollout-backlog.md` |
| SEC-OPEN.2 | `financeController.ts` still has two raw-loop `$executeRaw` calls + a runtime `ALTER TABLE` (same pooler anti-pattern). Empty-table only, low urgency. | Open |
| SEC-OPEN.3 | The PMG cluster tables are string-linked (`projectId` text) with FKs added late; a few historical rows may predate referential integrity. | Monitored |
| SEC-OPEN.4 | Onboarding does not yet create the login `User` + role from the UI (seed scripts only). | Open — see `FRS.md` FR-11.1 |

---

## 12. Verification evidence (most recent)

- **Department scope**: a project scoped to `Mechanical=[ELV]`, Structural
  OFF: `structural@` and a Utility-band Mechanical member cannot see it;
  Architecture / Mechanical HOD / an ELV member / Electrical / PMG can.
  Direct register reads: Utility member 0 rows, ELV member 3 rows. (7/7 pass)
- **Task isolation**: `structural@` cannot see a private task created by
  `pmg@`. Activity feed records all six kinds.
- **Migration integrity**: every tasks / time / events / roles / dept-scope
  migration is applied to prod and recorded in `_prisma_migrations` with a
  git-blob-matching checksum; `npx prisma migrate status` = "Database schema
  is up to date!".
