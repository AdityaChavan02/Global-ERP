# Global-ERP — Glossary

| | |
|---|---|
| **Document** | Glossary of Terms — Global-ERP |
| **Document ID** | GLOBALERP-GLOSSARY |
| **Version** | 1.1 |
| **Version date** | 2026-09-10 |
| **Status** | Draft |
| **Owner** | Engineering |

One definition per term. Every other document uses these terms exactly as
defined here. If a term is missing, add it here first.

### Change log
| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-09-03 | — | Initial |
| 1.1 | 2026-09-10 | Engineering | Added the Recruitment & hiring section. |

---

## Organisation & people

| Term | Definition |
|---|---|
| **Organization** | The company that owns and uses Global-ERP. Historically a single MEP (Mechanical / Electrical / Plumbing) engineering consultancy that also ran project management, procurement and export-logistics functions; under the multi-tenant direction (see `MASTER-IMPLEMENTATION-PLAN.md`) this becomes a first-class `Organization` table row rather than a hardcoded identity. |
| **Global-ERP** / **Global-ERP** | The internal ERP web application described by this documentation set. One system covering HR, project management, design registers, procurement, export, finance, tasks and an AI assistant. |
| **Employee** | A person on the organization's payroll. Identified by `EMPNO`. Has an `Employee` record (HR data). May or may not have a login. |
| **User** | A login account. Has an email, a password hash, a `Role`, and a `department_id`. Created from an `Employee` during onboarding when that person needs system access. One `Employee` maps to at most one `User` (by `employee_id`). |
| **Department** | An organisational unit (`dept-hr`, `dept-pmg`, `dept-fin`, `dept-architecture`, `dept-structural`, `dept-mechanical`, `dept-electrical`, `dept-plumbing`, `dept-admin`, `dept-delivery`, `dept-export`, `dept-procurement`, …). A `User` belongs to one. Drives most access rules. |
| **HOD / Head** | Head of Department. In Global-ERP's role model, any `User` whose `Role` is `TEAM_LEADER`, `SENIOR_MANAGER`, or `MANAGEMENT` and whose department is not HR. A head sees every project. |
| **Reporting Manager** | Not a stored role. Derived from `Employee.reportingManagerId`: anyone with at least one direct report is treated as a manager for leave approval and read-scope. |
| **PMG** | Project Management Group. The department (`dept-pmg`) that creates projects, sets their department scope, grants project access, and runs the delivery "War Room". |
| **Delivery Head** | A `User` in `dept-delivery`. Sees every project; owns the delivery-head remarks and weekly-update commentary. |
| **Finance** | The department (`dept-fin` / `dept-finance`). Sees every project's financials; owns billing, collections, travel claims and finance records company-wide. |

## Roles (the `Role` enum on `User`)

| Value | Meaning |
|---|---|
| `JUNIOR` | An individual contributor. Sees only the projects they are staffed on. The default for a new login. |
| `EMPLOYEE` | Legacy value, predates the role rollout. Treated **exactly** like `JUNIOR` everywhere. Not offered in the onboarding UI. |
| `TEAM_LEADER` | A head (see HOD). |
| `SENIOR_MANAGER` | A head. |
| `MANAGEMENT` | A head. Top of the approval chain (`MANAGEMENT_OVERRIDE`). |
| `HR` | Human Resources. Combined with `department_id = 'dept-hr'` gives full HRMS reach. Explicitly excluded from project access. |
| `ADMIN` | System administrator. Combined with `department_id = 'dept-admin'` gives admin-console reach. Sees every project. |

## Project & access model

