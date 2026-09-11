# Global-ERP — Test Plan & Traceability Matrix

| | |
|---|---|
| **Document** | Test Plan & Traceability Matrix — Global-ERP |
| **Document ID** | GLOBALERP-TESTPLAN |
| **Version** | 1.1 |
| **Version date** | 2026-09-10 |
| **Status** | Draft |
| **Owner** | QA / Engineering |
| **Traces** | `FRS.md` FR-* · `SRS.md` §9 |

### Change log
| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-09-03 | — | Initial. Strategy, per-module cases, RLS isolation suite, traceability matrix, release checklist. |
| 1.1 | 2026-09-10 | Engineering | Added section 3.6a Recruitment & hiring test cases (TC-REC-1 to 8) and the FR-11.1.50 to 78 traceability row. |

---

## 1. Test strategy

| Layer | Scope | Tooling | Gate |
|---|---|---|---|
| Type / build | frontend + backend compile | `tsc -b`, `vite build` | must pass before commit |
| Lint | design-token + hook rules | `eslint` | finding count must not increase |
| Unit | pure logic (CTC breakup, leave accrual, deadline cache, penalty scale, `orderKey` midpoint) | vitest | green (2 known pre-existing failures excluded) |
| Integration (API) | one route module end to end against the scratch DB with seeded claims | vitest + supertest / manual `curl` | green for the touched module |
| RLS isolation | every policy: the right personas see the right rows, the wrong ones see nothing | scripted `psql` with `set_config` per persona (§7) | **green for the touched cluster every release** |
| E2E smoke | login → module happy path in a browser | manual (Chrome MCP optional) | green post-deploy |
| Regression | the full RLS isolation suite + a smoke pass | as above | green before a release that touches auth / RLS / schema |

**Principle:** the RLS isolation suite is the safety net. A route can forget
a `where` clause and the suite still catches the leak, because it asserts on
what the database returns for each persona, not what the route intends.

---

## 2. Test data & personas

Seeded logins (scratch DB; passwords `123456` unless noted):

| Persona | Email | Role | Department | Notes |
|---|---|---|---|---|
| PMG lead | `pmg@globalerp.com` | — | `dept-pmg` | sees all projects |
| Architecture HOD | `arch@globalerp.com` | `TEAM_LEADER` | `dept-architecture` | |
| Structural HOD | `structural@globalerp.com` | `TEAM_LEADER` | `dept-structural` | |
| Mechanical HOD | `mechanical@globalerp.com` (EMP_MECH_01) | `TEAM_LEADER` | `dept-mechanical` | no band → sees all bands |
| Mechanical / ELV | `sneha.kulkarni.demo@example.test` | `JUNIOR` | `dept-mechanical` | `designSubDiscipline = ELV` |
| Mechanical / Utility | `karan.singh.demo@example.test` | `JUNIOR` | `dept-mechanical` | `designSubDiscipline = Utility` |
| Electrical HOD | `electrical@globalerp.com` | `TEAM_LEADER` | `dept-electrical` | |
| Junior (unassigned) | seed as needed | `JUNIOR` | any non-HR | sees no project until assigned |
| HR | `hr@globalerp.com` | `HR` | `dept-hr` | full HRMS, no project access |
| Finance | `fin@globalerp.com` | `JUNIOR` | `dept-fin` | all financials |
| Admin | `admin@globalerp.com` | `ADMIN` | `dept-admin` | admin console, all projects |

Reference project: **1007** (M&M Nagpur) — Architecture 7 drawings, Structural
5, Mechanical 9 banded across all five bands, Electrical 3, PHE&FF 3;
27 drawings, 40 revisions.

---

## 3. Per-module test cases (headline)

### 3.1 Auth & session (FR-11.1.20–28)

| TC | Steps | Expected |
|---|---|---|
| TC-AUTH-1 | POST `/api/login` with a good email + wrong password | `401`, generic message, no `password_hash` anywhere |
| TC-AUTH-2 | POST `/api/login` with an unknown email | `401`, **same** message as TC-AUTH-1 |
| TC-AUTH-3 | Call a protected route with no cookie | `401` |
| TC-AUTH-4 | Let the access token expire, call a route | `401`; SPA calls `/api/refresh` once and the retry succeeds |
| TC-AUTH-5 | Logout, then reuse the old refresh token | `401` (no `RefreshToken` row) |
| TC-AUTH-6 | Inspect the DB session SQL under load | `set_config` uses simple protocol; no `sNN` errors |

