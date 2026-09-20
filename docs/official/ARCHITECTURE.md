# Global-ERP — Architecture & Data Model

| | |
|---|---|
| **Document** | Architecture & Data Model — Global-ERP |
| **Document ID** | GLOBALERP-ARCH |
| **Version** | 1.1 |
| **Version date** | 2026-09-10 |
| **Status** | Draft |
| **Owner** | Engineering |
| **Applies to** | Global-ERP — the organization's internal ERP |

### Change log
| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-09-03 | — | Initial. Documents confirmed decisions from the codebase. |
| 1.1 | 2026-09-10 | Engineering | Added ERD §5.2a Recruitment & hiring pipeline. |

---

## 1. System context (C4 level 1)

**Figure 1.1 — Context**

```mermaid
flowchart TD
  emp["the organization employee<br/>(junior / head / HR / admin / PMG / Finance / EXIM / Procurement / Design)"]
  vendorL["External logistics vendor<br/>(freight / packing / warehouse)"]
  vendorG["External goods/services vendor"]
  cand["Job candidate"]

  subgraph global-erp["Global-ERP"]
    fe["Web app (React SPA)"]
    be["API (Node / Express)"]
    db[("PostgreSQL + RLS<br/>(Supabase)")]
    qd[("Qdrant<br/>vector store")]
    st[("Supabase Storage<br/>(documents, drawings, invoices)")]
  end

  mail["SMTP / email provider"]
  llm["LLM + embeddings provider"]
  fx["Currency rates (yfinance / FX API)"]

  emp -->|HTTPS, cookie auth| fe
  cand -->|tokenised onboarding link| fe
  vendorL -->|tokenised inquiry / registration link| fe
  vendorG -->|tokenised registration link| fe
  fe --> be
  be --> db
  be --> qd
  be --> st
  be --> mail
  be --> llm
  be --> fx
```

---

## 2. Containers (C4 level 2)

**Figure 2.1 — Containers**

```mermaid
flowchart LR
  subgraph client["Client (browser)"]
    spa["React 19 SPA<br/>Vite build, Tailwind v4, shadcn/ui, Recharts<br/>hosted on Cloudflare Pages"]
  end

  subgraph server["Server (Render, Docker)"]
    api["Express API<br/>Prisma 6 ORM<br/>authMiddleware + attachRlsDb<br/>~33 route modules"]
    jobs["Scheduled jobs<br/>(leave accrual, notifications,<br/>deadline sync, birthday bonus)"]
    py["Python helpers<br/>(PyMuPDF ingestion, PCA, OCR)"]
  end

  subgraph data["Data services"]
    pg[("PostgreSQL 17<br/>Supabase, transaction pooler<br/>Row-Level Security on")]
    qdr[("Qdrant")]
    obj[("Supabase Storage buckets")]
  end

  spa -->|"/api/* JSON, httpOnly cookies"| api
  api --> pg
  api --> qdr
  api --> obj
  jobs --> pg
  py --> qdr
  py --> obj
  api --> py
```

### 2.1 Why these choices (abridged ADRs)

| Decision | Chosen | Alternatives rejected | Rationale |
|---|---|---|---|
| Access control | **PostgreSQL RLS** + app guards | app-layer checks only | one route missing a `where` cannot leak data; auditors can read the policy, not trace every code path |
| ORM | **Prisma 6** | raw SQL, TypeORM | typed client, migration tooling, `$extends` for the RLS wrapper; raw SQL kept only where Prisma cannot express it |
| DB host | **Supabase** (managed Postgres) | self-hosted RDS | managed backups, storage + auth primitives, connection pooler; the pooler's prepared-statement behaviour is a known constraint (see §6) |
| Vector store | **Qdrant** | pgvector | keeps embedding workloads off the transactional DB; simple filtering API |
| Frontend host | **Cloudflare Pages** | Vercel, Netlify | static SPA, generous free tier, fast global edge, preview deploys per branch |
| API host | **Render** (Docker) | Fly, Railway | simple Docker deploy, managed TLS, `prisma migrate deploy` in the start command |
| UI kit | **shadcn/ui + Tailwind v4** | MUI, Chakra | copy-in components we own and restyle; a semantic **design-token** layer sits on top (see §7) |
| Charts | **Recharts** | Chart.js, visx | React-native, theme-able via CSS vars so text stays legible in light and dark |
| Drawer pattern | **ResizableDrawer** primitive | modal `<Dialog>` everywhere | the product owner asked for right-side slide-overs that widen by dragging; width persists per surface |

