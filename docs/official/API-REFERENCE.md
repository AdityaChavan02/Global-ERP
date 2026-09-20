# Global-ERP — API Reference

| | |
|---|---|
| **Document** | API Reference — Global-ERP |
| **Document ID** | GLOBALERP-API |
| **Version** | 1.1 |
| **Version date** | 2026-09-10 |
| **Status** | Draft |
| **Owner** | Engineering |
| **Generated from** | `rag_backend/src/routes/*.ts` (mounted in `src/app.ts`) |

### Change log
| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-09-03 | — | Initial. One pass per route module. |
| 1.1 | 2026-09-10 | Engineering | Added the recruitment tracker, recruitment requests, hiring pipeline / agreements, and public candidate / interviewer token routes. |

---

## Conventions

- Base URL: the Render service origin. All paths below are under it.
- **Auth column:**
  - `cookie` — requires a valid access-JWT cookie (`authMiddleware`).
  - `cookie + RLS` — also runs `attachRlsDb`; the response is row-filtered by
    the caller's claims. This is the norm for project / task / finance data.
  - `HR dept` — `requireHrDepartment` (role `HR` + `department_id = dept-hr`).
  - `EXIM` — `isEXIM` guard (`department_id = dept-export`).
  - `owner` — `requireEmployeeOwnership` (self, or manager of the target).
  - `token` — no login; an unguessable path/query token + a deadline.
  - `public` — intentionally unauthenticated.
- Responses are JSON `{ success, ... }` or `{ success: false, error }`.
  Standard codes: `200/201` ok, `400` validation, `401` unauthenticated,
  `403` authorised-but-forbidden, `404` not found / not visible, `409`
  conflict, `500` server.
- Where RLS also enforces a rule, the effective access is the **intersection**
  of the guard and the policy: a route with only `cookie` on a `pmg_*` table
  still returns only the caller's visible rows.

---

## Auth — `authRoutes` (`/api`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/login` | public | `{ email, password }` → sets access + refresh cookies, returns shaped `User`. `401` on any failure (same message for unknown email and bad password). |
| POST | `/api/logout` | cookie | deletes the `RefreshToken` row, clears cookies. |
| POST | `/api/refresh` | cookie (refresh) | mints a new access cookie if the refresh JWT + row are valid. |

## Personalization — `personalizationRoutes` (`/api`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/personalization/:userId` | cookie + RLS | chat/assistant personalization for the user (self only). |
| PATCH | `/api/personalization/:userId` | cookie + RLS | update it. |

## Employees & onboarding — `employeeRoutes` (`/api`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/onboarding/submit` | public | candidate submits the onboarding form → `OnboardingSubmission` (`Pending`). |
| GET | `/api/onboarding/submissions` | HR dept | list submissions. |
| GET | `/api/onboarding/submission/:id` | public (id) | fetch one submission (used by the candidate link). |
| POST | `/api/employee/approve` | HR dept | approve a submission → create `Employee` (+ optionally `User` + role). `409` if already onboarded. |
| GET | `/api/employees` | cookie + master-list access | employee master list (scoped: HR all, manager their chain). |
| GET | `/api/employees/export.csv` | HR dept | CSV export. |
| GET | `/api/employee/:empNo` | cookie + read access | one employee (self / manager / HR). |
| PUT | `/api/employee/:empNo` | HR dept | update. |
| DELETE | `/api/employee/:empNo` | HR dept | soft delete. |
| POST | `/api/employee/:empNo/reveal-pii` | owner + rate limit | reveal one masked PII field (audited). |
| POST | `/api/employee/:empNo/salary-structure` | HR dept | issue / revise CTC → new versioned `hr_salary_structures` row. |
| GET | `/api/employee/:empNo/salary-structure` | owner | current + history. |

## Statutory forms — `formSubmissionRoutes` (`/api`)

