# Global-ERP — System Reference

| | |
|---|---|
| **Document** | System Reference (concise) — Global-ERP |
| **Document ID** | GLOBALERP-SYSREF |
| **Version** | 1.1 |
| **Version date** | 2026-09-10 |
| **Status** | Draft |
| **Owner** | Engineering |
| **Companion** | The full set in `docs/official/` (SRS / FRS / ARCHITECTURE / SECURITY-RLS / API-REFERENCE / RUNBOOK / TEST-PLAN / GLOSSARY). This file is the 25-page summary of all of it, current to what is built. |

### Change log
| Version | Date | Change |
|---|---|---|
| 1.1 | 2026-09-10 | New. One concise reference covering every module including the ones missing from the 2026-09-03 set: recruitment & hiring, biometric attendance, attendance regularisation, comp-off detail, reimbursements, reminders, the theme gallery. |

House rules: plain language, present tense, `SHALL` only in the FRS, no em
dashes, one fact one place, cite the file that enforces a rule.

---

## 1. What Global-ERP is

The organization is an MEP (mechanical / electrical / plumbing) engineering consultancy
that also runs project management, procurement and export-logistics work.
Global-ERP is its internal ERP: one web app replacing spreadsheets, email threads
and half a dozen point tools with a single system where **every row is
access-controlled at the database**.

**In scope:** HRMS (recruitment through exit), the PMG "War Room", the design
drawing registers, Export inquiries and vendor onboarding, Procurement vendor
management, Finance (travel claims, billing, collections, invoice OCR), a
general task manager with time tracking and a calendar, and an AI assistant
that answers over company documents. **Out of scope (this version):** an
external client portal, native mobile apps, and integration with an
accounting package.

Deployment shape: **Cloudflare Pages** (React SPA) + **Render** (Docker Node
API) + **Supabase Postgres** + **Qdrant** (vector search).

---

## 2. Architecture at a glance

**Figure 2.1 — Containers**

```mermaid
flowchart TD
  U["Employee browser (SPA)"] -->|"HTTPS, httpOnly JWT cookies"| API["Express API on Render"]
  Cand["Candidate / vendor / interviewer<br/>(no login, token links)"] -->|HTTPS| API
  Dev["Office eSSL biometric device"] -->|"ADMS push, /iclock/*"| API
  API -->|"Prisma, RLS session per request"| PG[("Supabase Postgres")]
  API -->|embeddings + search| QD[("Qdrant")]
  API -->|SMTP| MAIL["Email"]
  API -->|signed URLs| ST[("Supabase Storage")]
  API -->|chat + embeddings| LLM["LLM provider"]
  SPA_CDN["Cloudflare Pages"] -.serves.-> U
```

**Request lifecycle.** Every authenticated call carries a signed access JWT
in an httpOnly cookie. `authMiddleware` verifies it into `req.user`;
`attachRlsDb` opens a transaction and writes the caller's claims (`empno`,
`role`, `department_id`, `email`) into `request.jwt.claims` with the simple
query protocol; Prisma queries then run on `req.db` and PostgreSQL
Row-Level-Security filters every row. A route can forget a `where` clause and
the database still holds the line.

**Figure 2.2 — A working session**

```mermaid
sequenceDiagram
  participant U as Browser
  participant API as Express API
  participant DB as Postgres
  U->>API: POST /api/login with email and password
  API->>DB: SELECT User by email (superuser read)
  API->>API: bcrypt compare, then sign access and refresh JWT
  API->>DB: INSERT RefreshToken
  API-->>U: 200 plus Set-Cookie (httpOnly)
  U->>API: GET a protected route (cookie auto-sent)
  API->>API: verify the JWT into req.user
  API->>DB: open a txn, set request.jwt.claims from empno / role / department_id / email
  API->>DB: query on req.db
  DB-->>API: only the rows the policies allow
  API-->>U: 200 data
  Note over U,API: on 401 the SPA calls refresh once, then routes to login
```

**Tech stack.**