| Term | Definition |
|---|---|
| **Project** | A `PmgProject` row. Has a human-readable `projectId` (e.g. `"1007"`) that every `pmg_*` child table references by string, and a separate uuid `id`. |
| **Project assignment** | A `pmg_project_assignments` row: this employee is staffed on this project. This is what "onboarded to a project" means. Gives a junior visibility of that project. |
| **Project access grant** | A `pmg_project_access` row: `visibility_level` (`Basic` / `Financials` / `Full`), `can_edit`, `is_active`, `granted_by`. Granted by PMG, toggled by a department head. Required for `Full` visibility and for edit rights. |
| **Department scope** | A `pmg_project_department_scope` row: which of the five design departments a project is visible to. Chosen by PMG at project creation (all five checked by default), editable afterwards. For Mechanical, `sub_disciplines` narrows it to specific bands. No row = the department is out of scope and PMG's tracking table greys that column. |
| **Visibility level** | `Basic` (see the project and its delivery content), `Financials` (also billing / collections), `Full` (everything). |
| **Access model summary** | Every department except HR can reach projects. A junior sees a project only if staffed on it (`pmg_project_assignments`). A head sees all projects. HR sees none. Finance sees all projects' financials. |

## Design department

| Term | Definition |
|---|---|
| **Design sub-department** | One of five drawing-register departments: Architecture, Structural, Mechanical, Electrical, PHE&FF (Plumbing). Registered in `design_sub_departments`. |
| **Mechanical band / sub-discipline** | One of `General`, `ELV`, `FireFighting`, `Instrumentation`, `Utility`. A Mechanical employee may own one band via `Employee.designSubDiscipline`; they then see only that band's register rows (plus unbanded rows). A Mechanical HOD owns no band and sees all. |
| **Drawing register** | The editable spreadsheet of deliverables for one design department on one project (`pmg_deliverables` rows + their `pmg_drawing_revisions`). Architecture uses the Tender / Schematic / GFC layout; the others use GFC only. |
| **Revision** | A `pmg_drawing_revisions` row. `family` (`TENDER` / `SCHEMATIC` / `GFC`), `code` (`T1`, `S2`, `R0`, …), `plannedDate`, `issuedDate`, `isActual`. |
| **Deadline cache** | `PmgDeliverable.deadline`: a denormalised value (earliest planned-unissued revision, else latest issued) kept fresh by `syncDrawingDeadline()` so PMG's existing 30/90/weekly views read one column, not a join. |
| **GFC** | "Good For Construction" — the final issued revision family. |
| **Organization doc number** | The composed drawing number produced by `constants/documentNumberStandard.ts`. |

## PMG War Room

| Term | Definition |
|---|---|
| **War Room** | The PMG dashboard: Overview / Delivery Plan / Weekly Scrum / WWW / Backlog & Premortem / Billing tabs. |
| **Delivery Plan** | The merged 90-day / 30-day / weekly horizon view of planned vs issued revisions. |
| **Weekly Scrum** | The Kanban board of `pmg_scrum_tasks`. Some tasks are auto-generated from drawing deadlines (`source = "auto_deadline"`). |
| **WWW** | "What / by When / by Who" — the `pmg_www_items` action tracker. |
| **Premortem** | A `pmg_premortems` risk row: risk description, failure mode, severity, mitigation, owner, target date. |
| **HOD weekly update** | `pmg_hod_weekly_updates`: current status + upcoming plan text per project per department per week. |
| **Delivery-head remark** | `pmg_delivery_head_remarks`: the delivery head's weekly note per project. |
| **Data flag** | A `data_flags` row: a right-click "this looks wrong" marker on any entity, routed to a responsible department, `OPEN` until resolved. |

## Task management

| Term | Definition |
|---|---|
| **Task** | A `tasks` row. `status`, `priority`, optional `projectId`, optional `parentTaskId` (subtask), `startDate`, `dueDate`, `tags`, `timeEstimateMinutes`, `orderKey`. |
| **Task status** | `TO_DO`, `PLANNING`, `IN_PROGRESS`, `AT_RISK`, `UPDATE_REQUIRED`, `ON_HOLD`, `COMPLETE`. The seven Board columns. |
| **Task priority** | `NONE`, `NORMAL`, `HIGH`, `URGENT`. |
| **Subtask** | A task with a `parentTaskId`. Deleting the parent cascades. |
| **Checklist item** | A `task_checklist_items` row inside a task: text + done + order. Round checkbox in the UI. |
| **Time entry** | A `task_time_entries` row. An open entry (`endedAt` null) is a running timer. `durationSeconds` is filled on stop. |
| **Activity feed** | `task_activity` rows: `created` / `status` / `priority` / `assignee` / `due_date` / `checklist` / `comment` / `title` / `time`, each with `fromValue` / `toValue`. |
| **Calendar event** | A `calendar_events` row: a meeting or reminder shown on the task Calendar alongside task due dates. Not a task (no status / board semantics). |
| **View** | One of List (Airtable-style, grouped), Board (Kanban), Calendar (month grid), Gantt (timeline). All four read the same task set; edits in one show in the others. |
| **Master view / project view** | The Tasks screen with no project filter (all tasks the user can see) vs filtered to one project. |