`/api/forms/{onboarding|esi|epf|nomination}` — `submit` (public),
`GET /:candidateId`, `GET` (list, HR), `PATCH /:id/status` (HR).
`GET /api/forms/candidate/:candidateId/all` bundles all four.

## Offer letters — `offerLetterRoutes` (`/api`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/offer-letters` | cookie | list. |
| POST | `/api/offer-letters` | cookie (HR) | generate (CTC from structure or entered) → PDF. |
| PATCH | `/api/offer-letters/:id` | cookie (HR) | update / mark sent. |

## Recruitment tracker — `recruitmentRoutes` (`/api/recruitment`)

HR dept + RLS (`rls.is_hr()`) on every route.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/recruitment/roles` | roles + per-role candidate / stage counts. |
| POST | `/api/recruitment/roles` | open a role (title, engagement, reporting manager, work mode + location, contract / intern fields; optional JD request). |
| GET | `/api/recruitment/roles/:id` | one role + its candidates + rounds + submissions. |
| PATCH | `/api/recruitment/roles/:id` | edit role fields / status. |
| POST | `/api/recruitment/roles/:id/request-jd` | (re)request the JD from a person. |
| GET | `/api/recruitment/candidates?stage=&search=&roleId=` | candidate list. |
| POST | `/api/recruitment/candidates` | add a candidate (creates 3 `InterviewRound` rows). |
| GET/PATCH | `/api/recruitment/candidates/:id` | one candidate / edit. |
| POST | `/api/recruitment/candidates/application-form` | email the interview application form (token). |
| POST | `/api/recruitment/candidates/:id/rounds` | append an interview round. |
| DELETE | `/api/recruitment/candidates/:id/rounds/:n` | remove the last round (no outcome, ≥ 1 remains). |
| POST | `/api/recruitment/candidates/:id/rounds/:n/schedule` | set interviewer / date-time / mode. |
| POST | `/api/recruitment/candidates/:id/rounds/:n/outcome` | `Selected` / `Hold` / `Rejected` → stage transitions. |
| POST | `/api/recruitment/candidates/:id/rounds/:n/feedback-form` | email the interviewer feedback form (token). |
| POST | `/api/recruitment/candidates/:id/start-onboarding` | create the `OnboardingSubmission` + email the onboarding pack; returns `emailed`. |
| GET | `/api/recruitment/stats` | pipeline counters. |
| GET | `/api/recruitment/submissions`, `/submissions/:id` | the interview-form log. |
| PATCH | `/api/recruitment/submissions/:id/hr-review` | HR-only block on a feedback submission. |

## Recruitment requests (requester side) — `recruitmentRequestsRoutes` (`/api/recruitment-requests`)

Any signed-in employee; not HR-guarded and not RLS-bound — every query is
scoped in the controller to the caller's EMPNO.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/recruitment-requests/` | JD requests + applications assigned to me. |
| POST | `/api/recruitment-requests/roles/:id/jd` | upload the JD file → role auto-opens. |
| GET | `/api/recruitment-requests/candidates/:id` | an application awaiting my review. |
| POST | `/api/recruitment-requests/candidates/:id/decision` | Approve / Reject the application. |

## Hiring pipeline & agreements — `hiringPipelineRoutes` (`/api`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/hiring/pipeline` | HR dept | offer / agreement / onboarding pipeline view. |
| POST | `/api/hiring/candidates/:id/send-offer` | HR dept | send the offer letter (salary structure computed). |
| POST | `/api/hiring/onboarding/:id/start` | HR dept | start onboarding for an accepted candidate. |
| POST | `/api/hiring/agreements` | HR dept | draft the employment agreement. |
| GET | `/api/hiring/agreements` | cookie | list (HR + the signing CEO). |
| POST | `/api/hiring/agreements/:id/ceo-sign` | cookie (`User.is_ceo`) | CEO signs. |
| POST | `/api/hiring/ceo` | cookie | set the CEO flag on a user. |
| GET | `/api/ceo/overview` | cookie | CEO dashboard rollup. |