| Layer | Choice | Why |
|---|---|---|
| Frontend | React 19, Vite, React Router, Tailwind v4, shadcn/ui, Recharts | fast build, CSS-variable theming that stays legible in light and dark |
| API | Node / Express, TypeScript, Prisma 6 | one language across the stack; Prisma migrations + typed client |
| Database | PostgreSQL 17 (Supabase), Row-Level Security | policy enforcement in the engine, not only the app |
| Vector search | Qdrant; embeddings reduced with PCA | department-scoped RAG retrieval |
| Auth | Custom JWT (access + refresh cookies), bcrypt | no third-party identity dependency |
| Storage | Supabase Storage, private buckets, signed URLs | documents, PDFs, CVs, receipts |
| PDF / docs | client-side HTML → PDF; PyMuPDF for ingest | offer letters, payslips, statutory forms |

---

## 3. Security model

### 3.1 Claims and RLS

`attachRlsDb` (`rag_backend/src/middleware/rlsContext.ts`) sets the claims
once per transaction. Helpers in `rag_backend/prisma/rls/helpers.sql`:
`rls.empno()`, `rls.role()`, `rls.dept()`, `rls.email()`,
`rls.is_authenticated()`. Unset claims (candidate / vendor token pages) mean
**deny**, except on the handful of deliberately public tables.

### 3.2 Roles (`Role` enum on `User`)

| Role | Reach |
|---|---|
| `JUNIOR` / `EMPLOYEE` (legacy = JUNIOR) | own records; a project only if a `pmg_project_assignments` row staffs them on it |
| `TEAM_LEADER` / `SENIOR_MANAGER` / `MANAGEMENT` | a "head": every project at Basic and Financials; top of the approval chain |
| `HR` (+ `department_id = dept-hr`) | full HRMS; **never** any project |
| `ADMIN` (+ `dept-admin`) | admin console; every project |
| Department membership | `dept-pmg` edits projects; `dept-fin` sees all financials; `dept-delivery` sees all projects; `dept-export` / `dept-procurement` own their vendor data |

### 3.3 Project access rule

> Access to projects = every department except HR; only employees onboarded
> to a project see it; the HOD sees all.

`Full` visibility and edit rights need an explicit `pmg_project_access` grant
(`visibility_level` Basic / Financials / Full, `can_edit`). A
`pmg_project_department_scope` row decides which of the five design
departments a project is visible to; for Mechanical, `sub_disciplines`
narrows it to bands.

### 3.4 Policy summary by cluster

| Tables | Read | Write |
|---|---|---|
| `PmgProject` + `pmg_*` children | assignment / grant / department-scope / head / PMG / Finance (financials) | `can_edit` grant, PMG, Admin |
| `Employee`, `hr_salary_structures`, `payslips` | self; direct-report chain; HR | HR (versioned, never in place) |
| `hr_leave_*`, `hr_comp_off_credits`, `hr_approval_*` | self; the approver chain; HR | self (apply); approvers (decide); jobs (accrual / expiry) |
| `hr_attendance_records`, `hr_attendance_regularisations`, `hr_biometric_*` | self; manager; HR | self (self-service punch / regularisation request); device push (bypass client); HR (activate device, resolve review, decide regularisation) |
| `hr_reimbursements` | applicant; the chosen approver; HR / Finance / Admin | applicant (submit); the chosen approver (decide) |
| `recruitment_*`, `interview_rounds`, `OfferLetter`, `agreements` | HR (`rls.is_hr()`, `FOR ALL`) | HR; the requester-side JD-upload / application-decision routes and every candidate token page run on the **bypass client**, scoped by EMPNO or by an unguessable token + deadline |
| `tasks`, `task_*`, `calendar_events` | creator; assignee; shared-project members; heads / PMG / Admin see all | creator; `rls.task_manageable(id)` for edit / delete; HR cannot create |
| `export_*`, `inquiry_*`, `vendors`, `vendor_registration_requests` | EXIM / Procurement; a vendor sees only their own assignment (token) | EXIM / Procurement; vendor fills their own submission (token) |
| `hr_notifications`, `audit_logs`, `data_flags`, `reminders` | recipient / owner; system inserts | system; owner edits their own reminder |

### 3.5 STRIDE, abridged