---

## 3. Request lifecycle (C4 level 3, the critical path)

**Figure 3.1 — An authenticated, RLS-scoped read**

```mermaid
sequenceDiagram
  participant SPA
  participant MW as authMiddleware
  participant RLS as attachRlsDb
  participant P as Prisma ($extends)
  participant DB as Postgres

  SPA->>MW: GET /api/tasks?projectId=1007  (cookie)
  MW->>MW: verify access JWT -> req.user {empno, role, department_id, email}
  MW->>RLS: next()
  RLS->>P: req.db = rlsClient for this request
  P->>DB: BEGIN
  P->>DB: SELECT set_config('request.jwt.claims', '{...}', true)   [$executeRawUnsafe]
  P->>DB: SELECT ... FROM tasks WHERE project_id = '1007'
  DB->>DB: apply tasks_select policy: rls.task_visible(id) ...
  DB-->>P: rows the caller may see
  P->>DB: COMMIT
  P-->>SPA: 200 { tasks: [...] }
```

**Numbered description**

1. The SPA calls `/api/tasks`; the httpOnly access cookie rides along.
2. `authMiddleware` verifies the JWT signature and expiry and attaches
   `req.user`. A bad or missing token → `401` before any DB work.
3. `attachRlsDb` builds `req.db`, a Prisma client extended so that every
   query runs inside a transaction that first calls `set_config` with the
   four claims.
4. The route handler queries `req.db.task.findMany({ where: ... })`. It adds
   its own filters for correctness and UX, but not for security.
5. Postgres evaluates the table's RLS policy for every candidate row,
   calling `rls.task_visible()` / `rls.project_visible()` etc., and returns
   only permitted rows.
6. The transaction commits; the handler shapes and returns JSON.

**Exception paths**

- **E1 — token expired:** `authMiddleware` returns `401`; the SPA calls
  `/api/refresh` once and retries.
- **E2 — claims GUC unset (unauthenticated public route):** `rls.claim()`
  returns `NULL`; policies deny everything except the explicitly public
  tables (tokenised vendor/candidate routes, which use a separate
  unscoped client and their own token check).
- **E3 — pooler drops the prepared statement:** avoided by using simple
  protocol for `set_config` and forcing `?pgbouncer=true`.
- **E4 — RLS recursion (`42P17`):** prevented at build time by the
  `SECURITY DEFINER` helper pattern and the `generate.ts --check` gate.

---

## 4. Backend module map

`rag_backend/src/app.ts` mounts ~33 route modules. Grouped:

| Group | Route modules | Base paths |
|---|---|---|
| Identity | `authRoutes`, `personalizationRoutes` | `/api/login`, `/api/refresh`, `/api/logout`, `/api/me`, `/api/personalization` |
| HRMS | `employeeRoutes`, `employeeQueryRoutes`, `payslipRoutes`, `offerLetterRoutes`, `leaveRoutes`, `attendanceRoutes`, `employeeDocumentRoutes`, `grievanceRoutes`, `policyDocumentRoutes`, `policyConfigRoutes`, `exitRoutes`, `formSubmissionRoutes` | `/api/employees`, `/api/leave`, `/api/attendance`, `/api/grievances`, `/api/policy-*`, `/api/exit`, … |
| PMG & Design | `pmg.routes`, `pmgUpload.routes` | `/api/pmg/*` (projects, scope, deliverables, revisions, scrum, www, premortem, billing, design/*) |
| Tasks | `tasks.routes`, `calendar.routes` | `/api/tasks/*`, `/api/calendar/*` |
| Finance | `financeRoutes` | `/api/finance/*` (travel claims, analytics, billing, collections, invoice OCR) |
| Export | `exportVendorRoutes`, `inquiryRoutes` | `/api/export/*`, `/api/inquiries/*` |
| Procurement | `procurementRoutes`, `vendorRoutes`, `assetRoutes` | `/api/procurement/*`, `/api/vendors/*`, `/api/assets/*` |
| AI / RAG | `chatRoutes`, `ragRoutes`, `rag.routes` | `/api/chat/*`, `/api/rag/*` |
| Storage | `fileStorageRoutes`, `storageOnlyRoutes` | `/api/storage/*` |
| Cross-cutting | `notificationRoutes`, `audit.routes`, `flag.routes`, `mailRoutes`, `currencyRoutes` | `/api/notifications`, `/api/audit-logs`, `/api/flags`, `/api/currency` |

Every authenticated module uses `authMiddleware + requireAuth + attachRlsDb`
and queries `req.db`. The assignee directory and a few other legitimately
unscoped reads use a dedicated bypass `PrismaClient`.

---

## 5. Data model (ERD)

The database has ~83 tables. Shown here in domain clusters; see
`rag_backend/prisma/schema.prisma` for every column.

### 5.1 Identity & organisation

**Figure 5.1**

```mermaid
erDiagram
  Department ||--o{ User : "has"
  Department ||--o{ DesignSubDepartment : "has"
  User ||--o| Personalization : "has"
  User ||--o{ RefreshToken : "issues"
  User ||--o{ ChatSession : "owns"
  Employee ||--o| User : "employee_id = EMPNO"
  Employee ||--o{ Employee : "reportingManagerId (self)"

  User {
    int id PK
    string email UK
    string password_hash
    Role role
    string department_id FK
    string employee_id UK
  }
  Employee {
    string EMPNO PK
    string name
    string department
    string reportingManagerId FK
    string designSubDiscipline
    EmployeeStatus status
  }
```

### 5.2 HRMS

**Figure 5.2**

```mermaid
erDiagram
  Employee ||--o{ SalaryStructure : "versioned"
  Employee ||--o{ Payslip : "monthly"
  Employee ||--o{ LeaveBalance : "per type"
  Employee ||--o{ LeaveApplication : "applies"
  Employee ||--o{ CompOffCredit : "earns"
  Employee ||--o{ AttendanceRecord : "daily"
  Employee ||--o{ Grievance : "raises"
  Employee ||--o{ EmployeeDocument : "uploads"
  Employee ||--o{ ApprovalRequest : "applicant"
  Employee ||--o{ PolicyAcknowledgment : "accepts"
  ApprovalRequest ||--o{ ApprovalStep : "stages"
  LeaveApplication ||--o| ApprovalRequest : "approval_request_id"
  PolicyDocument ||--o{ PolicyAcknowledgment : "acknowledged by"
  OnboardingSubmission ||..|| Employee : "approved -> creates"

  ApprovalRequest {
    string id PK
    ApprovalEntityType entityType
    string entityId
    ApprovalStatus status
    int currentStageIndex
  }
  AttendanceRecord {
    string id PK
    date date
    datetime punchIn
    datetime punchOut
    boolean isRedDay
    AttendancePenalty penalty
  }
```

### 5.2a Recruitment & hiring pipeline

**Figure 5.2a** — feeds `OnboardingSubmission` (§5.2). No foreign keys between
these tables and `Employee` / `OnboardingSubmission`; they are linked by id
string, the same pattern as the other candidate-facing tables. `RecruitmentRole`
carries the engagement fields (`employment_type`, `reporting_manager_empno`,
`work_mode`, `office_location`, `site_project_id` / `site_name`, and the
contract / intern extras).

```mermaid
erDiagram
  RecruitmentRole ||--o{ RecruitmentCandidate : "candidates"
  RecruitmentCandidate ||--o{ InterviewRound : "1..N rounds"
  RecruitmentCandidate ||--o{ RecruitmentFormSubmission : "application + feedback"
  InterviewRound ||--o| RecruitmentFormSubmission : "feedback"
  RecruitmentCandidate ||--o| OfferLetter : "recruitment_candidate_id"
  OfferLetter ||..|| OnboardingSubmission : "acceptance -> creates"
  OnboardingSubmission ||--o| Agreement : "onboarding_id"

  RecruitmentRole {
    string id PK
    string title
    string status "JD Pending|Open|On Hold|Filled|Closed"
    string employment_type "FullTime|Contract|Intern"
    string work_mode "InOffice|OnSite|Remote|Hybrid"
    string jd_requested_from
    string jd_file_url
  }
  RecruitmentCandidate {
    string id PK
    string email
    string stage "Applied|Screening|Interviewing|Offer|Onboarding|Hired|Rejected|Withdrawn"
    string applicationDecision
    string onboardingCandidateId
    string cvUrl
  }
  InterviewRound {
    string id PK
    int roundNumber
    string kind "HR|Technical|Final|..."
    string status "Locked|Pending|Scheduled|Completed|Cleared|Rejected|Cancelled"
    string outcome "Selected|Hold|Rejected"
  }
  RecruitmentFormSubmission {
    string id PK
    string formType "interview_application|interview_feedback"
    string token UK
    string status "Sent|Opened|Submitted|Expired"
    json hrReview
  }
  OfferLetter {
    int id PK
    string annual_ctc
    string acceptance_token UK
    datetime accepted_at
    string acceptance_name
    string onboarding_id
  }
  Agreement {
    string id PK
    string status "HrApproved|CeoSigned|CandidateSigned|Completed|Cancelled"
    string candidateToken UK
    datetime ceoSignedAt
    datetime candidateSignedAt
  }
```

### 5.3 PMG project cluster

**Figure 5.3**

```mermaid
erDiagram
  PmgProject ||--o{ PmgProjectAccess : "grants"
  PmgProject ||--o{ PmgProjectDepartmentScope : "scoped to"
  PmgProject ||--o{ PmgProjectAssignment : "staffs"
  PmgProject ||--o{ PmgScrumTask : "board"
  PmgProject ||--o{ PmgWwwItem : "actions"
  PmgProject ||--o{ PmgPremortem : "risks"
  PmgProject ||--o{ PmgDeliverable : "drawings"
  PmgProject ||--o{ PmgBillingCollectionEntry : "finance"
  PmgProject ||--o{ PmgHodWeeklyUpdate : "weekly"
  PmgProject ||--o{ PmgDeliveryHeadRemark : "weekly"
  PmgProject ||--o{ ProjectFinanceRecord : "invoices"
  PmgProject ||--o{ Task : "optional link"
  PmgProject ||--o{ CalendarEvent : "optional link"
  PmgDeliverable ||--o{ PmgDrawingRevision : "revisions"
  PmgBillingCollectionEntry ||--o{ PmgBillingCollectionMonth : "monthly cells"
  Employee ||--o{ PmgProjectAssignment : "assigned"

  PmgProject {
    string id PK
    string projectId UK "human 4-digit"
    string projectName
  }
  PmgProjectAccess {
    string projectId FK
    string employeeId
    string visibilityLevel "Basic|Financials|Full"
    boolean canEdit
    boolean isActive
  }
  PmgProjectDepartmentScope {
    string projectId FK
    string department
    string_array subDisciplines
  }
```

### 5.4 Design department records

**Figure 5.4**

```mermaid
erDiagram
  PmgProject ||--o{ PmgDesignInspection : "QA-QC"
  PmgProject ||--o{ PmgDesignMaterial : "procurement pipeline"
  PmgProject ||--o{ PmgDesignBimModel : "Architecture BIM"
  PmgProject ||--o{ PmgDesignSpec : "Architecture specs"
  Department ||--o{ DesignSubDepartment : "5 registers"
  PmgDeliverable ||--o| PmgDesignInspection : "optional drawing_id"
```

### 5.5 Task management

**Figure 5.5**

```mermaid
erDiagram
  Task ||--o{ Task : "parentTaskId (subtasks)"
  Task ||--o{ TaskAssignee : "assigned"
  Task ||--o{ TaskChecklistItem : "checklist"
  Task ||--o{ TaskComment : "comments"
  Task ||--o{ TaskActivity : "activity feed"
  Task ||--o{ TaskTimeEntry : "time tracking"
  Task }o--o| PmgProject : "optional projectId"
  CalendarEvent ||--o{ CalendarEventAttendee : "attendees"
  CalendarEvent }o--o| PmgProject : "optional projectId"

  Task {
    string id PK
    string title
    TaskStatus status
    TaskPriority priority
    string projectId FK
    string parentTaskId FK
    string startDate
    string dueDate
    int timeEstimateMinutes
    string_array tags
    float orderKey
    string createdBy
  }
  TaskTimeEntry {
    string id PK
    string employeeId
    datetime startedAt
    datetime endedAt
    int durationSeconds
  }
```

### 5.6 Export & procurement

**Figure 5.6**

```mermaid
erDiagram
  ExportInquiry ||--o{ InquiryVendorAssignment : "sent to"
  ExportInquiry ||--o{ InquirySubmission : "quotes"
  InquiryVendorAssignment ||--o| InquirySubmission : "one response"
  ExportInquiry ||--o{ ApprovedInquiryArchive : "winner snapshot"
  ExportInquiry ||--o{ InquiryAuditLog : "trail"
  ExportVendorSubmission ||--o{ ExportVendorSubmissionRevision : "revisions"
  VendorRegistrationRequest ||--o| VendorRegistrationData : "form data"
  VendorRegistrationRequest ||--o{ VendorDocument : "uploads"
  VendorRegistrationRequest ||--o{ VendorEscalationContact : "contacts"
  VendorRegistrationRequest ||--o{ VendorAuditLog : "trail"
  VendorRegistrationRequest ||--o| Vendor : "approved -> creates"
  VendorDocumentType ||--o{ VendorDocument : "typed"
```

### 5.7 AI / RAG

**Figure 5.7**

```mermaid
erDiagram
  Document ||--o{ DocumentChunk : "chunked"
  Document ||--o{ IngestionJob : "processed by"
  ChatSession ||--o{ Message : "turns"
  Department ||--o{ ChatSession : "scope"
```

### 5.8 Entity lifecycles

**Figure 5.8 — Vendor registration request**

```mermaid
stateDiagram-v2
  [*] --> DRAFT: link generated
  DRAFT --> SUBMITTED: vendor submits
  DRAFT --> SUBMITTED: deadline passed (auto)
  SUBMITTED --> IN_REVIEW: procurement opens
  IN_REVIEW --> APPROVED: accept -> creates Vendor
  IN_REVIEW --> CORRECTION_REQUIRED: request changes
  CORRECTION_REQUIRED --> SUBMITTED: vendor resubmits
  IN_REVIEW --> REJECTED: reject (reason)
  IN_REVIEW --> BLACKLISTED: blacklist (reason)
  APPROVED --> EXPIRED: validity lapses
  APPROVED --> [*]
  REJECTED --> [*]
  BLACKLISTED --> [*]
```

**Figure 5.9 — Task status**

```mermaid
stateDiagram-v2
  [*] --> TO_DO
  TO_DO --> PLANNING
  PLANNING --> IN_PROGRESS
  IN_PROGRESS --> AT_RISK
  IN_PROGRESS --> UPDATE_REQUIRED
  AT_RISK --> IN_PROGRESS
  UPDATE_REQUIRED --> IN_PROGRESS
  IN_PROGRESS --> ON_HOLD
  ON_HOLD --> IN_PROGRESS
  IN_PROGRESS --> COMPLETE: sets completedAt
  COMPLETE --> IN_PROGRESS: reopen (clears completedAt)
  COMPLETE --> [*]
```

---

## 6. Known infrastructure constraints

| Constraint | Effect | Handling |
|---|---|---|
| Supabase **transaction pooler** drops named prepared statements between pooled checkouts | parameterised `$executeRaw` → `26000 prepared statement "sNN" does not exist` | RLS claim injection and any per-request session SQL uses `$executeRawUnsafe`; connection string forces `?pgbouncer=true` |
| Render **zero-downtime deploy** keeps the old instance serving while the new one boots | `prisma migrate deploy` in the start command can hang on lock contention → "Port scan timeout" | start command is `sh -c "timeout 210 npx prisma migrate deploy \|\| echo '...'; exec node dist/server.js"` — a failed / slow migrate never blocks server start; migrations are applied by hand for anything non-trivial (see `RUNBOOK.md`) |
| `ALTER TYPE ... ADD VALUE` cannot run in the same transaction that later uses the value | enum extensions fail if bundled | split into two migrations: add values, then `SET DEFAULT` |
| `.env` points at **production** Supabase | local dev against `.env` mutates prod | local DB work uses a scratch container (`hrms-scratch-pg` / test container on `:55432`), `prisma db push` |
| App role must **not** have `BYPASSRLS` | a bypass would defeat every policy | only the migration role bypasses; runtime uses `erp_app` |
| Git LFS holds `rag_backend/models/pca_model.json` (~34 MB) | a plain clone gets a 133-byte pointer | `git lfs pull` / `git lfs checkout` after clone; `.gitattributes` tracks `rag_backend/models/*.json` |

---

## 7. Frontend architecture

- **Stack:** React 19, React Router, Vite, Tailwind CSS v4, shadcn/ui
  primitives, Recharts, lucide icons.
- **Design-token layer:** semantic utilities only in `src/app` —
  `rounded-field` / `rounded-card` / `rounded-pill`;
  `text-overline` / `text-caption` / `text-label` / `text-body` /
  `text-section` / `text-page-title` / `text-metric` / `text-display`;
  `bg-good-soft text-good` / `bg-warn-soft text-warn` /
  `bg-crit-soft text-crit`; `var(--chart-1..6)`;
  `shadow-flat` / `shadow-raised` / `shadow-overlay`.
  An eslint `no-restricted-syntax` rule bans hex in `className`,
  `text-[Npx]`, `rounded-[…]`, and the slate/gray/zinc/neutral/stone ramps.
- **Badge variants:** `default` / `secondary` / `destructive` / `outline` /
  `success` / `warning` / `critical`.
- **Navigation:** `src/app/config/navigationConfig.ts` — grouped sidebar
  (`OVERVIEW_ITEMS`, `FINANCE_ITEMS`, PMG items, HRMS items), each item has a
  `visible(user)` predicate.
- **Auth helper:** `src/app/utils/auth.ts` — `UserRole` type,
  `ONBOARDING_ROLES`, `ROLE_LABEL`, `isHead(user)`.
- **Drawer primitive:** `src/app/components/ui/resizable-drawer.tsx` — right
  slide-over, backdrop, width persisted in `localStorage[storageKey]`
  (default 640, min 420, max `min(1400, innerWidth - 80)`), left-edge drag
  handle, Escape to close, body scroll lock.
- **Charts theming:** chart series use `var(--chart-N)`; axis / legend / label
  text uses token text colours so every label is legible in light and dark.
- **Verification gates:** `npx tsc -b` (exit 0), `npx vite build`
  ("✓ built"), `npx eslint <file>` (finding count must not increase).

**Figure 7.1 — Frontend information architecture**

```mermaid
flowchart TD
  login["/login"] --> shell["App shell (sidebar + top bar + NotificationBell)"]
  shell --> dash["/dashboard — Good morning + my tasks + charts"]
  shell --> tasks["/tasks — List / Board / Calendar / Gantt (master + per-project)"]
  shell --> pmg["/pmg — War Room"]
  pmg --> pmgSub["Master Deliverables · Vendor Master Data · project search"]
  shell --> design["/design/* — 5 drawing registers"]
  shell --> fin["/finance — Finance Dashboard · Travel Claims · Billing · Collections"]
  shell --> exp["/export — inquiries · vendor onboarding"]
  shell --> proc["/procurement — vendor registration · assets"]
  shell --> hrms["/hrms/* — onboarding · payslips · leave · attendance · grievance · policies · exit"]
  shell --> admin["/admin — users · roles · policy config · audit logs"]
  shell --> chat["/chat — AI assistant (RAG)"]
```

---

## 8. Deployment topology

```mermaid
flowchart LR
  dev["Developer"] -->|git push| gh[("GitHub repo")]
  gh -->|Pages build| cf["Cloudflare Pages<br/>(SPA, per-branch previews)"]
  gh -->|Docker build + deploy| rn["Render service<br/>(API container)"]
  rn -->|"pooled 6543 + direct 5432"| sb[("Supabase Postgres")]
  rn --> qd[("Qdrant")]
  rn --> sbs[("Supabase Storage")]
  cf -->|"/api/* (CORS, credentials)"| rn
```

See `RUNBOOK.md` for the build commands, environment variables, the migration
procedure and incident playbooks.
