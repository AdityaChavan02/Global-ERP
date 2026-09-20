# Functional Requirements Specification — Global-ERP

| | |
|---|---|
| **Document** | Functional Requirements Specification — Global-ERP |
| **Document ID** | GLOBALERP-FRS |
| **Version** | 1.1 |
| **Version date** | 2026-09-10 |
| **Status** | Draft |
| **Owner** | Engineering / QA |
| **Applies to** | Global-ERP — the organization's internal ERP |
| **Traces to** | `SRS.md` §9 modules · `TEST-PLAN.md` traceability matrix |

### Change log
| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-09-03 | — | Initial. FR items for every module in the SRS tree. |
| 1.1 | 2026-09-10 | Engineering | Added §11.1.A0 Recruitment & hiring pipeline, FR-11.1.50 to FR-11.1.78. |

---

## How to read this document

- Each requirement is `FR-<section>.<seq>`, one testable sentence, with a
  **MoSCoW** priority (Must / Should / Could / Won't-yet).
- **AC** = acceptance criteria: the observable checks that prove the FR is met.
- **Validation** = field-level rules. **Errors** = the exact failure states
  and messages.
- "SHALL" is normative. Where a rule is enforced by RLS as well as the app,
  it says `[+RLS]`.
- Numbering matches `SRS.md` §9 (e.g. FR-11.1.x ↔ SRS §9.1 / module 11.1).

---

## 11.1 Identity & Access Management

### 11.1.A0 Recruitment & hiring pipeline

SRS §9.1.A0. HR-department only unless noted `[requester]` (any signed-in
employee, controller-scoped to their EMPNO) or `[token]` (public, no login).

**Roles**

| ID | Pri | Requirement |
|---|---|---|
| FR-11.1.50 | Must | HR SHALL open a `RecruitmentRole` with at least a title; optional department, headcount (default 1), `employmentType` in {`FullTime`, `Contract`, `Intern`} (default `FullTime`), reporting manager, `workMode` in {`InOffice`, `OnSite`, `Remote`, `Hybrid`}, office or site, and the engagement-specific fields (contract purpose / end date / rate; intern purpose / mentor / start / end / stipend). |
| FR-11.1.51 | Must | Opening a role with a named JD requester SHALL create it at `status = "JD Pending"`, record `jdRequestedFrom` / `jdRequestedAt`, and notify that employee in-app and by email. |
| FR-11.1.52 | Must | `[requester]` The named employee SHALL upload the JD file from `/hrms/recruitment-requests`; on upload `jdFileUrl` / `jdSubmittedAt` SHALL be set and the role SHALL auto-flip to `status = "Open"`. |
| FR-11.1.53 | Must | A role at `status = "JD Pending"` SHALL NOT accept candidates. |
| FR-11.1.54 | Should | HR SHALL edit a role's status among {`Open`, `On Hold`, `Filled`, `Closed`}; `JD Pending` SHALL NOT be a manual choice. |

**Candidates & application**

| ID | Pri | Requirement |
|---|---|---|
| FR-11.1.55 | Must | HR SHALL add a `RecruitmentCandidate` to a role (or with a free-typed title), created at `stage = "Applied"` with three `InterviewRound` rows (`kind` HR / Technical / Final; round 1 `Pending`, rounds 2-3 `Locked`). |
| FR-11.1.56 | Should | HR SHALL email the candidate a tokenised interview-application form; a `RecruitmentFormSubmission` (`formType = "interview_application"`) SHALL track `Sent → Opened → Submitted`. |
| FR-11.1.57 | Must | `[token]` The candidate SHALL open the link without login, complete the application, attach a CV, and submit; `cvUrl` / `cvFileName` SHALL be written to the candidate. |
| FR-11.1.58 | Should | `[requester]` On application submit, the JD requester (or HR if none) SHALL Approve or Reject the application with a note; the decision SHALL be stored on the candidate (`applicationDecision*`) and SHALL NOT by itself change the candidate stage. |

**Interview rounds**

| ID | Pri | Requirement |
|---|---|---|
| FR-11.1.60 | Must | HR SHALL schedule a round with interviewer name / email, date-time and mode in {`In-person`, `Video`, `Phone`}; the round SHALL move `Pending → Scheduled` and the candidate `stage → Interviewing`. |
| FR-11.1.61 | Should | HR SHALL email the interviewer a tokenised feedback form linked to the round (`formType = "interview_feedback"`); HR MAY attach an internal `hrReview` block to the submission. |
| FR-11.1.62 | Must | HR SHALL record a round outcome in {`Selected`, `Hold`, `Rejected`}. `Rejected` → round `Rejected`, candidate `stage = "Rejected"`. `Hold` → round `Completed`, no advance. `Selected` before the last round → round `Cleared`, next round `Locked → Pending`. `Selected` on the last round → round `Cleared`, candidate `stage = "Offer"`. |
| FR-11.1.63 | Should | HR SHALL append an interview round (`roundNumber = max + 1`) and SHALL remove the last round only while it has no outcome; a candidate SHALL always keep ≥ 1 round. |
| FR-11.1.64 | Must | The candidate SHALL reach `stage = "Offer"` only when every one of its rounds is `Cleared`. |

**Offer letter**

| ID | Pri | Requirement |
|---|---|---|
| FR-11.1.70 | Must | HR SHALL send an offer with annual CTC, joining date and designation; the system SHALL create one `OfferLetter` with a unique `acceptance_token` and email the offer link. |
| FR-11.1.71 | Must | The offer SHALL show a salary structure derived from the CTC and the `ctc.*` `PolicyConfig` constants: Basic + DA, HRA, allowances, **gross salary**, statutory deductions (professional tax, PF, ESI when applicable, TDS on the new regime), **net take-home**, and the employer-side cost (employer PF, gratuity, total cost to company). The same rows SHALL appear on the HR preview, the candidate acceptance page and the downloadable PDF. |
| FR-11.1.72 | Must | A previously sent `OfferLetter` SHALL NOT be rewritten when the CTC is later revised; a revision is a new offer. |
| FR-11.1.73 | Must | `[token]` The candidate SHALL accept by typing their full name and ticking the acceptance box; `accepted_at`, `acceptance_name` and `acceptance_ip` SHALL be recorded and SHALL NOT be editable. |
| FR-11.1.74 | Must | On acceptance the system SHALL create an `OnboardingSubmission` (`status = "Pending"`), store its id on the offer and the candidate, move the candidate `stage → Onboarding`, and notify every HR employee. |
| FR-11.1.75 | Should | Opening an offer link after acceptance SHALL render read-only; a second acceptance SHALL be a no-op. |

**Start onboarding & agreement**

| ID | Pri | Requirement |
|---|---|---|
| FR-11.1.76 | Must | HR's **Start onboarding** SHALL ensure an `OnboardingSubmission` exists, email the candidate the onboarding pack (portal + ESI + EPF + Nomination links), move the candidate `stage → Onboarding`, and return whether the mail was sent; on mail failure the portal link SHALL be copied to the HR user's clipboard. |
| FR-11.1.77 | Should | HR SHALL draft an `Agreement` (`status = "HrApproved"`); the CEO (`User.is_ceo`, authenticated, not necessarily in `dept-hr`) SHALL sign it → `CeoSigned`; the candidate SHALL sign it on a tokenised page → `CandidateSigned` / `Completed`. |
| FR-11.1.78 | Must | Both agreement signatures present SHALL be a pre-condition for the credential-delivery job creating the login on the joining date. |

**Validation.** Role title: non-empty. Candidate email: RFC-valid, lowercased.
CTC: a positive number. Joining date: a date, not in the far past. Interviewer
email (for a feedback form): RFC-valid.

**Errors.**
- Add candidate to a `JD Pending` role → blocked, `"Add candidates once the
  job description is in."`
- Schedule a `Locked` round → `409 "Clear the previous round before
  scheduling this one."`
- Remove a non-last or already-decided round → `409` with the reason.
- Remove the only round → `409 "A candidate must keep at least one interview
  round."`
- Feedback form with no interviewer email → `400 "No interviewer email for
  this round."`
- Offer / onboarding-pack email fails → the row is still written; the toast
  states the mail failure.

### 11.1.A Onboarding

| ID | Pri | Requirement |
|---|---|---|
| FR-11.1.1 | Must | HR SHALL be able to generate a tokenised onboarding link bound to a candidate email with a submission deadline. |
| FR-11.1.2 | Must | The candidate SHALL be able to open the link without authentication and complete the Onboarding, ESI, EPF and Nomination forms, with partial progress saved. |
| FR-11.1.3 | Must | On submit, the system SHALL create one `OnboardingSubmission` (status `Pending`) plus the three statutory `*Submission` rows. |
| FR-11.1.4 | Must | HR SHALL be able to request a correction, which returns the submission to an editable state and notifies the candidate; the number of correction rounds SHALL be unlimited. |
| FR-11.1.5 | Must | HR SHALL be able to reject a submission with a mandatory reason; no `Employee` is created; the candidate is notified. |
| FR-11.1.6 | Must | On approval, HR SHALL supply department, designation, grade, `reportingManagerId`, `employmentType`, `dateOfJoining` and probation end date. |
| FR-11.1.7 | Must | The system SHALL reject the approval if an `Employee` already exists for the EMPNO or email, showing the existing record. |
| FR-11.1.8 | Must | On a unique approval, the system SHALL create an `Employee` (`status = ACTIVE`) carrying the candidate's form JSON. |
| FR-11.1.9 | Should | HR SHALL be able to choose, at approval, whether to also create a login, and if so pick a **System Role** from {Junior, Team Leader, Senior Manager, Management, HR, Admin}. |
| FR-11.1.10 | Should | Creating the login SHALL insert a `User` with the chosen role, the department, a temporary password hash and `employee_id = EMPNO`, and email the person their sign-in details. |
| FR-11.1.11 | Should | An `Employee` created without a login SHALL be grantable a login later from the admin console with the same role choice. |
| FR-11.1.12 | Must | After the deadline with no submission, the link SHALL stop accepting input and HR SHALL be able to regenerate it. |

**Validation.** Candidate email: RFC-valid, lowercased. EMPNO: non-empty,
unique. DOJ: a date, not in the far future. Reporting manager: an existing
`EMPNO`.

**Errors.**
- Duplicate EMPNO/email on approve → `409 "Already onboarded"`, existing
  record shown.
- Link opened after deadline → read-only, `"This onboarding link has
  closed."`
- Reject with empty reason → blocked, `"A reason is required to reject."`
- Login requested with no role selected → blocked, `"Select a system
  role."`

### 11.1.B Authentication & session

| ID | Pri | Requirement |
|---|---|---|
| FR-11.1.20 | Must | `POST /api/login` SHALL accept `{ email, password }`, verify against `User.password_hash` with bcrypt, and on success set httpOnly access and refresh cookies. |
| FR-11.1.21 | Must | A failed login SHALL return `401` with the same message whether the email is unknown or the password is wrong. |
| FR-11.1.22 | Must | On success the system SHALL insert a `RefreshToken` row and return the `User` shaped to exclude `password_hash`. |
| FR-11.1.23 | Must | `authMiddleware` SHALL reject any request whose access JWT is missing, malformed or expired with `401`. |
| FR-11.1.24 | Must | `POST /api/refresh` SHALL mint a new access cookie only if the refresh JWT is valid and its `RefreshToken` row exists and is unexpired. |
| FR-11.1.25 | Must | The SPA SHALL attempt `/api/refresh` once on a `401`, then route to `/login` if it also fails. |
| FR-11.1.26 | Must | `POST /api/logout` SHALL delete the `RefreshToken` row and clear both cookies. |
| FR-11.1.27 | Must | `attachRlsDb` SHALL set `request.jwt.claims` = `{ empno, role, department_id, email }` via `$executeRawUnsafe` inside the request transaction. `[+RLS]` |
| FR-11.1.28 | Should | A logged-out refresh token SHALL NOT be reusable (no matching row → `401`). |

### 11.1.C Role & project access

| ID | Pri | Requirement |
|---|---|---|
| FR-11.1.30 | Must | A `JUNIOR`/`EMPLOYEE` SHALL see a project only if a `pmg_project_assignments` row staffs them on it. `[+RLS]` |
| FR-11.1.31 | Must | A head (`TEAM_LEADER`/`SENIOR_MANAGER`/`MANAGEMENT`, non-HR) SHALL see every project at `Basic` and `Financials`. `[+RLS]` |
| FR-11.1.32 | Must | An HR user SHALL never have project access regardless of any grant row. `[+RLS]` |
| FR-11.1.33 | Must | `Full` visibility and any edit right SHALL require an active `pmg_project_access` row. `[+RLS]` |
| FR-11.1.34 | Must | PMG and ADMIN SHALL see and edit every project; Delivery SHALL see every project; Finance SHALL see every project's financials and edit billing/collections company-wide. `[+RLS]` |
| FR-11.1.35 | Must | PMG SHALL be able to grant, downgrade and deactivate a `pmg_project_access` row; a department head SHALL be able to toggle `is_active` for their own team members. |
| FR-11.1.36 | Must | PMG SHALL be able to staff and unstaff employees on a project (`pmg_project_assignments`). |
| FR-11.1.37 | Must | Every `pmg_*` child table's SELECT policy SHALL gate on `rls.project_visible(project_id, …)` so a relational join cannot widen visibility. `[+RLS]` |
| FR-11.1.38 | Should | The admin console SHALL let ADMIN change a `User`'s role and department, writing an `audit_logs` row. |

**Errors.** Access a project with no visibility → the project and its data
simply do not appear (no `403` leak of existence); a direct id fetch returns
`404`.

---

## 11.2 HRMS

### 11.2.A Employee master

| ID | Pri | Requirement |
|---|---|---|
| FR-11.2.1 | Must | HR and ADMIN SHALL read every `Employee`; a manager SHALL read their direct-report chain; an employee SHALL read their own record. `[+RLS]` |
| FR-11.2.2 | Must | HR SHALL edit any `Employee` field; an employee SHALL edit only the self-service subset (contact, emergency contact, family, education). |
| FR-11.2.3 | Must | Every edit SHALL write an `audit_logs` row with before/after. |
| FR-11.2.4 | Should | Approval/read-scope logic SHALL use `reportingManagerId`, never the free-text `reportingManager`. |

### 11.2.B Salary structure & CTC

| ID | Pri | Requirement |
|---|---|---|
| FR-11.2.10 | Must | Issuing or revising CTC SHALL insert a new `hr_salary_structures` row and set the previous row's `effectiveTo`; no in-place update. |
| FR-11.2.11 | Must | The breakup (basic, HRA, conveyance, medical, flexi, PF, gratuity, PT) SHALL be computed from the `ctc.*` `PolicyConfig` keys, not hardcoded. |
| FR-11.2.12 | Must | ESI applicability SHALL be set from the gross against the `esi.threshold` policy value; when applicable, employee and employer ESI SHALL be populated. |
| FR-11.2.13 | Must | A previously issued offer letter SHALL NOT change when CTC is revised. |

### 11.2.C Payroll / payslip

| ID | Pri | Requirement |
|---|---|---|
| FR-11.2.20 | Must | HR SHALL run payroll for a `(month, year)`, producing one `payslips` row per active employee, unique on `(empNo, payMonth, payYear)`. |
| FR-11.2.21 | Must | `lopDays` SHALL be derived from unapproved absence / penalties in `hr_attendance_records`; `paidDays = totalDays - lopDays`. |
| FR-11.2.22 | Must | EPF, PT, ESI and TDS SHALL be computed from policy; `netPayable = grossEarnings - totalDeductions`. |
| FR-11.2.23 | Must | Re-running a month SHALL overwrite only that month's rows and write an audit row. |
| FR-11.2.24 | Must | An employee SHALL see only their own payslips; HR SHALL see all. `[+RLS]` |

### 11.2.D Leave

| ID | Pri | Requirement |
|---|---|---|
| FR-11.2.30 | Must | An employee SHALL apply for leave with type, date range, optional half-day and reason. |
| FR-11.2.31 | Must | Apply SHALL be blocked if `accrued - used - pending < requested` (except types with no balance concept). |
| FR-11.2.32 | Must | Apply SHALL create an `hr_approval_requests` with stages `[MANAGER, HR]` (plus `MANAGEMENT_OVERRIDE` on escalation) and move `pending` on the balance. |
| FR-11.2.33 | Must | The MANAGER stage owner SHALL be the applicant's `reportingManagerId`; the HR stage SHALL be any HR user. |
| FR-11.2.34 | Must | On final approval, `pending` SHALL move to `used` and `decidedAt`/`approverEmployeeId` stamped; on rejection the `pending` SHALL be released. |
| FR-11.2.35 | Must | An approver SHALL be able to revert to the previous stage with a mandatory reason. |
| FR-11.2.36 | Should | An SLA lapse at a stage SHALL flag it overdue and notify the next role; an HR-stage lapse SHALL auto-escalate to `MANAGEMENT_OVERRIDE`. |
| FR-11.2.37 | Must | A comp-off leave SHALL consume a specific `hr_comp_off_credits` row (its own 3-month expiry), not a pooled balance. |
| FR-11.2.38 | Must | Earning a comp-off SHALL require an approved work request; the credit SHALL start `PENDING_WORK_APPROVAL` and become `CREDITED` on approval, `EXPIRED` at `expiryDate`. |
| FR-11.2.39 | Should | Every accrual, deduction, cap and lapse SHALL write an `hr_leave_accrual_logs` row with `balanceAfter`, so any balance is explainable. |
| FR-11.2.40 | Should | Monthly accrual SHALL run as a scheduled job reading rates/caps from policy; a re-run SHALL be idempotent. |

**Errors.** Insufficient balance → `"You have N days of <type>; you
requested M."` Overlapping approved leave → `"You already have approved
leave that overlaps these dates."`

### 11.2.E Attendance

| ID | Pri | Requirement |
|---|---|---|
| FR-11.2.50 | Must | An employee SHALL punch in and punch out; one `hr_attendance_records` row per `(employee, date)`. |
| FR-11.2.51 | Must | A punched-in-not-out row SHALL be a valid in-progress state, not an error. |
| FR-11.2.52 | Must | On punch-out, `hoursWorked` SHALL be computed; `isLate` and `isShortHours` SHALL be set from policy thresholds; `isRedDay = isLate OR isShortHours`. |
| FR-11.2.53 | Must | `penalty` SHALL be assigned at punch-out from the count of the month's prior red days per the `attendance.late_escalation.*` policy (free days → `HALF_DAY` → `FULL_DAY`). |
| FR-11.2.54 | Should | HR SHALL be able to correct a record with an audit row. |
| FR-11.2.55 | Must | An employee SHALL see their own register; a manager their team's; HR all. `[+RLS]` |

### 11.2.F–J (document centre, grievance, exit, policies, offer letters)

| ID | Pri | Requirement |
|---|---|---|
| FR-11.2.60 | Must | An employee and HR SHALL upload/read that employee's documents; nobody else. `[+RLS]` |
| FR-11.2.70 | Must | An employee SHALL raise a grievance; `slaDeadline` SHALL be fixed at submission from `grievance.sla_days` and not move if the policy changes. |
| FR-11.2.71 | Must | HR SHALL progress a grievance `OPEN → IN_PROGRESS → RESOLVED → CLOSED` with a resolution note on resolve. |
| FR-11.2.72 | Should | An SLA breach SHALL notify HR. |
| FR-11.2.80 | Must | Exit SHALL record resignation date and last working day; relieving generation SHALL be blocked until every clearance flag (`idCardReturned`, `laptopReturned`, `emailRevoked`, `duesCleared`, `knowledgeTransfer`) is true. |
| FR-11.2.81 | Should | An exit feedback form SHALL be captured once per `empNo`. |
| FR-11.2.90 | Must | HR SHALL upload a policy document; each upload SHALL be a new `hr_policy_documents` row with an incremented `version` and a SHA-256 `contentHash`. |
| FR-11.2.91 | Must | An acknowledgment SHALL snapshot `contentHashAtAcceptance`, be unique on `(policyDocumentId, employeeId)`, and never be updated or deleted. |
| FR-11.2.92 | Should | Publishing a new version SHALL re-prompt every active employee to acknowledge. |
| FR-11.2.100 | Should | HR SHALL generate an offer letter (CTC from the structure or entered), produce a PDF, and track `sent_at`. |

---

## 11.3 PMG

### 11.3.A Project lifecycle & scope

| ID | Pri | Requirement |
|---|---|---|
| FR-11.3.1 | Must | A PMG user SHALL create a project with a unique 4-digit `projectId`, name and discipline leads. |
| FR-11.3.2 | Must | The create dialog SHALL show all five design departments checked by default; checking Mechanical SHALL reveal its five band checkboxes, all checked. |
| FR-11.3.3 | Must | `POST /api/pmg/projects` SHALL insert the project and one `pmg_project_department_scope` row per checked department, with `subDisciplines` = checked bands or `[]` when all are checked. |
| FR-11.3.4 | Must | A duplicate `projectId` SHALL create nothing and return `409 "Project id already exists"`. |
| FR-11.3.5 | Must | `GET /api/pmg/projects/:id/scope` and `PATCH …/scope` SHALL be PMG-only. `[+RLS]` |
| FR-11.3.6 | Must | Removing a department from scope SHALL immediately hide the project from that department's members and grey its column in PMG's tracking table; existing register rows SHALL NOT be deleted. |
| FR-11.3.7 | Must | `rls.project_dept_in_scope` SHALL evaluate the Mechanical band against the caller's own `designSubDiscipline`, not any register row. `[+RLS]` |
| FR-11.3.8 | Must | Deleting a project SHALL cascade its scope rows; a `projectId` change SHALL cascade to child tables. |

### 11.3.B–H (board, plan, scrum, WWW, premortem, billing, weekly)

| ID | Pri | Requirement |
|---|---|---|
| FR-11.3.20 | Must | The Overview tab SHALL show, derived live from the registers, a KPI row, a "Needs PMG attention" panel and per-project planned-vs-issued progress bars, with no write path. |
| FR-11.3.30 | Must | The Delivery Plan tab SHALL have a Horizon selector (90-day / 30-day / weekly) and list drawings whose earliest unissued revision falls inside the horizon, reading `PmgDeliverable.deadline`. |
| FR-11.3.40 | Must | The Weekly Scrum board SHALL show `pmg_scrum_tasks` in status columns; a card advanced by an HOD SHALL record `movedBy`. |
| FR-11.3.41 | Must | Setting a drawing revision's planned date SHALL auto-create a `pmg_scrum_task` (`source = "auto_deadline"`, `deliverableId` set). |
| FR-11.3.50 | Must | The WWW tab SHALL list `pmg_www_items` with add / edit / mark-done. |
| FR-11.3.60 | Must | The Premortem tab SHALL capture risk description, failure mode, severity, mitigation, owner and target date. |
| FR-11.3.70 | Must | The Billing tab SHALL show `pmg_billing_collection_entries` with a month grid of planned vs `isActual` amounts per metric, editable by Finance and by project `can_edit` holders. `[+RLS]` |
| FR-11.3.80 | Should | An HOD SHALL record a weekly update (current status + upcoming plan) per project/department/week; the Delivery Head SHALL record one remark per project/week. |
| FR-11.3.90 | Should | The PMG sidebar SHALL expose "Master Deliverables" and "Vendor Master Data" as sub-items plus a project search bar; the "Vendor Master Data" tab SHALL be removed from the War Room tab strip. *(backlog)* |

---

## 11.4 Design Department

| ID | Pri | Requirement |
|---|---|---|
| FR-11.4.1 | Must | A design HOD/member SHALL open their department's register for any in-scope project with no `pmg_project_access` grant. `[+RLS]` |
| FR-11.4.2 | Must | The register SHALL render as an editable spreadsheet: renameable full-width section headers, drawing rows, and dynamic revision sub-columns per family. |
| FR-11.4.3 | Must | Architecture SHALL use the Tender + Schematic + GFC layout; every other department SHALL use GFC only. |
| FR-11.4.4 | Must | Every cell edit SHALL go through `req.db` and surface any RLS rejection to the user. |
| FR-11.4.5 | Must | "+" on a family header SHALL add an empty revision column with the next code (`T-n` / `S-n` / `R-n`). |
| FR-11.4.6 | Must | Setting a revision `plannedDate` SHALL auto-create the linked scrum task and recompute the deadline cache. |
| FR-11.4.7 | Must | Marking a revision issued SHALL set `issuedDate` + `isActual` and recompute the deadline cache (`earliest planned-unissued`, else `latest issued`). |
| FR-11.4.8 | Must | A Mechanical banded member SHALL see only their own band's rows plus unbanded rows; the Mechanical HOD SHALL see every band. `[+RLS]` |
| FR-11.4.9 | Must | A project scoped to a band the caller is not in SHALL return zero register rows to that caller. `[+RLS]` |
| FR-11.4.10 | Should | The register footer SHALL roll up totals per section and per department. |
| FR-11.4.11 | Should | A QA-QC inspection SHALL be logged with type, result (`Pass`/`Fail`/`Conditional`), inspector, date and an optional drawing link. *(C14, backlog)* |
| FR-11.4.12 | Should | A materials pipeline row SHALL capture material, grade, quantity, unit, supplier, optional vendor cross-ref, delivery date and status. *(C15, backlog)* |
| FR-11.4.13 | Could | Architecture SHALL track BIM models (LOD 200–500, status) and design specs (Facade / Interior Finish / Spatial Layout / Landscape). |

---

## 11.5 Export

| ID | Pri | Requirement |
|---|---|---|
| FR-11.5.1 | Must | EXIM SHALL generate a tokenised vendor-registration link bound to an email. |
| FR-11.5.2 | Must | The vendor SHALL fill the sectioned form without login; submit creates an `ExportVendorSubmission`. |
| FR-11.5.3 | Must | EXIM SHALL request a revision by highlighting specific sections; the vendor SHALL edit only those; each resubmission creates an `ExportVendorSubmissionRevision` preserving history. |
| FR-11.5.4 | Must | Approve SHALL create an `ExportVendor` with a generated `vendorId` and `logisticsModes`; reject SHALL notify the vendor. |
| FR-11.5.10 | Must | EXIM SHALL create an inquiry of one of seven form types and fill the buyer-side sections (A/B/C[/D]). |
| FR-11.5.11 | Must | EXIM SHALL assign N vendors; each SHALL get an `InquiryVendorAssignment` with a unique `accessToken`, an email and an `expiresAt`. |
| FR-11.5.12 | Must | A vendor SHALL open only their own link and fill only their quote sections; submit sets `InquirySubmission = SUBMITTED`. |
| FR-11.5.13 | Must | A vendor SHALL NOT be able to see another vendor's submission for the same inquiry. `[+RLS]`/token-scope |
| FR-11.5.14 | Must | EXIM SHALL open a Rate Comparison view of all submissions side by side. |
| FR-11.5.15 | Must | EXIM SHALL reject a submission with remarks (vendor notified) or approve exactly one as the winner. |
| FR-11.5.16 | Must | Approval SHALL write an immutable `ApprovedInquiryArchive` snapshot of the inquiry and winning submission. |
| FR-11.5.17 | Must | Every inquiry state change SHALL write an `InquiryAuditLog` row. |
| FR-11.5.18 | Should | An inquiry delete SHALL be soft (`deletedAt`, `deletionReason`) with an audit row; archives SHALL never be deleted. |
| FR-11.5.19 | Should | A vendor opening an expired link SHALL see a read-only "this inquiry has closed" state. |
| FR-11.5.20 | Could | EXIM SHALL be able to clone an inquiry to re-run with revised requirements. |

---

## 11.6 Procurement / Vendor Management

| ID | Pri | Requirement |
|---|---|---|
| FR-11.6.1 | Must | Procurement SHALL generate a tokenised registration link; the vendor SHALL fill `VendorRegistrationData` and upload the mandatory `VendorDocumentType` documents. |
| FR-11.6.2 | Must | The request SHALL follow `DRAFT → SUBMITTED → IN_REVIEW → APPROVED / CORRECTION_REQUIRED / REJECTED / BLACKLISTED`, with `CORRECTION_REQUIRED → SUBMITTED` on resubmission. |
| FR-11.6.3 | Must | Passing the `submissionDeadline` with no submission SHALL auto-submit (`autoSubmittedAt`) and freeze the token. |
| FR-11.6.4 | Must | Approve SHALL create a `Vendor` (`vendorId` from `VendorSequence`) linked to the request. |
| FR-11.6.5 | Must | Blacklist SHALL require a reason and set `blacklistedBy`/`blacklistedAt`. |
| FR-11.6.6 | Must | Escalation contacts SHALL be editable as an ordered list synced via Prisma model methods (not raw SQL). |
| FR-11.6.7 | Must | Every state change SHALL write a `VendorAuditLog` row. |
| FR-11.6.10 | Should | IT asset assignments SHALL be tracked per employee (`AssetAssignment` + `ITAssetDetail`); general/vendor assets separately. |

---

## 11.7 Finance

| ID | Pri | Requirement |
|---|---|---|
| FR-11.7.1 | Must | The Finance Dashboard SHALL show company-wide charts over `travel_claims` sliced by expense type, project, department and period. |
| FR-11.7.2 | Should | The Finance Dashboard SHALL also list the PMG projects the Finance user can see (RLS already permits; frontend pending). *(backlog)* |
| FR-11.7.3 | Must | Travel Claims data entry SHALL create one `travel_claims` row per claim with employee, project, expense date/type, from/to, purpose, amount and `clientBillable`. |
| FR-11.7.4 | Should | The Travel Claims page SHALL show a numbered analytics strip (count, total, billable split, top project) below the search bar that recomputes on every filter change within 300 ms. *(backlog)* |
| FR-11.7.5 | Must | Finance SHALL edit `pmg_billing_collection_*` for any project (planned vs actual per metric per month). `[+RLS]` |
| FR-11.7.10 | Should | Finance SHALL upload an invoice; the system SHALL store it, run OCR, and return `{ invoiceNumber, date, particulars, amount, raw }`. |
| FR-11.7.11 | Should | The verification form SHALL pre-fill the OCR result and let the user correct any field before confirming. |
| FR-11.7.12 | Should | Confirm SHALL insert a `ProjectFinanceRecord` with `recordType`, the four fields, `documentUrl` and `extractedMetadata` = the raw OCR response. |
| FR-11.7.13 | Must | If OCR is unavailable the verification form SHALL open empty and manual entry SHALL still complete the flow. |
| FR-11.7.14 | Must | Confirm SHALL be blocked (`403` + RLS) if the user lacks financial-edit rights on the project. |

---

## 11.8 Task Management

### Core model

| ID | Pri | Requirement |
|---|---|---|
| FR-11.8.1 | Must | A non-HR authenticated user SHALL create a task with at least a title; `createdBy = empno`. `POST` SHALL be refused for HR. `[+RLS]` |
| FR-11.8.2 | Must | A task SHALL have `status` ∈ {TO_DO, PLANNING, IN_PROGRESS, AT_RISK, UPDATE_REQUIRED, ON_HOLD, COMPLETE} and `priority` ∈ {NONE, NORMAL, HIGH, URGENT}. |
| FR-11.8.3 | Must | A task MAY have a `projectId` (→ `pmg_projects.projectId`), a `parentTaskId` (subtask), `startDate`, `dueDate`, `tags[]`, `timeEstimateMinutes` and a float `orderKey`. |
| FR-11.8.4 | Must | Setting `status = COMPLETE` SHALL stamp `completedAt = now()`; any other status SHALL clear it. |
| FR-11.8.5 | Must | Deleting a task SHALL cascade its subtasks, assignees, checklist, comments, activity and time entries. |
| FR-11.8.6 | Must | A task SHALL be visible to its creator, its assignees, heads/PMG/admin, and anyone who can see its project. `[+RLS]` |
| FR-11.8.7 | Must | Status / checklist / comment edits SHALL require `rls.task_editable`; assignee-list changes and delete SHALL require `rls.task_manageable`. `[+RLS]` |

### Views

| ID | Pri | Requirement |
|---|---|---|
| FR-11.8.10 | Must | The Tasks screen SHALL offer List, Board, Calendar and Gantt views, selectable via `?view=`; all four SHALL read the same task set. |
| FR-11.8.11 | Must | A **master view** (no project filter) SHALL show every task the user can see; a **project view** (`?project=<id>`) SHALL filter to that project. |
| FR-11.8.12 | Must | **List** SHALL group tasks by status with collapsible headers, expandable subtasks (loaded on demand), and an inline "+ Add task" per group that creates a task in that status. |
| FR-11.8.13 | Must | **Board** SHALL show one column per status, an add-task control in each column, and drag-and-drop between columns that patches `status` and appends an activity row. |
| FR-11.8.14 | Must | **Calendar** SHALL render a month grid with task due-date markers and calendar events; a day-hover "+" SHALL offer "Task" (dueDate = that day) or "Event". |
| FR-11.8.15 | Must | **Gantt** SHALL draw a bar per task from `startDate` to `dueDate` with a "today" line. |
| FR-11.8.16 | Must | A change made in one view SHALL be reflected in the others on their next load / mutation (single source of truth, no per-view state). |

### Drawer & detail

| ID | Pri | Requirement |
|---|---|---|
| FR-11.8.20 | Must | Opening a task SHALL open a **right-side resizable drawer**; the left edge SHALL be draggable to widen; the width SHALL persist per surface in `localStorage`. |
| FR-11.8.21 | Must | The drawer SHALL edit inline: title (commit on blur/Enter), status, priority, start/due dates (DatePicker), assignees (chips + directory-search popover), project, tags (chips + add), estimate (minutes). |
| FR-11.8.22 | Must | The drawer SHALL list subtasks and allow "+ Add subtask". |
| FR-11.8.23 | Must | The drawer SHALL show checklist items as round checkboxes with toggle / add / delete. |
| FR-11.8.24 | Must | The drawer SHALL show a comment box and an activity feed rendering "You changed <field> from X to Y · <time>". |

### Time tracking

| ID | Pri | Requirement |
|---|---|---|
| FR-11.8.30 | Must | "Start" SHALL insert an open `TaskTimeEntry` (`startedAt = now`, `endedAt` null) after stopping any other running entry for that employee. |
| FR-11.8.31 | Must | "Stop" SHALL set `endedAt` and `durationSeconds`. |
| FR-11.8.32 | Must | There SHALL never be more than one open time entry per employee. |
| FR-11.8.33 | Should | The drawer SHALL show a live-ticking elapsed time while a timer runs and total logged time against the estimate. |
| FR-11.8.34 | Should | A manual time entry (`{ minutes }`) SHALL be supported. |
| FR-11.8.35 | Must | A time entry SHALL be visible to its owner or to anyone who can manage the task. `[+RLS]` |

### Calendar events

| ID | Pri | Requirement |
|---|---|---|
| FR-11.8.36 | Must | A calendar event SHALL have a title, date, optional start/end time, `allDay`, optional location, optional project and attendees. |
| FR-11.8.37 | Must | An event SHALL be visible to its creator, its attendees, heads/PMG/admin and anyone who can see its project. `[+RLS]` |
| FR-11.8.38 | Must | Events SHALL be created/edited via a dialog (not the drawer) and appear on the Calendar view alongside task due dates. |

### Dashboard pull-through

| ID | Pri | Requirement |
|---|---|---|
| FR-11.8.40 | Should | The employee dashboard SHALL greet "Good morning <name>" and show the same visible task set grouped by status, highlighted by priority and overdue, with a "today" section. *(backlog)* |
| FR-11.8.41 | Should | The dashboard SHALL show a pie chart of the user's task count by project and a combo bar+line chart of committed vs completed per selectable period (day/week/month/quarter/6-month/year). *(backlog)* |
| FR-11.8.42 | Must | All dashboard chart text SHALL be legible in both light and dark themes. |

---

## 11.9 AI Chat & RAG

| ID | Pri | Requirement |
|---|---|---|
| FR-11.9.1 | Must | A user SHALL upload a document; the system SHALL create a `Document` (`PENDING`) and an `IngestionJob` (`STARTED`). |
| FR-11.9.2 | Must | Ingestion SHALL extract per-page text/tables/image refs (PyMuPDF), chunk by section with `chapter`/`section`/`subsection` tags, embed each chunk, apply the PCA transform when `PCA_ENABLED=true`, and upsert into Qdrant keyed by `chunkId`. |
| FR-11.9.3 | Must | On success the job SHALL be `COMPLETED`; on any failure `FAILED` with the error captured and a retry starting a fresh, idempotent job. |
| FR-11.9.4 | Must | A question SHALL be embedded (with the same transform), similarity-searched in Qdrant **filtered to the asker's department**, and answered with page/section citations. |
| FR-11.9.5 | Must | When no chunk passes the similarity threshold the assistant SHALL say it has no document covering the question rather than answer unsupported. |
| FR-11.9.6 | Must | A `ChatSession` and its `Message` turns SHALL be visible only to the owning user. `[+RLS]` |

---

## 11.10 Cross-cutting

| ID | Pri | Requirement |
|---|---|---|
| FR-11.10.1 | Must | Every approval, acknowledgment, status change and destructive edit SHALL write an `audit_logs` row (actor, module, action, record, before/after, IP, UA). |
| FR-11.10.2 | Must | A notification SHALL be created with a deterministic `dedupeKey`, unique per `(recipient, dedupeKey)`, so scheduled re-runs do not duplicate. |
| FR-11.10.3 | Must | The shell SHALL show one notification bell with an unread count; `requiresAction` items SHALL remain until acted on. |
| FR-11.10.4 | Must | A user SHALL flag any entity (`entityType`, `entityId`, `remark`, `targetDept`); the flag SHALL be `OPEN` until the target department resolves it; both the flagger and the target department SHALL see it. `[+RLS]` |
| FR-11.10.5 | Should | The PMG sidebar SHALL include a project search bar filtering the visible project list. *(backlog)* |

---

## Non-functional requirements (index)

Full text in `SRS.md` §14. IDs: NFR-PERF.1–2, NFR-SEC.1–4, NFR-AVAIL.1–2,
NFR-AUDIT.1, NFR-A11Y.1, NFR-COMPAT.1, NFR-DATA.1, NFR-RPT.1–2.

---

## Deferred / Won't-yet (this version)

| ID | Item | Reason |
|---|---|---|
| FR-X.1 | External client portal | out of scope |
| FR-X.2 | Native mobile apps | responsive web only |
| FR-X.3 | Accounting-package integration | out of scope |
| FR-X.4 | Statutory e-filing transmission | facsimiles only |
| FR-X.5 | Aadhaar / DigiLocker / e-Sign | not required internally |
| FR-11.1.29 | Login lockout after N failures | open item (NFR-SEC.3) |