Spoofing → JWT + bcrypt, generic 401. Tampering → RLS write policies + audit
log. Repudiation → `audit_logs` on every state change; e-signatures capture
name + timestamp + IP. Information disclosure → RLS deny-by-default, masked
PII with an audited reveal, `password_hash` never leaves the DB layer.
DoS → rate limits on the reveal and login routes; the ADMS receiver caps body
size. Elevation → claims come from a verified JWT, never a request body; role
is set only by HR at onboarding / the admin console.

---

## 4. Data model

**Figure 4.1 — Core clusters (condensed)**

```mermaid
erDiagram
  User ||--|| Employee : "employee_id = EMPNO"
  Employee ||--o{ AttendanceRecord : daily
  Employee ||--o{ LeaveApplication : applies
  Employee ||--o{ CompOffCredit : earns
  Employee ||--o{ Reimbursement : submits
  Employee ||--o{ SalaryStructure : versioned
  Employee ||--o{ Payslip : monthly
  Employee ||--o{ BiometricPunch : "device punch"
  OnboardingSubmission ||..|| Employee : "approve -> creates"
  RecruitmentRole ||--o{ RecruitmentCandidate : candidates
  RecruitmentCandidate ||--o{ InterviewRound : rounds
  RecruitmentCandidate ||--o| OfferLetter : offer
  OfferLetter ||..|| OnboardingSubmission : "accept -> creates"
  OnboardingSubmission ||--o| Agreement : agreement
  PmgProject ||--o{ PmgDeliverable : "drawing register"
  PmgDeliverable ||--o{ PmgDrawingRevision : revisions
  PmgProject ||--o{ PmgScrumTask : "war room"
  PmgProject ||--o{ Task : "linked tasks"
  ExportInquiry ||--o{ InquiryVendorAssignment : "quote requests"
  Document ||--o{ DocumentChunk : "RAG chunks"
```

Cross-table links that are **string ids, not foreign keys** (matching the
existing candidate-facing tables): `recruitment_*` ↔ `OnboardingSubmission`
↔ `Employee`; every `pmg_*` child references a project by the human
`projectId`. `hr_salary_structures` is versioned: a CTC change inserts a new
row and closes the previous `effectiveTo`. `hr_policy_acknowledgments` is
create-only and snapshots the content hash.

---

## 5. Modules

Each module: what it is, the main flow in compact steps, the rules that
matter. Diagrams only where the flow earns one.

### 5.1 Identity & access

**Authentication.** `POST /api/login` → bcrypt check → access + refresh
cookies + a `RefreshToken` row. `POST /api/refresh` mints a new access cookie
if the refresh JWT is valid and its row is unexpired. Logout deletes the row.
A failed login returns the same 401 whether the email is unknown or the
password wrong. No self-service signup.

**Onboarding (HR).** (1) HR generates a tokenised link for a candidate email
with a deadline (normally via **Start onboarding**, §5.2). (2) The candidate
fills the Onboarding + ESI + EPF + Nomination forms, partial progress saved.
(3) Submit creates one `OnboardingSubmission` (`Pending`) + three statutory
`*Submission` rows. (4) HR requests corrections (unlimited) or rejects with a
mandatory reason (no `Employee` created). (5) On approval HR supplies
department, designation, grade, `reportingManagerId`, `employmentType`, DOJ,
probation end. (6) Duplicate EMPNO / email → `409 "Already onboarded"`.
(7) Unique → `Employee` (`ACTIVE`) carrying the form JSON. (8) HR optionally
creates a login: pick a system role from the six, insert a `User`
(`employee_id = EMPNO`, temp password hash), email the credentials. An
`Employee` without a login can be granted one later.

**Rules.** One `Employee` ↔ at most one `User`. Default login role `JUNIOR`.
The free-text `reportingManager` on the form is display only; scope logic uses
`reportingManagerId`. Statutory PDFs are facsimiles for manual filing.

### 5.2 Recruitment & hiring pipeline

HR-run, from an open position to an accepted offer, then hand-off to
onboarding. Candidates and interviewers never log in: every form is an
unguessable token link, filled on the bypass client.

**Figure 5.2 — Pipeline**