### 3.2 Project access (FR-11.1.30–38)

| TC | Persona | Action | Expected |
|---|---|---|---|
| TC-PROJ-1 | unassigned junior | list projects | empty |
| TC-PROJ-2 | junior assigned to 1007 | list projects | 1007 only |
| TC-PROJ-3 | any head | list projects | all projects |
| TC-PROJ-4 | HR | list projects / fetch 1007 | empty / `404` |
| TC-PROJ-5 | junior with `Basic` grant | fetch 1007 billing | denied |
| TC-PROJ-6 | junior with `Financials` grant | fetch 1007 billing | allowed |
| TC-PROJ-7 | Finance | fetch any project billing | allowed |
| TC-PROJ-8 | junior with `can_edit` | edit a scrum task | allowed |
| TC-PROJ-9 | junior without `can_edit` | edit a scrum task | denied (route + RLS) |

### 3.3 Department scope (FR-11.3.1–8, FR-11.4.8–9)

| TC | Setup | Persona | Expected |
|---|---|---|---|
| TC-SCOPE-1 | project scoped `Mechanical=[ELV]`, Structural OFF | `structural@` | cannot see the project |
| TC-SCOPE-2 | same | Utility member (`karan`) | cannot see the project; direct register read = 0 rows |
| TC-SCOPE-3 | same | ELV member (`sneha`) | sees the project; register read = 3 rows |
| TC-SCOPE-4 | same | Mechanical HOD | sees the project and all bands |
| TC-SCOPE-5 | same | `arch@`, `electrical@`, `pmg@` | Architecture/Electrical see per their scope; PMG sees all |
| TC-SCOPE-6 | remove a department from scope after work started | that department's members | project disappears; rows not deleted; HOD of that dept still sees rows only if still in scope |
| TC-SCOPE-7 | create project with all five unchecked | any design member | no register; PMG can add a department later |

*(Recorded result 2026-09-02: 7/7 pass.)*

### 3.4 Design register (FR-11.4.1–10)

| TC | Steps | Expected |
|---|---|---|
| TC-REG-1 | HOD adds a drawing under a section | row persisted; footer rollup updates |
| TC-REG-2 | HOD adds a revision column, sets a planned date | new revision row; a `pmg_scrum_task` with `source = "auto_deadline"` appears on the PMG board |
| TC-REG-3 | HOD marks a revision issued | `issuedDate` + `isActual` set; deadline cache = next planned-unissued |
| TC-REG-4 | out-of-scope member tries to add a sheet | write rejected; UI shows the rejection (not a silent no-op) |
| TC-REG-5 | PMG Overview / Delivery Plan / Weekly Scrum after a register edit | update from the same rows, no separate action |

### 3.5 Tasks (FR-11.8.*)

| TC | Steps | Expected |
|---|---|---|
| TC-TASK-1 | create a task, add 2 subtasks, a checklist, 2 assignees | all persisted; `_count` correct |
| TC-TASK-2 | patch status TO_DO → COMPLETE | `completedAt` set; activity row `status TO_DO→COMPLETE` |
| TC-TASK-3 | reopen (COMPLETE → IN_PROGRESS) | `completedAt` cleared |
| TC-TASK-4 | delete the parent task | subtasks + assignees + checklist + comments + activity + time entries all gone |
| TC-TASK-5 | start a timer, then start a second on another task | first timer stops; exactly one open `TaskTimeEntry` for the employee |
| TC-TASK-6 | stop the timer | `endedAt` + `durationSeconds` filled |
| TC-TASK-7 | `structural@` tries to GET a private task created by `pmg@` | denied (not creator, not assignee, no shared project) |
| TC-TASK-8 | assign `structural@` to that task, retry | now visible |
| TC-TASK-9 | HR user POSTs `/api/tasks` | refused |
| TC-TASK-10 | List view: add task in the "AT_RISK" group | task created with `status = AT_RISK` |
| TC-TASK-11 | Board: drag a card to another column | `status` patched; activity row |
| TC-TASK-12 | Calendar: day-hover "+" → Event | `calendar_events` row; shows on Calendar; visible per `cal_event_visible` |
| TC-TASK-13 | edit a task in List, switch to Board/Gantt | change reflected (single source of truth) |