## Recruitment & hiring

| Term | Definition |
|---|---|
| **Recruitment role** | A `recruitment_roles` row: a position being hired for. Carries `status` (`JD Pending` / `Open` / `On Hold` / `Filled` / `Closed`), `employment_type` (`FullTime` / `Contract` / `Intern`), reporting manager, `work_mode` (`InOffice` / `OnSite` / `Remote` / `Hybrid`) with office or site, and the contract / intern extras. |
| **JD request** | HR asks a named employee for the job description. The role sits at `JD Pending`; the requester uploads the file from `/hrms/recruitment-requests` and the role auto-opens. |
| **Recruitment candidate** | A `recruitment_candidates` row against a role. `stage`: `Applied` → `Screening` → `Interviewing` → `Offer` → `Onboarding` → `Hired`, or `Rejected` / `Withdrawn`. |
| **Interview round** | An `interview_rounds` row. A candidate starts with three (`HR` / `Technical` / `Final`); HR can add or remove rounds. `status`: `Locked` → `Pending` → `Scheduled` → `Completed` / `Cleared` / `Rejected`. `outcome`: `Selected` / `Hold` / `Rejected`. |
| **Recruitment form submission** | A `recruitment_form_submissions` row: a tokenised interview **application** (candidate, with CV) or **feedback** (interviewer, tied to a round) form. `hrReview` holds the internal "HR Use Only" block on a feedback form. |
| **Offer letter** | An `OfferLetter` row. Sent by email as a token link; `acceptance_token`, `accepted_at`, `acceptance_name`, `acceptance_ip` record the candidate's typed-name e-signature. Acceptance creates the `OnboardingSubmission`. Never rewritten when CTC is revised. |
| **Salary structure (offer)** | The earnings / gross / statutory-deductions / net-take-home / employer-cost table on an offer, computed from the CTC and the `ctc.*` policy constants (`buildOfferSalaryRows`). A facsimile for the letter, not a stored `hr_salary_structures` row. |
| **Employment agreement** | An `agreements` row, drafted by HR after onboarding approval. `status`: `HrApproved` → `CeoSigned` → `CandidateSigned` → `Completed`. Both signatures gate the login creation on the joining date. |
| **Start onboarding** | The HR action on an accepted (or offer-stage) candidate that ensures an `OnboardingSubmission` and emails the candidate the onboarding pack (portal + ESI + EPF + Nomination links). |

## HRMS

| Term | Definition |
|---|---|
| **Onboarding submission** | An `OnboardingSubmission` (plus optional `ESISubmission` / `EPFSubmission` / `NominationSubmission`): the candidate-filled forms, `Pending` until HR approves and converts them into an `Employee` (+ optionally a `User`). Created automatically when a candidate accepts an offer, or manually by **Start onboarding**. |
| **Salary structure** | A versioned `hr_salary_structures` row. Never updated in place: a CTC change inserts a new row and closes the previous `effectiveTo`. |
| **CTC** | Cost To Company. Annual. Broken into basic / HRA / conveyance / medical / flexi / PF / gratuity / ESI / PT per the `ctc.*` `PolicyConfig` keys. |
| **Payslip** | A `payslips` row, one per employee per month per year. |
| **Leave balance** | `hr_leave_balances`: pooled per employee per `LeaveType` (accrued / used / pending / carried-forward). |
| **Comp-off credit** | `hr_comp_off_credits`: one earned comp-off day with its own 3-month expiry. Tracked individually, not pooled. |
| **Approval request** | `hr_approval_requests` + `hr_approval_steps`: the generic approve/reject engine reused by leave, comp-off and reimbursements. Stages: `MANAGER` → `HR` → `MANAGEMENT_OVERRIDE`. |
| **Attendance record** | `hr_attendance_records`: one row per employee per day. `isRedDay` = late OR short-hours. `penalty` (`NONE` / `HALF_DAY` / `FULL_DAY`) assigned at punch-out based on the month's accumulated red days. |
| **Grievance** | `hr_grievances`: one SLA-tracked issue. `slaDeadline` fixed at submission from `grievance.sla_days`. |
| **Policy document / acknowledgment** | `hr_policy_documents` (versioned, content-hashed) and `hr_policy_acknowledgments` (create-only, tamper-evident, snapshots the hash at acceptance). |
| **PolicyConfig** | `hr_policy_config`: editable business constants (accrual rates, caps, notice periods, SLA days). Business logic reads from here, never hardcodes. |