```mermaid
flowchart TD
  a["HR opens a role: title, engagement type (FullTime / Contract / Intern),<br/>reporting manager, work mode + office / site"] --> b{"Request the JD<br/>from a person?"}
  b -->|yes| c["Role = JD Pending -> requester uploads JD -> Role = Open"]
  b -->|no| d["Role = Open"]
  c --> d
  d --> e["Add candidate -> optional interview application form (token, + CV)"]
  e --> f["JD requester reviews the application: Approve / Reject"]
  f --> g["Schedule interview round 1..N -> email interviewer a feedback form (token)"]
  g --> h{"Round outcome"}
  h -->|Rejected| RJ(["Candidate = Rejected"])
  h -->|"Selected, not last"| g
  h -->|"Selected, last round"| i["Candidate = Offer"]
  i --> j["Send offer letter: CTC + joining date -> salary structure computed -> emailed (token)"]
  j --> k["Candidate types their name to accept -> OfferLetter.accepted_at,<br/>OnboardingSubmission created, candidate = Onboarding, HR notified"]
  k --> l["HR: Start onboarding -> candidate emailed the onboarding pack"]
  l --> m(["Hand off to onboarding (5.1)"])
  k -. parallel .-> n["HR drafts the employment agreement -> CEO signs -> candidate signs (token)"]
```

**Key rules.**
- Every recruitment write is HR-department only (`requireHrDepartment` +
  `rls.is_hr()`). JD upload and application decision are open to any signed-in
  employee, scoped in the controller to their EMPNO.
- A role at `JD Pending` accepts no candidates.
- A candidate starts with three rounds (HR / Technical / Final). HR can append
  a round or remove the **last** one while it has no outcome; at least one
  round always remains.
- The candidate reaches `Offer` only when every round is `Cleared`.
- The offer's salary structure (Basic + DA, HRA, allowances, gross,
  professional tax / PF / ESI / TDS, net take-home, employer PF, gratuity,
  total cost to company) is computed from the CTC and the `ctc.*`
  `PolicyConfig` constants at send time and shown on the HR preview, the
  candidate page and the PDF. It is a facsimile, not a stored
  `hr_salary_structures` row.
- Acceptance is a typed-name e-signature: name + timestamp + IP on the
  `OfferLetter`, never editable. Acceptance creates the `OnboardingSubmission`
  automatically; **Start onboarding** is the manual equivalent and also emails
  the form pack (returns `emailed`; on failure the portal link is copied to
  the HR clipboard).
- The employment agreement (`Agreement`) goes `HrApproved → CeoSigned →
  CandidateSigned / Completed`. Both signatures gate the login creation on the
  joining date (the credential-delivery job). The CEO check is `User.is_ceo`,
  so a CEO outside `dept-hr` can still sign.

### 5.3 HRMS

**A. Employee master & CTC.** HR edits any employee; an employee edits a
limited profile subset; every write appends an `audit_logs` row. CTC is
issued / revised as a new versioned `hr_salary_structures` row (never in
place); the breakup comes from the `ctc.*` policy keys; the per-employee
`ctcBreakdown` JSON on the record holds the last computed structure for the
edit drawer.

**B. Payroll / payslips.** HR runs a pay month: one `payslips` row per active
employee. Loss-of-pay days come from attendance; TDS / PT / PF / ESI from
policy. A re-run overwrites only that month.

**C. Leave and comp-off.** An employee applies against a pooled
`hr_leave_balances` row per `LeaveType`; the application creates an
`hr_approval_requests` + `hr_approval_steps` chain (`MANAGER` → `HR` →
`MANAGEMENT_OVERRIDE`). Insufficient balance blocks the apply. Balance is
debited on final approval; a revert returns it to the applicant with a
reason; an HR-stage SLA lapse auto-escalates. A **comp-off** is different: it
consumes one specific `hr_comp_off_credits` row with its own 3-month expiry,
not a pooled balance. Earning one requires an approved work request; the
credit is `PENDING_WORK_APPROVAL → CREDITED → USED`, or `EXPIRED` at
`expiryDate` (the `compOffExpiry` job).

**D. Attendance.** One `hr_attendance_records` row per employee per day.
The attendance day runs **05:00 to 05:00** so an overnight shift folds onto
the day it started (`ATTENDANCE_DAY_CUTOFF_HOUR = 5`). Punch times come from
three sources:

**Figure 5.3 — Attendance sources**

```mermaid
flowchart LR
  s["Self-service punch in / out (SPA)"] --> R[("hr_attendance_records")]
  D["eSSL device -> POST /iclock/cdata?table=ATTLOG"] --> P[("hr_biometric_punches (append-only)")]
  P -->|"daily fold: first = in, last = out"| R
  G["Regularisation request (missed scan)"] --> AP{"Reporting manager decides"}
  AP -->|approve| R
  R -->|"at punch-out"| PEN["is_late / is_short_hours -> is_red_day -> penalty by month's red-day count"]
```

- **Self-service:** the employee punches in and out in the app;
  `source = "manual"`. A punched-in-not-out row is a valid in-progress state.
- **Biometric (eSSL / ZKTeco ADMS):** the office device pushes punch batches
  to `/iclock/cdata` (mounted at the domain root, not `/api`, because the
  firmware uses fixed paths; `.aspx`-suffixed paths also match). The device
  authenticates by its serial number against `hr_biometric_devices` plus an
  optional shared key. An unknown serial is ignored unless
  `ESSL_ADMS_AUTOREGISTER` is on, in which case it is registered **inactive**
  (punches stored, not folded). Raw events land append-only in
  `hr_biometric_punches`; the employee is resolved at ingest via
  `hr_biometric_enrollments` (enroll number → EMPNO; `deviceSerial = ""`
  means "any device"). Unmapped enroll numbers are surfaced to HR. A daily
  fold collapses each employee-day's punches into first = punch-in,
  last = punch-out on the attendance row (`source = "device"` or `"mixed"`).
  The fold sets `needsReview` when the day looks wrong (a single scan, a
  missing punch-out, a >16h span, a punch after the exit date) and
  `backfilled` for days more than two days old (penalties skipped so an
  import cannot retroactively penalise). The device's own clock skew is
  recorded on the device row.
- **Regularisation (`hr_attendance_regularisations`):** the employee requests
  a correction to a day's punch in / out with a note; the reporting manager
  approves or rejects; on approval the requested times are written straight
  into the attendance row.
- **Red days and penalty:** at punch-out, `is_late` OR `is_short_hours` sets
  `is_red_day`; `penalty` (`NONE` / `HALF_DAY` / `FULL_DAY`) is assigned from
  the count of the month's prior red days per `attendance.late_escalation.*`
  (free days → half-day → full-day).

**E. Reimbursements (`hr_reimbursements`).** Deliberately not routed through
the generic approval engine: the applicant picks **one specific
senior-management employee** as approver at submission. The row carries
`billTo` (`PROJECT` / `OFFICE` / `MISC`), an `expenseCategory`, `amount`,
receipt files in the private assets bucket, and a status
(`PENDING_APPROVAL → APPROVED / REJECTED`). The chosen approver decides; both
sign; a Monthly Expense Sheet PDF is rendered client-side and attached.
HR / Finance / Admin have a read-only browse of all of them.

**F. Document centre.** `hr_employee_documents`: metadata row + a storage
object. Self and HR only.

**G. Grievance.** `hr_grievances`: one SLA-tracked issue; `slaDeadline` is
fixed at submission from `grievance.sla_days` and does not move if the policy
changes. HR progresses `OPEN → IN_PROGRESS → RESOLVED → CLOSED` with a
resolution note; an SLA breach notifies HR.

**H. Company policies.** Each upload is a new versioned, content-hashed
`hr_policy_documents` row. An acknowledgment snapshots
`contentHashAtAcceptance`, is unique on `(policyDocumentId, employeeId)`, and
is never updated or deleted. Publishing a new version re-prompts every active
employee.

**I. Exit.** Records resignation date and last working day. The relieving
letter is blocked until every clearance flag (`idCardReturned`,
`laptopReturned`, `emailRevoked`, `duesCleared`, `knowledgeTransfer`) is
true. A tokenised exit-interview form is captured once per EMPNO.

**J. Offer letters.** Sent from the pipeline (§5.2); the `ctc.*`-derived
salary structure is shown to HR, the candidate and in the PDF. A sent offer
is never rewritten when CTC is revised — a revision is a new offer.