### 3.6 HRMS (FR-11.2.*)

| TC | Steps | Expected |
|---|---|---|
| TC-HR-1 | approve an onboarding submission, create Employee + login with role `TEAM_LEADER` | `Employee` + `User` created; `employee_id = EMPNO`; role stored |
| TC-HR-2 | approve when an Employee already exists for the EMPNO | `409 "Already onboarded"` |
| TC-HR-3 | revise CTC | new `hr_salary_structures` row; previous `effectiveTo` set; old offer letter unchanged |
| TC-HR-4 | apply for leave exceeding balance | blocked with the exact-days message |
| TC-HR-5 | apply, manager approves, HR approves | `pending` → `used`; steps stamped |
| TC-HR-6 | manager reverts with a reason | back to applicant; notification sent |
| TC-HR-7 | HR-stage SLA lapses | auto-escalate to `MANAGEMENT_OVERRIDE` |
| TC-HR-8 | punch in, don't punch out | valid in-progress row, not an error |
| TC-HR-9 | 4th red day in a month at punch-out | `penalty = HALF_DAY` (per policy scale) |
| TC-HR-10 | publish a new policy version | every active employee re-prompted; old acknowledgments retain their `contentHashAtAcceptance` |
| TC-HR-11 | employee reads another employee's payslip by id | denied |
| TC-HR-12 | exit: generate relieving with `laptopReturned = false` | blocked |

### 3.6a Recruitment & hiring (FR-11.1.50–78)

| TC | Steps | Expected |
|---|---|---|
| TC-REC-1 | open a role with a JD requester | role `JD Pending`; requester notified; adding a candidate is blocked |
| TC-REC-2 | requester uploads the JD | `jdFileUrl` set; role auto-flips to `Open` |
| TC-REC-3 | add a candidate, send the application form, candidate submits with a CV | `cvUrl` set; submission `Submitted`; JD requester asked to review |
| TC-REC-4 | clear rounds 1 and 2, add a 4th round, clear rounds 3 and 4 | candidate reaches `Offer` only after the **last** (4th) round clears |
| TC-REC-5 | remove a round that already has an outcome / the only round | `409` with the reason |
| TC-REC-6 | send an offer for CTC 12,00,000 | `OfferLetter` with a token; salary structure rows (gross, deductions, net take-home, total CTC) match `buildOfferSalaryRows`; email sent |
| TC-REC-7 | candidate opens the offer link, types their name, accepts | `accepted_at` / `acceptance_name` set; an `OnboardingSubmission` (`Pending`) created; candidate `stage = Onboarding`; HR notified; a second accept is a no-op |
| TC-REC-8 | HR clicks Start onboarding; mail transport down | `OnboardingSubmission` still created; response `emailed = false`; portal link on the clipboard |

### 3.7 Export / Procurement (FR-11.5.*, FR-11.6.*)

| TC | Steps | Expected |
|---|---|---|
| TC-EXP-1 | create inquiry, assign 3 vendors | 3 assignments, 3 unique tokens, 3 emails |
| TC-EXP-2 | vendor A opens vendor B's link | denied / wrong token |
| TC-EXP-3 | all 3 submit, EXIM opens Rate Comparison | 3 quotes side by side |
| TC-EXP-4 | approve one | winner `APPROVED`; `ApprovedInquiryArchive` snapshot written; others unaffected |
| TC-EXP-5 | try to edit the archive | immutable |
| TC-EXP-6 | vendor opens an expired link | read-only "closed" state |
| TC-PROC-1 | vendor misses `submissionDeadline` | auto-submit, `autoSubmittedAt` set, token frozen |
| TC-PROC-2 | procurement requests a correction, vendor resubmits | `CORRECTION_REQUIRED → SUBMITTED`; audit rows |
| TC-PROC-3 | blacklist without a reason | blocked |