## Export & procurement

| Term | Definition |
|---|---|
| **Export vendor** | A logistics vendor (freight forwarder, packer, warehouse). Onboarded via a tokenised link → `ExportVendorSubmission` → review → `ExportVendor`. |
| **Inquiry** | An `ExportInquiry`: an RFQ (Ocean / Air / Rail / Road / Customs / Transport / Packing-Labelling-Warehouse) that EXIM sends to assigned vendors. |
| **Inquiry submission** | An `InquirySubmission`: one vendor's quoted response to an inquiry, filled through a tokenised link. |
| **Rate comparison** | The side-by-side view of all vendor submissions for one inquiry, used to pick a winner. |
| **Approved inquiry archive** | `ApprovedInquiryArchive`: an immutable snapshot of the inquiry + winning submission at approval time. |
| **Procurement vendor** | A `Vendor` (goods/services supplier), created from a `VendorRegistrationRequest` after review. Has escalation contacts. |
| **Vendor registration request** | A `VendorRegistrationRequest`: tokenised form, status machine (`DRAFT` → `SUBMITTED` → `IN_REVIEW` → `APPROVED` / `CORRECTION_REQUIRED` / `REJECTED` / `BLACKLISTED`). |

## Technical

| Term | Definition |
|---|---|
| **RLS** | PostgreSQL Row-Level Security. Every access rule is enforced by a `CREATE POLICY` on the table, not only by application code. |
| **RLS claims** | The JSON `{ empno, role, department_id, email }` the backend injects per request via `set_config('request.jwt.claims', …, true)` inside the transaction, which the policies read through `rls.claim()`. |
| **RLS helper** | A `SECURITY DEFINER` function in schema `rls` (`rls.project_visible()`, `rls.task_visible()`, …) that reads tables directly and never re-enters RLS, used to express policies without recursion. |
| **`req.db`** | The per-request RLS-scoped Prisma client, wired by `attachRlsDb` middleware. Routes use this, not the global superuser client. |
| **Bypass client** | A plain `PrismaClient` used only for reads that are legitimately unscoped (the assignee directory, for example). |
| **Migration folder** | `prisma/migrations/<ts>_<name>/` with `migration.sql` (additive, guarded, auto-applied by `prisma migrate deploy`) and `RLS_apply.sql` (idempotent policy DDL, hand-applied via `psql`). |
| **RAG** | Retrieval-Augmented Generation. The AI chat pipeline: ingest documents → chunk → embed → PCA-reduce → store in Qdrant → retrieve on query → answer. |
| **PCA model** | `rag_backend/models/pca_model.json` (~34 MB, Git LFS): the fitted dimensionality-reduction transform applied to embeddings when `PCA_ENABLED=true`. |
| **Design token** | A semantic CSS variable / Tailwind utility (`text-section`, `bg-crit-soft`, `rounded-card`, `var(--chart-1)`) that the UI uses instead of raw colours / sizes. Enforced by an eslint `no-restricted-syntax` rule. |
| **ResizableDrawer** | The right-side slide-over panel primitive (`ui/resizable-drawer.tsx`) that replaces modal dialogs; width is drag-adjustable and persisted per `storageKey`. |