### 5.4 PMG — Project Management Group ("War Room")

**Lifecycle.** PMG creates a project with a unique 4-digit `projectId`, name
and discipline leads. The create dialog shows all five design departments
checked (Mechanical reveals its five band checkboxes); PMG unchecks what the
project does not need. One `pmg_project_department_scope` row per checked
department (`subDisciplines = []` means "every band"). Removing a department
from scope hides the project from its members immediately; the rows are not
deleted. Projects predating scope were backfilled with a full scope.

**War Room tabs** (all derived from the drawing registers and their own
rows): **Overview** (KPI row + "needs PMG attention" + planned-vs-issued
bars), **Delivery Plan** (90 / 30 / weekly horizon over the
`PmgDeliverable.deadline` cache), **Weekly Scrum** (Kanban of
`pmg_scrum_tasks`; some auto-created from drawing deadlines), **WWW**
(What / by When / by Who action list), **Backlog & Premortem**
(`pmg_premortems`: risk, failure mode, severity, mitigation, owner, date),
**Billing & Collection** (`pmg_billing_collection_*`: planned vs actual per
metric per month, editable by Finance and by `can_edit` holders), and
**HOD weekly updates / delivery-head remarks**.

### 5.5 Design department — drawing registers

Five registers (`design_sub_departments`): Architecture (Tender / Schematic /
GFC families), the other four (GFC only). The HOD opens the department's
register for a project as an editable spreadsheet: renameable section
headers, drawing rows, dynamic revision sub-columns. Every cell write goes
through `req.db` (RLS-checked) and any rejection is surfaced (the fix for the
old "add sheet did nothing" bug). Setting a revision's planned date
auto-creates a linked `pmg_scrum_task` (`source = "auto_deadline"`);
`syncDrawingDeadline()` keeps the `deadline` cache fresh (earliest
planned-unissued revision, else latest issued). Mechanical banding: a
banded member sees only their band plus unbanded rows; the Mechanical HOD
sees all. The register is owned by the design department, so no
`pmg_project_access` grant is needed, only `project_dept_in_scope`.

### 5.6 Export

EXIM creates an inquiry of one of seven form types (Ocean / Air / Rail /
Road / Customs / Transport / Packing-Labelling-Warehouse), assigns vendors,
and emails each a tokenised link with an `expiresAt`. Vendors fill and submit
their quote (`InquirySubmission → SUBMITTED`); a vendor sees only their own
assignment, never another's quote. EXIM opens the Rate Comparison view,
rejects with remarks or approves one winner; an immutable
`ApprovedInquiryArchive` snapshot is written and the inquiry closed. Vendor
onboarding mirrors this with a tokenised registration form and a
correction loop. Every state change writes an `InquiryAuditLog` row.

### 5.7 Procurement / vendor management

The same link-based flow for goods-and-services vendors:
`VendorRegistrationRequest` → review with a correction loop → `Vendor`. Adds
escalation contacts, a blacklist path (a reason is mandatory), and the IT /
general asset registers (`AssetAssignment`).

### 5.8 Finance

**Travel claims** — one `travel_claims` row per claim; a filter-responsive
numbered analytics strip sits under the search bar. **Finance Dashboard** —
company-wide charts over travel claims plus the PMG projects Finance can see.
**Project billing / collections** — the `pmg_billing_collection_*` tables,
planned vs actual per month. **Invoice OCR** — Finance picks a project,
uploads a supplier invoice, the OCR pipeline extracts the fields for review,
and the confirmed record appears in the project's financial view.

### 5.9 Tasks & calendar

A general task system separate from PMG's scrum board, reached from its own
sidebar item. A **master view** (all tasks the user can see) and a
**per-project view**, with four synchronised views: **List** (grouped),
**Board** (Kanban, seven status columns), **Calendar** (month grid, task due
dates + events), **Gantt** (timeline). A task has status, priority, optional
project, optional `parentTaskId` (subtask, cascades on delete), start / due
dates, tags, `timeEstimateMinutes`, and an `orderKey` (midpoint insert).
Opening a task opens a resizable right drawer that edits every property
inline. Starting a timer stops any other running timer for that employee and
inserts an open `TaskTimeEntry`; stopping fills `endedAt` +
`durationSeconds`. Every change appends a `task_activity` row. A calendar
event is a `calendar_events` row (not a task). HR cannot create tasks
(`NOT rls.is_hr()`). Visibility: creator, assignee, shared-project members;
heads / PMG / Admin see all.