## Public candidate / interviewer token pages — `publicHiringRoutes`, `publicRecruitmentFormRoutes` (`/api`)

`token` auth (an unguessable path token; no login). Run on the bypass client.

| Method | Path | Purpose |
|---|---|---|
| GET/POST | `/api/public/offer/:token`, `/api/public/offer/:token/accept` | view / accept the offer (typed-name e-signature). |
| GET/POST | `/api/public/agreement/:token`, `/api/public/agreement/:token/sign` | view / sign the employment agreement. |
| GET/POST | `/api/public/recruitment-form/:token` | fill the emailed interview application or feedback form. |

## Payroll — `payslipRoutes` (`/api`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/payslips/generate` | HR dept | one employee, one month. |
| POST | `/api/payslips/generate-bulk` | HR dept | all active employees for a month. |
| GET | `/api/payslips?month=&year=` | HR dept | all payslips for a month. |
| DELETE | `/api/payslip/:empNo/:month/:year` | HR dept | remove (re-run overwrites). |
| GET | `/api/payslips/:empNo` | owner | that employee's payslips. |
| GET | `/api/payslip/:empNo/:month/:year` | owner | one payslip. |

## Leave & comp-off — `leaveRoutes` (`/api`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/leave/my-balance` | cookie | balances per `LeaveType`. |
| GET | `/api/leave/my-applications` | cookie | own applications. |
| POST | `/api/leave/apply` | cookie | apply; blocked on insufficient balance / overlap; creates an `hr_approval_requests`. |
| GET | `/api/leave/pending-approvals` | cookie | items awaiting my decision (as manager / HR). |
| PATCH | `/api/leave/:id/decide` | cookie | approve / reject / revert (reason required for reject & revert). |
| GET | `/api/approvals/pending` | cookie | the generic approval queue for me. |
| POST | `/api/comp-off/request-work` | cookie | request a comp-off work credit. |
| PATCH | `/api/comp-off/:id/decide-work` | cookie (manager) | approve / reject the work request. |
| GET | `/api/comp-off/my-credits` | cookie | credits with individual expiries. |
| GET | `/api/employee/:empNo/leave-balance` | owner / manager | another employee's balance. |
| POST | `/api/employee/:empNo/leave/regularize` | HR dept | HR adjustment. |
| GET | `/api/leave/org-overview` | HR dept | company-wide leave dashboard. |

## Attendance — `attendanceRoutes` (`/api`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/attendance/punch-in` | cookie | opens the day row. |
| POST | `/api/attendance/punch-out` | cookie | computes hours, red day, penalty. |
| GET | `/api/attendance/my-records` | cookie | own register. |
| GET | `/api/attendance/my-summary` | cookie | own month summary. |
| GET | `/api/employee/:empNo/attendance[-summary]` | owner / manager | another employee's. |
| GET | `/api/attendance/org-overview` · `/org-dashboard` | HR dept | company-wide. |

## Documents & policies — `employeeDocumentRoutes`, `policyDocumentRoutes`, `policyConfigRoutes` (`/api`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/documents/upload` | cookie | upload own document. |
| GET | `/api/documents/my-documents` | cookie | list own. |
| DELETE | `/api/documents/:id` | cookie | delete own. |
| GET/POST | `/api/employee/:empNo/documents[/upload]` | HR dept | manage an employee's documents. |
| GET | `/api/documents/all` | HR dept | everything. |
| GET | `/api/policy-documents` | cookie | active policy documents. |
| GET | `/api/policy-documents/my-status` | cookie | which I still owe an acknowledgment for. |
| POST | `/api/policy-documents/:id/acknowledge` | cookie | create the tamper-evident acknowledgment (hash snapshot). |
| POST | `/api/policy-documents/upload` | HR dept | publish a new version. |
| GET | `/api/policy-documents/audit` | HR dept | acknowledgment audit. |
| GET | `/api/policy-config` | cookie | read business constants. |
| PUT | `/api/policy-config/:key` | cookie (HR/Admin) | change one; mirrored to `audit_logs`. |