### 3.8 Finance (FR-11.7.*)

| TC | Steps | Expected |
|---|---|---|
| TC-FIN-1 | upload an invoice | file stored; OCR returns the 4 fields |
| TC-FIN-2 | correct a misread amount, confirm | `ProjectFinanceRecord` inserted; `extractedMetadata` = raw OCR |
| TC-FIN-3 | OCR service down | verification form opens empty; manual entry completes |
| TC-FIN-4 | non-financial-edit user confirms | `403` + RLS block |
| TC-FIN-5 | change a filter on the Travel Claims page | analytics strip recomputes < 300 ms |

### 3.9 AI chat (FR-11.9.*)

| TC | Steps | Expected |
|---|---|---|
| TC-RAG-1 | upload a PDF | `IngestionJob` → `COMPLETED`; chunks in Qdrant |
| TC-RAG-2 | ask a covered question | answer cites page/section |
| TC-RAG-3 | ask about a topic in another department's doc | not returned (department filter) |
| TC-RAG-4 | ask an uncovered question | "I don't have a document covering that" |
| TC-RAG-5 | ingestion fails mid-batch, retry | fresh job, idempotent upsert by `chunkId` |

---

## 4. Non-functional test cases

| TC | NFR | Method | Pass |
|---|---|---|---|
| TC-NFR-1 | NFR-PERF.1 | measure dashboard first-content on the reference dataset | < 2 s |
| TC-NFR-2 | NFR-SEC.4 | run `generate.ts --check` | rule count == table count |
| TC-NFR-3 | NFR-AVAIL.1 | deploy a deliberately slow migration | server still starts within the timeout window |
| TC-NFR-4 | NFR-DATA.1 | revise CTC / republish policy | new version row, old untouched |
| TC-NFR-5 | NFR-RPT.1 | toggle dark mode on every chart screen | all axis/legend/label text legible |
| TC-NFR-6 | NFR-A11Y.1 | keyboard-only pass of task drawer + a form | every control reachable; state never colour-only |

---

## 5. Traceability matrix (FR → SRS → API → data → test)

| FR | SRS § | API | Data | Test |
|---|---|---|---|---|
| FR-11.1.50–78 | §9.1.A0 | `/api/recruitment/*`, `/api/recruitment-requests/*`, `/api/hiring/*`, `/api/public/{offer,agreement,recruitment-form}/*` | `recruitment_roles`, `recruitment_candidates`, `interview_rounds`, `recruitment_form_submissions`, `OfferLetter`, `agreements`, `OnboardingSubmission` | TC-REC-1…8 |
| FR-11.1.1–12 | §9.1.A | `/api/onboarding/*`, `/api/employees` | `OnboardingSubmission`, `Employee`, `User` | TC-HR-1, TC-HR-2 |
| FR-11.1.20–28 | §8.1 / §9.1.B | `/api/login`, `/api/refresh`, `/api/logout` | `User`, `RefreshToken` | TC-AUTH-1…6 |
| FR-11.1.30–38 | §9.1.C | all `/api/pmg/*`, `/api/tasks`, `/api/finance/*` | `pmg_project_access`, `pmg_project_assignments` | TC-PROJ-1…9 |
| FR-11.2.10–13 | §9.2.B | `/api/employees/:id/salary` | `hr_salary_structures` | TC-HR-3, TC-NFR-4 |
| FR-11.2.20–24 | §9.2.C | `/api/payslips/*` | `payslips`, `hr_attendance_records` | TC-HR (payroll) |
| FR-11.2.30–40 | §9.2.D | `/api/leave/*` | `hr_leave_*`, `hr_approval_*`, `hr_comp_off_credits` | TC-HR-4…7 |
| FR-11.2.50–55 | §9.2.E | `/api/attendance/*` | `hr_attendance_records` | TC-HR-8, TC-HR-9 |
| FR-11.2.90–92 | §9.2.I | `/api/policy-documents/*` | `hr_policy_documents`, `hr_policy_acknowledgments` | TC-HR-10 |
| FR-11.3.1–8 | §9.3.A | `/api/pmg/projects`, `/api/pmg/projects/:id/scope` | `pmg_projects`, `pmg_project_department_scope` | TC-SCOPE-1…7 |
| FR-11.3.20–90 | §9.3.B–H | `/api/pmg/*` | `pmg_deliverables`, `pmg_scrum_tasks`, `pmg_www_items`, `pmg_premortems`, `pmg_billing_collection_*` | TC-REG-5 |
| FR-11.4.1–13 | §9.4 | `/api/pmg/design/*`, `/api/pmg/deliverables/*` | `pmg_deliverables`, `pmg_drawing_revisions`, `pmg_design_*` | TC-REG-1…4, TC-SCOPE-2…4 |
| FR-11.5.1–20 | §9.5 | `/api/export/*`, `/api/inquiries/*` | `export_inquiries`, `inquiry_*`, `export_vendor*`, `approved_inquiry_archives` | TC-EXP-1…6 |
| FR-11.6.1–10 | §9.6 | `/api/procurement/*`, `/api/vendors/*`, `/api/assets/*` | `vendor_registration_requests` + children, `vendors`, `AssetAssignment` | TC-PROC-1…3 |
| FR-11.7.1–14 | §9.7 / §8.5 | `/api/finance/*` | `travel_claims`, `pmg_billing_collection_*`, `project_finance_records` | TC-FIN-1…5 |
| FR-11.8.1–42 | §9.8 | `/api/tasks/*`, `/api/calendar/*` | `tasks`, `task_*`, `calendar_events`, `calendar_event_attendees` | TC-TASK-1…13 |
| FR-11.9.1–6 | §8.4 / §9.9 | `/api/chat/*`, `/api/rag/*` | `rag_documents`, `rag_document_chunks`, `ChatSession`, `Message` | TC-RAG-1…5 |
| FR-11.10.1–5 | §9.10 | `/api/audit-logs`, `/api/notifications`, `/api/flags` | `audit_logs`, `hr_notifications`, `data_flags` | (per-module) |