### 5.10 AI chat & RAG

**Figure 5.4 — Ingestion + retrieval**

```mermaid
flowchart LR
  up["Upload a document (dept)"] --> d["Document (PENDING) + IngestionJob"]
  d --> ex["PyMuPDF extract -> chunk"]
  ex --> emb["Embed -> PCA reduce"]
  emb --> qd[("Qdrant: vector + dept payload")]
  d --> ready["Document READY"]
  q["User asks a question"] --> rt["Embed query -> Qdrant search filtered by the user's department"]
  rt --> ctx["Top chunks as context"]
  ctx --> llm["LLM answer with citations"]
```

Retrieval is filtered to the department that ingested the document, so the
assistant never answers from a document the asker could not otherwise read.

### 5.11 Cross-cutting

| Concern | How |
|---|---|
| **Notifications** | `hr_notifications`: `SELECT` / `UPDATE` where `recipient_employee_id = rls.empno()`, inserted by the system; a bell in the shell with imminent items. |
| **Audit log** | `audit_logs`: every state change (`action`, `moduleName`, `recordId`, previous / new value). Read by HR / Admin. |
| **Data flags** | `data_flags`: a right-click "this looks wrong" marker on any entity, routed to a responsible department, `OPEN` until resolved. |
| **Reminders** | `reminders` + `/api/reminders/*`: a per-employee reminder (`ownerEmpno`, `dueAt`, `frequency` ONCE / DAILY / WEEKLY / MONTHLY, `status` SCHEDULED → FIRED → DONE / CANCELLED), optionally attached to an entity (`entityType` / `entityId`). A `ReminderButton` sits on leave applications, collection rows and the like. The `reminderWorker` job fires due reminders and reschedules recurring ones. |
| **Global search** | one search over the entities the caller can see. |
| **Theming** | Settings → Appearance. **Mode** (light / dark / system) plus a **theme gallery of 13** built-in palettes (Global-ERP default, Nord, Rose Pine, Catppuccin, Tokyo Night, Gruvbox, Dracula, Solarized, Everforest, Kanagawa, Ayu, GitHub, Atom One), each with a real light and dark variant. Picking a theme rewrites the CSS design tokens live (`applyTheme` injects a `<style>` block); a theme authors ~15 core colours and the rest (the primary tint ramp, the chart palette, the focus glow, the always-dark left rail) is derived with `color-mix()`. Apply previews on the real UI; the choice persists to `localStorage` and syncs to the account (`personalization.ui_theme`). Custom themes can be pasted (a tweakcn / shadcn export) or built from colours. |

---

## 6. Non-functional requirements

| Area | Requirement |
|---|---|
| Security | RLS on every table; deny by default; `password_hash` never leaves the DB layer; access tokens rejected once expired, one transparent refresh retry. |
| Auditability | every state change writes `audit_logs`; e-signatures (offer, agreement, exit interview) capture name + timestamp + IP; policy acknowledgments and inquiry archives are immutable. |
| Performance | the drawing-deadline cache and the leave-policy cache avoid per-request joins; RLS session config uses the simple query protocol (the pooler drops named prepared statements). |
| Availability | stateless API behind Render; Postgres and Qdrant managed; the ADMS receiver is idempotent (a `(serial, user, punchAt)` unique key) and always answers `200 OK` so a device keeps retrying safely. |
| Accessibility | all dashboard chart text legible in both light and dark themes; keyboard focus always visible. |
| Browser support | current Chrome / Edge / Firefox / Safari; the SPA is the only client (no native mobile). |

---

## 7. Operations

**Environments.** Production = Cloudflare Pages (`main`) + Render Docker
(`main`) + Supabase (pooled `:6543`, direct `:5432`). `rag_backend/.env`
points at **production**; never run `prisma migrate` / `db push` / seeds
against it from a dev machine. Local dev uses a scratch Postgres container.