## Grievances & exit — `grievanceRoutes`, `exitRoutes` (`/api`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/grievances` | cookie | raise; `slaDeadline` fixed now. |
| GET | `/api/grievances/my-grievances` | cookie | own. |
| GET | `/api/grievances` | HR dept | all. |
| PATCH | `/api/grievances/:id/status` | HR dept | progress; resolution note on resolve. |
| POST/GET | `/api/exit/clearance[s]` · `/api/exit/clearance/:empNo` | HR dept + RLS | clearance checklist; relieving blocked until all flags true. |
| POST/GET | `/api/exit/feedback[s]` · `/api/exit/feedback/:empNo` | HR dept + RLS | exit interview. |

## PMG & Design — `pmg.routes` (`/api/pmg`)

All `cookie + RLS`. Project-content writes need PMG / `can_edit`; scope
endpoints are PMG-only; design register endpoints are design-department-owned
(no `pmg_project_access` needed, `project_dept_in_scope` required).

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/pmg/projects` | visible projects. |
| GET | `/api/pmg/my-projects` | projects I am staffed on. |
| POST | `/api/pmg/projects` | create; body `{ projectId, projectName, leads…, scope }`; writes `pmg_project_department_scope` rows; `409` on duplicate id. |
| PATCH | `/api/pmg/projects/:projectId` | update project fields. |
| GET | `/api/pmg/projects/:projectId/scope` | current department scope. |
| PATCH | `/api/pmg/projects/:projectId/scope` | add / remove departments, adjust Mechanical bands. |
| GET/POST/PATCH/DELETE | `/api/pmg/scrum-tasks[/:id]` | Weekly Scrum board. |
| GET/POST/PATCH/DELETE | `/api/pmg/premortems[/:id]` | risk register. |
| GET/POST/PATCH/DELETE | `/api/pmg/www-items[/:id]` | What / by When / by Who. |
| GET | `/api/pmg/deliverables` · `/deliverables/{weekly,30-day,90-day}` | register + horizon views (read the `deadline` cache). |
| POST/PATCH/DELETE | `/api/pmg/deliverables[/:id]` | drawing rows. |
| PATCH | `/api/pmg/deliverables/:id/deadline` | set the HOD deadline (also via revisions). |
| POST | `/api/pmg/deliverables/seed` | seed helper (non-prod). |
| POST/PATCH/DELETE | `/api/pmg/deliverables/:id/revisions[/:revId]` | revision sub-columns; setting `plannedDate` auto-creates a scrum task and re-syncs the deadline cache. |
| GET/POST | `/api/pmg/weekly-updates` · `/delivery-remarks` | HOD weekly updates; delivery-head remarks. |
| GET/POST/PUT/DELETE | `/api/pmg/billing-collection[/:id]` · `/:id/months` | billing & collection tracker (Finance + `can_edit`). |
| GET/POST/PATCH | `/api/pmg/access[/:id/toggle]` | project-access grants (PMG grant; head toggles `is_active`). |
| GET | `/api/pmg/design/projects` · `/design/my-register` · `/design/pending` | design-department views (in-scope projects, the caller's register, overdue/unplanned items). |
| POST | `/api/pmg/projects/analyze-file` (`pmgUpload.routes`) | parse an uploaded project file to prefill the create form. |

## Tasks — `tasks.routes` (`/api/tasks`)

All `cookie + RLS`. Visibility = `rls.task_visible`; edit = `rls.task_editable`;
manage/delete = `rls.task_manageable`. `POST /` refused for HR.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/tasks/directory` | active-employee directory for the assignee picker (bypass client). |
| GET | `/api/tasks?projectId=&scope=mine&parentTaskId=` | task list; default `parentTaskId: null` (top-level). |
| GET | `/api/tasks/:id` | full detail: subtasks, comments, activity (100), time entries, parent. |
| POST | `/api/tasks` | create; `orderKey = last + 1000`; optional `assigneeIds`; logs `created`. |
| PATCH | `/api/tasks/:id` | edit title/description/status/priority/projectId/startDate/dueDate/timeEstimateMinutes/tags/orderKey; `COMPLETE` sets `completedAt`; logs field changes. |
| DELETE | `/api/tasks/:id` | cascade delete. |
| PUT | `/api/tasks/:id/assignees` | `{ employeeIds }` — replace set; logs `assignee`. |
| POST | `/api/tasks/:id/checklist` · PATCH/DELETE `/api/tasks/checklist/:itemId` | round-checkbox items. |
| POST | `/api/tasks/:id/time/start` | stops my other running timers, opens a `TaskTimeEntry`. |
| POST | `/api/tasks/:id/time/stop` | fills `endedAt` + `durationSeconds`. |
| POST | `/api/tasks/:id/time` | manual `{ minutes }`. |
| POST | `/api/tasks/:id/comments` | add a comment; logs `comment`. |