---

## 6. Entry / exit criteria

**Entry to test:** the build is green, the scratch DB is at the target
schema (`prisma db push`), the personas are seeded, project 1007 is
populated.

**Exit (release):**
- every Must FR touched by the release has a passing test
- the RLS isolation suite is green for every cluster touched
- no open Sev-1/Sev-2 defect
- the release checklist (`RUNBOOK.md` §10) is complete

---

## 7. RLS isolation suite (the safety net)

For each cluster, for each persona in §2, assert the exact row set the
database returns. Run with the personas' claims injected directly:

```sql
BEGIN;
SELECT set_config('request.jwt.claims',
  '{"empno":"<EMPNO>","role":"<ROLE>","department_id":"<DEPT>","email":"<E>"}', true);

-- project visibility
SELECT projectId FROM pmg_projects ORDER BY projectId;          -- compare to the expected set
SELECT rls.project_visible('1007');                             -- expected boolean
SELECT rls.project_visible('1007', 'Financials');

-- design register
SELECT count(*) FROM pmg_deliverables WHERE project_id = '1007';

-- tasks
SELECT count(*) FROM tasks;                                     -- only visible tasks
ROLLBACK;
```

**Coverage checklist (must all be green for a release touching auth / RLS /
schema):**

- [ ] `pmg_projects` + every `pmg_*` child: unassigned junior = 0, assigned
      junior = their projects, head = all, HR = 0, PMG/Admin/Delivery = all,
      Finance = all financials
- [ ] `pmg_project_department_scope` enforcement: out-of-scope dept = 0,
      out-of-band Mechanical member = 0, in-band = their rows, HOD = all
- [ ] `tasks` / `task_*` / `calendar_events`: creator + assignee + head +
      project-visible only; HR cannot insert
- [ ] `hr_*`: self + manager chain + HR; no cross-employee payslip / doc
- [ ] `hr_approval_requests` / `_steps`: applicant + approvers + HR only
- [ ] `export_*` / `inquiry_*` / vendor tables: EXIM/Procurement + Admin;
      vendor token-scoped to their own submission
- [ ] `audit_logs`: Admin + own rows
- [ ] `ChatSession` / `Message`: owner only
- [ ] no `42P17` recursion on any policy (implicit: the suite runs at all)