**Migration + RLS procedure.** After a schema change: write the Prisma
migration, hand-write the matching `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`
SQL (additive, nullable / defaulted), regenerate the client, and — if the
change adds a table or a column that a policy must cover — regenerate and
re-apply the RLS SQL (`prisma/rls/generate.ts` checks the rule count against
the schema table count; `psql DIRECT_URL -1 -f RLS_apply.sql`). Additive
column adds to a table that already has a `FOR ALL` policy need no RLS
re-apply.

**Scheduled jobs** (`rag_backend/src/jobs/`): `autoTasks` (sync interview
rounds / drawing deadlines to tasks), `celebrations` (birthday / anniversary
notices), `compOffExpiry` (lapse unused credits, notify), `credentialDelivery`
(release a new hire's login on the joining date once both agreement signatures
are in), `leaveYearEnd` (carry-forward), `probationLeaveExpiry`,
`reminderWorker` (fire due reminders), `statutoryDataCheck` (flag employees
missing statutory data).

**Release checklist.** `tsc -b` + `vite build` green; `eslint` finding count
not increased; the RLS isolation suite green for any touched cluster; a
post-deploy smoke pass of the changed module.

---

## 8. Glossary (compressed)

| Term | Meaning |
|---|---|
| **Employee / User** | a person on payroll (`EMPNO`) / their login account. One-to-one at most. |
| **Department** | `dept-hr`, `dept-pmg`, `dept-fin`, the five design departments, `dept-admin`, `dept-delivery`, `dept-export`, `dept-procurement`. Drives most access. |
| **Head / HOD** | a `User` with role `TEAM_LEADER` / `SENIOR_MANAGER` / `MANAGEMENT` outside HR. Sees every project. |
| **Claims** | `empno`, `role`, `department_id`, `email` — set into the DB transaction per request, read by every RLS policy. |
| **Project assignment / access grant / department scope** | staffed on a project / an explicit visibility+edit grant / which design departments (and Mechanical bands) a project is visible to. |
| **Recruitment role / candidate / interview round** | a position / an applicant against it / one interview stage (default HR, Technical, Final; count editable). |
| **Offer letter / agreement** | the sent offer with a token accept page / the CEO-then-candidate signed employment contract. |
| **Onboarding submission** | the candidate-filled forms, `Pending` until HR approves and creates the `Employee` (+ optional `User`). |
| **Salary structure** | a versioned `hr_salary_structures` row; a CTC change inserts a new one. The offer's structure is a facsimile, not this. |
| **CTC** | annual cost to company; broken into basic / HRA / conveyance / medical / flexi / PF / gratuity / ESI / PT per the `ctc.*` `PolicyConfig` keys. |
| **Comp-off credit** | one earned day with its own 3-month expiry; not pooled. |
| **Attendance record / red day / penalty** | one row per employee per day; `is_red_day` = late OR short-hours; `penalty` `NONE` / `HALF_DAY` / `FULL_DAY` by the month's red-day count. |
| **Biometric punch / enrollment / fold** | a raw device event / the enroll-number-to-EMPNO map / the daily collapse of punches into first-in / last-out. |
| **Regularisation** | an employee's request to fix a day's punch times, decided by the reporting manager. |
| **Reimbursement** | an expense claim to one chosen senior-management approver; `PENDING_APPROVAL` → `APPROVED` / `REJECTED`. |
| **Approval request** | the generic `MANAGER` → `HR` → `MANAGEMENT_OVERRIDE` engine for leave and comp-off (not reimbursements). |
| **Drawing register / revision / deadline cache** | the editable per-department spreadsheet / a `T1` / `S2` / `R0` revision with planned + issued dates / the denormalised earliest-unissued date. |
| **Data flag** | a right-click "this looks wrong" marker routed to a department. |
| **Reminder** | a per-employee scheduled nudge, optionally attached to an entity. |
| **PolicyConfig** | editable business constants (`ctc.*`, `attendance.*`, `grievance.sla_days`, accrual rates). Logic reads from here, never hardcodes. |
| **RLS apply** | regenerate + `psql`-apply the row-level-security SQL after a schema change that a policy must cover. |