## Calendar — `calendar.routes` (`/api/calendar`)

All `cookie + RLS` (`rls.cal_event_visible` / `_manageable`).

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/calendar/events?from=&to=&projectId=` | events in range. |
| POST | `/api/calendar/events` | `{ title, date, startTime?, endTime?, allDay?, location?, projectId?, attendeeIds? }`. |
| PATCH | `/api/calendar/events/:id` | update fields / attendees. |
| DELETE | `/api/calendar/events/:id` | delete (cascades attendees). |

## Finance — `financeRoutes` (`/api/finance`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/finance/travel-claims` | cookie + RLS | list / filter. |
| POST | `/api/finance/travel-claims` | cookie + RLS | create one claim. |
| DELETE | `/api/finance/travel-claims/:id` | cookie + RLS | remove. |
| GET | `/api/finance/master-employees` | cookie | employee picker for claims. |
| POST | `/api/finance/invoice/upload` | cookie + RLS | multipart invoice → store + OCR → `{ invoiceNumber, date, particulars, amount, raw }`. |
| POST | `/api/finance/invoice/confirm` | cookie + RLS | user-verified data → `ProjectFinanceRecord` (`403` without financial-edit rights). |

## Export inquiries — `inquiryRoutes` (`/api`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/inquiry` | EXIM + RLS | create an inquiry (one of 7 form types). |
| GET | `/api/inquiry` | EXIM + RLS | list. |
| POST | `/api/inquiry/send` | EXIM + RLS | assign vendors + email tokenised links. |
| GET | `/api/inquiry/submissions/:inquiryId` | EXIM + RLS | all quotes for one inquiry (rate comparison). |
| PATCH | `/api/inquiry/submissions/:submissionId/approve` | EXIM + RLS | pick the winner → `ApprovedInquiryArchive` snapshot. |
| PATCH | `/api/inquiry/submissions/:submissionId/reject` | EXIM + RLS | reject with remarks. |
| GET | `/api/inquiry/submissions/rejected` | EXIM + RLS | rejected list. |
| GET | `/api/inquiry/archives/approved[/:archiveId/compare]` | EXIM + RLS | immutable archive + compare view. |
| DELETE | `/api/inquiry/:inquiryId` | EXIM + RLS | soft delete (reason, audit). |
| GET | `/api/inquiry/:token` | token | vendor opens their link. |
| POST | `/api/inquiry/:token/submit` | token | vendor submits their quote. |
| GET | `/api/my-submissions` | token | vendor's own submissions. |

## Export vendor onboarding — `exportVendorRoutes` (`/api`)

`POST /api/export/vendor/registration` (token) · `GET /api/export/vendor/submissions[...]`
· `PATCH .../:submissionId/{approve,reject,request-revision}` (EXIM) ·
`GET /api/export/vendor[/:vendorId]` (approved vendor master).

## Procurement — `procurementRoutes`, `vendorRoutes` (`/api`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/vendor/registration` | cookie | create a `VendorRegistrationRequest` + link. |
| PATCH | `/api/registration-data/:requestId/{draft,submit}` | token | vendor fills / submits. |
| GET | `/api/registration-data/:requestId` | token | vendor reads their form. |
| GET | `/api/procurement/onboarding-vendors` | cookie + RLS | pending requests. |
| POST | `/api/procurement/sweep-expired` | cookie + RLS | auto-submit past-deadline forms. |
| POST | `/api/procurement/vendors/:requestId/{approve,reject,reapprove,blacklist,request-correction}` | cookie + RLS | state transitions (reason required for reject / blacklist / correction). |
| POST | `/api/procurement/vendors/resend` | cookie + RLS | resend the link. |
| GET/PATCH | `/api/procurement/vendors/master[/:requestId]` | cookie + RLS | vendor master. |
| GET | `/api/procurement/vendors/blacklisted` | cookie + RLS | blacklist. |
| GET | `/api/procurement/vendors/:requestId/audit-logs` · `/procurement/audit-logs` | cookie + RLS | trail. |
| POST | `/api/gst/verify/{start,captcha}` | cookie + RLS | GST verification helper. |

## Assets — `assetRoutes` (`/api`)

`/api/assets/assignments[...]` (IT asset per employee) and
`/api/assets/vendor-assets[...]` (general / vendor assets). CRUD.

## AI / RAG — `chatRoutes`, `ragRoutes`, `rag.routes` (`/api`, `/api/rag`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/chat/sessions` | cookie | new session. |
| GET | `/api/chat/sessions/user/:user_id` | cookie | my sessions. |
| GET/PUT/DELETE | `/api/chat/sessions/:session_id[...]` | cookie | manage / close a session. |
| POST | `/api/chat/messages` | cookie | append a turn. |
| GET | `/api/chat/department/:department_id/history` | cookie | department chat history. |
| POST | `/api/rag/query` | cookie | ask a question; retrieval filtered to the asker's department. |
| POST | `/api/rag/upload` | cookie | upload a document to ingest. |
| GET | `/api/rag/{health,sources,stats}` | cookie | pipeline status. |
| POST | `/api/rag/ingest` · `/api/rag/ingest-folder` · GET `/api/rag/job/:jobId` | cookie | ingestion control + job status. |

## Cross-cutting — `notificationRoutes`, `audit.routes`, `flag.routes`, `mailRoutes`, `currencyRoutes`

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/notifications` · `/notifications/unread-count` | cookie | my notifications. |
| PATCH | `/api/notifications/:id/{read,action-taken}` | cookie | mark. |
| GET | `/api/audit-logs` · `/api/audit-logs/employee/:empId` | cookie | audit log (Admin + own; employee timeline). |
| POST/GET | `/api/flags` | cookie + RLS | raise / list data flags. |
| POST | `/api/mail/*` | mixed (some HR, some public) | send links / notifications. |
| GET/POST | `/api/currency/*` | cookie | FX rates, conversion, cache control. |

## Storage — `fileStorageRoutes`, `storageOnlyRoutes` (`/api`)

`/api/storage/*` and `/api/storage-only/*` — upload / list / delete. The
`storage-only` and raw `storage` routes are **intentionally unauthenticated**
(candidates upload before a login exists); they carry no ownership concept.
Authenticated, RBAC-scoped document handling goes through the module routes
above (`hr_employee_documents`, drawing revisions, invoice upload).

---

## Notes for integrators

- Send cookies with every request (`credentials: 'include'` / `withCredentials`).
- On a `401`, call `/api/refresh` once, then re-issue; if that also `401`s,
  the session is over.
- Never rely on a `200` meaning "the row was written" for `pmg_*` / `tasks`
  data without checking the response body — RLS can silently return zero
  affected rows on a write the policy forbids; the routes surface this, but
  confirm.
- Tokenised links expire (`submissionDeadline` / `expiresAt`); after that the
  endpoint is read-only.
