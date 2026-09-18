# Software Requirements Specification — Global-ERP

| | |
|---|---|
| **Document** | Software Requirements Specification — Global-ERP |
| **Document ID** | GLOBALERP-SRS |
| **Version** | 1.1 |
| **Version date** | 2026-09-10 |
| **Status** | Draft |
| **Owner** | Engineering |
| **Applies to** | Global-ERP — the organization's internal ERP |
| **Companion documents** | `PRD.md`, `FRS.md`, `ARCHITECTURE.md`, `SECURITY-RLS.md`, `API-REFERENCE.md`, `RUNBOOK.md`, `TEST-PLAN.md`, `GLOSSARY.md` |

### Change log
| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-09-03 | — | Initial draft, structured on the organization's reference SRS format (see `00-AUTHORING-GUIDE.md`). |
| 1.1 | 2026-09-10 | Engineering | Added §9.1.A0 Recruitment & hiring pipeline (roles, JD requests, candidates, variable interview rounds, offer letter + salary structure, e-signature acceptance, agreement, onboarding hand-off). Updated §9.1.A and the §9.2.J summary row. |

### Table of contents
1. Introduction to the domain
2. Purpose
3. Scope
4. Objective
5. Overview
6. General representation of the system
7. Role hierarchy & escalation matrix
8. Integrations
9. Modules (the core)
10. Use-case diagrams
11. Reporting & MIS
12. Interfaces
13. Technology
14. Non-functional requirements
15. Assumptions, constraints, open questions

---

## 1. Introduction to the domain

The organization is an engineering consultancy. Its work is organised around **projects**
— a client commissions a building or plant, and the organization produces the
engineering design for it across five disciplines:

- **Architecture** — layouts, elevations, BIM models, finishes.
- **Structural** — foundations, framing, reinforcement.
- **Mechanical** — HVAC and, as sub-discipline bands, ELV, Fire-Fighting,
  Instrumentation and Utility.
- **Electrical** — power, lighting, distribution.
- **PHE & FF (Plumbing)** — plumbing, drainage, fire-fighting wet systems.

Each discipline maintains a **drawing register**: a numbered list of every
drawing it must produce, each drawing going through **revisions**
(Tender → Schematic → Good-For-Construction) against planned dates. The
**Project Management Group (PMG)** sits above the disciplines: it opens
projects, decides which disciplines a project needs, staffs people onto it,
tracks planned-versus-issued delivery in a weekly "War Room", records risks,
and drives billing and collection.

Around this core sit the supporting functions every company has:

- **HR** runs onboarding, payroll, leave, attendance, grievances, company
  policy acknowledgement and the exit process.
- **Finance** records travel claims, project billing and collections, and
  now extracts invoice data by OCR.
- **Export (EXIM)** raises logistics RFQs ("inquiries"), sends them to
  vetted freight / packing / warehouse vendors through secure links, and
  compares the quotes.
- **Procurement** onboards goods-and-services vendors through a similar
  link-based flow and keeps the vendor master and asset register.
- **Admin / Management** oversee users, roles, policy constants and the
  audit trail.

Historically each of these functions lived in its own spreadsheet, mailbox
or point tool. Data was copied by hand between them, access was "whoever has
the file", and there was no single record of who changed what.

### 1.1 The problem Global-ERP solves

1. **One system, one record.** Every function above runs inside Global-ERP,
   against one PostgreSQL database, with one login per person.
2. **Project-centric access.** A person sees a project's data only if they
   are staffed on it (or are a department head, or are PMG / Finance /
   Admin / Delivery). Nothing leaks by default.
3. **Enforced at the database.** Access is a Row-Level-Security policy on
   every table, not a hope that every screen remembered to check.
4. **Auditable.** Approvals, edits, acknowledgements and status changes are
   recorded and attributable.
5. **Live roll-ups.** PMG's delivery board, the employee dashboard and the
   finance dashboard are computed from the same underlying rows the
   disciplines edit, so they are never stale.

---

## 2. Purpose

### 2.1 Purpose of this document

This SRS is the single functional description of Global-ERP. Read with
its companion documents it is the **complete blueprint**: a new engineer, an
auditor, or the product owner can understand what every part of the system
does, step by step, including every branch and failure path, without reading
the source.

### 2.2 Purpose of the system

To replace the organization's spreadsheet-and-email operating model with one
role-secured ERP that:

- makes the current state of every project visible to exactly the people who
  should see it;
- automates the repetitive workflows (onboarding, payroll, leave accrual,
  deadline-driven scrum tasks, invoice capture, rate comparison);
- keeps an audit trail;
- and presents each person a dashboard of what they personally must do today.

---

## 3. Scope

### 3.1 In scope

| Area | Included |
|---|---|
| Identity & access | login, JWT sessions, role model, project assignment, project access grants, department scope |
| HRMS | onboarding, employee master, salary structure & CTC, payroll / payslips, leave (balances, applications, comp-off, approvals), attendance (punch, red days, penalties), document centre, grievances, company policies & acknowledgement, offer letters, exit process |
| PMG | project lifecycle, department scope, delivery board, delivery plan (90 / 30 / weekly), weekly scrum & Kanban, WWW action tracker, backlog & premortem, billing & collection tracker, HOD weekly updates, delivery-head remarks |
| Design | five drawing registers, revision families, deadline sync into PMG, QA-QC inspections, materials pipeline, Architecture BIM models & specs |
| Export | inquiry forms (Ocean / Air / Rail / Road / Customs / Transport / Packing-Labelling-Warehouse), vendor onboarding, vendor master, submission review & rate comparison, approved-inquiry archive |
| Procurement | vendor registration & escalation contacts, vendor master & blacklist, asset management |
| Finance | travel expense analytics, travel claims data entry, project billing, project collections, invoice OCR |
| Tasks | task model, List / Board / Calendar / Gantt views, subtasks, checklists, comments, activity feed, time tracking & estimates, calendar events |
| AI | document ingestion (RAG pipeline), department-scoped retrieval-augmented chat |
| Cross-cutting | notifications, audit logging, data flags, global search |

### 3.2 Out of scope (this version)

- An external client-facing portal.
- Native mobile applications (the web app is responsive; no iOS / Android
  build).
- Integration with an external accounting package (Tally / SAP / QuickBooks).
- Statutory e-filing (the ESI / EPF / Nomination PDFs are produced as
  facsimiles for manual filing, not transmitted).
- Government identity integrations (Aadhaar / DigiLocker / e-Sign) — present
  in the reference SRS, not required by the organization's internal use.

---

## 4. Objective

The concrete automations Global-ERP delivers:

1. Convert an approved candidate form into an `Employee` record, and
   optionally a login with a chosen role, without re-keying.
2. Generate a versioned CTC breakup and monthly payslips from policy
   constants that HR can change without a code release.
3. Accrue leave monthly, cap and lapse it per policy, and answer "why is my
   balance X" from an accrual log.
4. Route leave / comp-off / reimbursement approvals through a
   Manager → HR → Management-override chain with SLA timers.
5. Record daily attendance, mark red days (late or short hours) and assign
   half-day / full-day penalties on an escalating monthly scale.
6. Let PMG open a project, choose its disciplines (with Mechanical bands),
   staff people, and grant financial / full access.
7. Keep each discipline's drawing register as an editable spreadsheet and
   roll the earliest unissued deadline up into PMG's 30 / 90 / weekly views
   automatically.
8. Auto-create scrum tasks from drawing deadlines.
9. Track project billing and collection month by month, planned versus
   actual.
10. Capture an invoice by upload, read Invoice No / Date / Party / Amount by
    OCR, let the user correct it, and save it against the project.
11. Send an export inquiry to several vendors by secure link and show their
    quotes side by side for a decision.
12. Onboard a vendor by secure link with a review / correction loop.
13. Give every employee a "today" dashboard and a ClickUp-style task board
    with time tracking.
14. Answer natural-language questions over the company's own documents,
    scoped to the asker's department.

---

## 5. Overview

**Product name:** Global-ERP.

**Shape:** a single-page web application (Cloudflare Pages) talking to a
Node / Express API (Render, Docker) over `/api/*` with httpOnly-cookie
sessions, backed by PostgreSQL 17 with Row-Level Security (Supabase), a
Qdrant vector store and Supabase Storage.

### 5.1 Advantages

- **Least-privilege by construction** — the database itself refuses to
  return a row the caller should not see.
- **No stale roll-ups** — dashboards are derived from the same rows the
  work is done in.
- **Change without redeploy** — HR business constants live in
  `hr_policy_config`.
- **Traceable** — approvals, acknowledgements, status changes and edits are
  recorded and attributable.
- **One identity** — one login per person, one role, one department.

### 5.2 Key benefits by user

| User | Benefit |
|---|---|
| Junior engineer | sees only their projects; one dashboard of today's tasks; time tracking |
| Department head | sees every project; approves their team's leave; weekly update in one place |
| PMG | live planned-vs-issued delivery board; risk register; billing tracker |
| HR | onboarding to payslip without re-keying; policy constants they own; audit trail |
| Finance | every project's financials in one view; invoice capture by OCR |
| EXIM / Procurement | secure vendor links; rate comparison; correction loop; immutable archive |
| Management / Admin | user & role administration; company-wide audit log |

---

## 6. General representation of the system

### 6.1 Architecture

**Figure 6.1 — System architecture** (see `ARCHITECTURE.md` §1–2 for the
full C4 views)

```mermaid
flowchart TD
  U["Employee browser"] -->|HTTPS, httpOnly cookie| FE["React SPA (Cloudflare Pages)"]
  FE -->|/api/* JSON| BE["Express API (Render)"]
  BE -->|"claims injected per request"| DB[("PostgreSQL + RLS (Supabase)")]
  BE --> QD[("Qdrant vector store")]
  BE --> ST[("Supabase Storage")]
  BE --> MAIL["Email (SMTP)"]
  BE --> LLM["LLM + embeddings"]
  CAND["Candidate / Vendor"] -->|tokenised link, no login| FE
```

### 6.2 Description

1. The browser holds no token in JavaScript; the access and refresh JWTs
   are httpOnly cookies set at login.
2. Every `/api/*` call is verified by `authMiddleware`, which turns the JWT
   into `req.user`.
3. `attachRlsDb` opens a transaction and writes the four claims
   (`empno`, `role`, `department_id`, `email`) into
   `request.jwt.claims` before any query runs.
4. Route handlers query `req.db` (the RLS-scoped Prisma client). Postgres
   applies the per-table policy and returns only permitted rows.
5. Candidates and vendors who have no login reach a small set of tokenised
   routes that use a separate unscoped client and check an unguessable
   token and a deadline instead.

### 6.3 Primary sequence — a working session

**Figure 6.2 — Primary interaction sequence**

```mermaid
sequenceDiagram
  participant E as Employee
  participant S as Global-ERP (SPA + API)
  participant D as Postgres (RLS)

  E->>S: 1. Open app -> redirected to /login
  E->>S: 2. Submit email + password
  S->>D: 3. Verify credentials
  S-->>E: 4. Set session cookies, load /dashboard
  S->>D: 5. Load "my day": assigned + created tasks, due today / overdue
  D-->>S: 6. Only this employee's visible tasks
  S-->>E: 7. "Good morning <name>" + status-grouped task list + charts
  E->>S: 8. Open a task drawer, start the timer, tick checklist items
  S->>D: 9. Insert time entry, update checklist, append activity rows
  E->>S: 10. Switch to Board view, drag a card TO_DO -> IN_PROGRESS
  S->>D: 11. Update task.status, append activity "status TO_DO -> IN_PROGRESS"
  E->>S: 12. Log out
  S->>D: 13. Delete refresh token
  S-->>E: 14. Clear cookies, back to /login
```

**Numbered description**

1. An unauthenticated visit to any route redirects to `/login`.
2. Credentials are posted to `/api/login`.
3. The API reads the `User` by email and `bcrypt.compare`s the password.
   Three consecutive failures are logged; there is no lockout in this
   version (NFR-SEC.3, open item).
4. On success the API signs a short-lived access JWT and a long-lived
   refresh JWT, stores the refresh token, and sets both as httpOnly
   cookies. The SPA loads `/dashboard`.
5. The dashboard requests the employee's task set (assigned to them or
   created by them), plus calendar events in the current window.
6. RLS returns only rows `rls.task_visible()` allows.
7. The dashboard renders "Good morning <name>", the status-grouped list
   (Overdue, In progress, To-do / Planning, On hold, Complete), a "today"
   section, and the two charts (task distribution by project; committed vs
   completed by period).
8–11. The employee works: opening the resizable task drawer, running a
   timer (one running timer per person; starting a new one stops the
   previous), ticking round checklist items, dragging Board cards. Every
   change appends a `task_activity` row.
12–14. Logout deletes the refresh-token row and clears cookies.

---

## 7. Role hierarchy & escalation matrix

### 7.1 Hierarchy

**Figure 7.1 — Role & approval hierarchy**

```mermaid
flowchart TD
  MG["MANAGEMENT<br/>sees all projects · final approval override"]
  SM["SENIOR_MANAGER<br/>sees all projects"]
  TL["TEAM_LEADER<br/>sees all projects"]
  JR["JUNIOR / EMPLOYEE<br/>sees only assigned projects"]
  HR["HR (dept-hr)<br/>full HRMS · no project access"]
  AD["ADMIN (dept-admin)<br/>admin console · sees all projects"]

  MG --> SM --> TL --> JR
  HR -.HRMS approvals.-> JR
  AD -.user & role admin.-> MG
```

Functional departments sit alongside this ladder: **PMG** (owns projects),
**Finance** (owns financials company-wide), **Delivery** (sees all
projects, owns delivery commentary).

### 7.2 Approval chain (leave / comp-off / reimbursement)

**Figure 7.2 — Approval escalation**

```mermaid
flowchart TD
  A["Applicant submits"] --> M{Stage 1: MANAGER}
  M -->|approve| H{Stage 2: HR}
  M -->|reject + reason| RJ([Rejected · applicant notified])
  M -.SLA lapse.-> ESC1["Auto-notify HR · flag as overdue"]
  H -->|approve| OK([Approved · balance debited · applicant notified])
  H -->|reject + reason| RJ
  H -.SLA lapse.-> ESC2["Auto-escalate to MANAGEMENT_OVERRIDE"]
  ESC2 --> MO{Stage 3: MANAGEMENT_OVERRIDE}
  MO -->|approve| OK
  MO -->|reject + reason| RJ
```

### 7.3 SLA & escalation rules

| Rule | Value / behaviour |
|---|---|
| Stage owner | Stage 1 = the applicant's reporting manager (derived from `reportingManagerId`); Stage 2 = any HR user; Stage 3 = any `MANAGEMENT` user |
| SLA per stage | from `PolicyConfig` (`approval.sla_days.*`); default configurable by HR, not hardcoded |
| SLA lapse | the stage is flagged overdue; a notification goes to the next role; Stage 2 lapse auto-escalates to Stage 3 |
| Revert | an approver may revert to the previous stage with a mandatory reason; the applicant is notified |
| Reject | terminal; the applicant is notified with the reason; no balance movement |
| Approve (final) | the leave balance is debited (or the comp-off credit consumed); `decidedAt` and `approverEmployeeId` are stamped on the step |
| Grievance SLA | `slaDeadline` is fixed at submission from `grievance.sla_days`; changing the policy later does not move deadlines already in flight |

---

## 8. Integrations

Each integration below is: what it is, why Global-ERP needs it, its process
flow, and the numbered description with every branch.

### 8.1 Authentication & session (internal, JWT)

**Purpose.** Prove who the caller is on every request and carry the four
RLS claims.

**Process flow** — *Figure 8.1* (see `SECURITY-RLS.md` Figure 2.1)

**Description of flow**

STEP 1 — The user submits email + password to `/api/login`.
STEP 2 — The API loads the `User` by email using the superuser client.
STEP 3 — If no row, respond `401 Invalid credentials` (same message as a
password mismatch, to avoid user enumeration).
STEP 4 — `bcrypt.compare(password, password_hash)`. On mismatch, `401`.
STEP 5 — On match, sign an access JWT (short TTL) and a refresh JWT; insert a
`RefreshToken` row; set both as httpOnly cookies; return the shaped `User`
(never `password_hash`).
STEP 6 — Each subsequent `/api/*` call: `authMiddleware` verifies the access
JWT. If expired, `401`; the SPA calls `/api/refresh` once.
STEP 7 — `/api/refresh` verifies the refresh JWT and checks the
`RefreshToken` row exists and is unexpired; if so, mints a new access
cookie; else `401` and the SPA routes to `/login`.
STEP 8 — `attachRlsDb` opens a transaction and runs
`set_config('request.jwt.claims', <json>, true)` via simple protocol.
STEP 9 — Logout (`/api/logout`) deletes the `RefreshToken` row and clears
cookies. Terminal.

**Exceptions**
- E1 — cookie present but tampered → signature check fails → `401`.
- E2 — refresh token reused after logout → no row → `401`.
- E3 — pooler drops the `set_config` prepared statement → avoided by simple
  protocol + `?pgbouncer=true`.

### 8.2 Email (SMTP)

**Purpose.** Onboarding links, offer letters, inquiry / vendor-registration
links, approval and issuance notifications.

**Description of flow**

STEP 1 — A workflow event fires (link generated, approval decided, payslip
published, deadline breached).
STEP 2 — The API composes the message from a template and recipient list.
STEP 3 — Send via the configured SMTP provider.
STEP 4 — On send failure, the event is logged and retried by the next
scheduled pass; the in-app notification (`hr_notifications` /
`data_flags`) is the reliable channel, email is best-effort.
STEP 5 — For tokenised links, the email is the delivery mechanism for an
unguessable URL with a `submissionDeadline`. Terminal.

### 8.3 Object storage (Supabase Storage)

**Purpose.** Store onboarding documents, employee documents, policy PDFs,
drawing files per revision, invoice images, vendor documents.

**Description of flow**

STEP 1 — Authenticated upload routes (`hr_employee_documents`,
`pmg_drawing_revisions.fileUrl`, `project_finance_records.documentUrl`, …)
call the shared `uploadToStorage` helper and record a metadata row with
`uploadedBy` and the download URL.
STEP 2 — Unauthenticated candidate / vendor uploads use the raw `/storage/*`
routes (no ownership concept) and are later linked to a submission when it
is reviewed.
STEP 3 — Deletion of a parent row cascades the metadata row; the storage
object is removed by `deleteFromStorage`. Terminal.

### 8.4 LLM + embeddings (AI chat / RAG)

**Purpose.** Answer questions over the organization's own documents.

**Process flow** — *Figure 8.2*

```mermaid
flowchart TD
  up["1. User uploads a document"] --> job["2. IngestionJob STARTED"]
  job --> ext["3. PyMuPDF extracts text / tables / image refs per page"]
  ext --> chunk["4. Chunk by section, tag chapter/section/subsection"]
  chunk --> emb["5. Embed each chunk (LLM provider)"]
  emb --> pca{"6. PCA_ENABLED?"}
  pca -->|yes| red["6a. Apply pca_model.json transform"]
  pca -->|no| skip["6b. keep full-dim vectors"]
  red --> store["7. Upsert vectors + metadata into Qdrant"]
  skip --> store
  store --> done["8. IngestionJob COMPLETED, Document COMPLETED"]
  q["9. User asks a question"] --> qemb["10. Embed the query (+ PCA if enabled)"]
  qemb --> ret["11. Qdrant similarity search, filtered by asker's department"]
  ret --> ctx["12. Assemble retrieved chunks as context"]
  ctx --> ans["13. LLM answers with citations; turn saved to Message"]
```

**Description of flow**

STEP 1–2 — Upload creates a `Document` (`PENDING`) and an `IngestionJob`
(`STARTED`, `progress = 0`).
STEP 3 — PyMuPDF walks the pages; text, tables and image references are
extracted; `totalPages` is recorded.
STEP 4 — Content is chunked on section boundaries; each `DocumentChunk` gets
`pageNumber`, `chapter`, `section`, `subsection`, `contentType`
(`TEXT` / `TABLE` / `IMAGE`); `totalChunks` recorded; job `progress`
advances.
STEP 5 — Each chunk is embedded by the provider.
STEP 6 — If `PCA_ENABLED=true`, the fitted transform in
`rag_backend/models/pca_model.json` reduces each vector; else the full
vector is kept.
STEP 7 — Vectors plus metadata are upserted into Qdrant.
STEP 8 — On success `IngestionJob` → `COMPLETED`, `Document` → `COMPLETED`.
On any failure → `FAILED`, with the error captured; the user may retry,
which starts a fresh job.
STEP 9–13 — A question is embedded (with the same PCA transform),
similarity-searched in Qdrant **filtered to the asker's department**, the
top chunks are assembled as context, and the LLM answers with page /
section citations. The turn is stored as `Message` rows on the
`ChatSession`.

**Exceptions**
- E1 — document is an unsupported type → job `FAILED`, user told which
  types are accepted.
- E2 — embeddings provider error mid-batch → job `FAILED` at the current
  `progress`; retry resumes a fresh job (idempotent upsert by `chunkId`).
- E3 — no chunk passes the similarity threshold → the assistant answers "I
  don't have a document that covers that" rather than hallucinating.

### 8.5 Invoice OCR (Finance)

**Purpose.** Turn an invoice PDF / image into a billing or collection record
without manual keying.

**Process flow** — *Figure 8.3*

```mermaid
flowchart TD
  a["1. Finance user picks project + record type, drops an invoice file"] --> b["2. POST /api/finance/invoice/upload (multipart)"]
  b --> c["3. Store file in Supabase Storage -> documentUrl"]
  c --> d["4. OCR / vision service reads the document"]
  d --> e{"5. Fields found?"}
  e -->|yes| f["6. Return {invoiceNumber, date, particulars, amount, raw}"]
  e -->|partial / no| g["6a. Return whatever was found + flag low confidence"]
  f --> h["7. UI shows a verification form, pre-filled"]
  g --> h
  h --> i["8. User corrects any misread field"]
  i --> j["9. POST /api/finance/invoice/confirm"]
  j --> k["10. Insert ProjectFinanceRecord (extractedMetadata = raw OCR)"]
  k --> l(["11. Record saved against the project; visible in the finance dashboard"])
```

**Description of flow**

STEP 1 — The Finance user selects a project (they see all), chooses
`BILLING` or `COLLECTION`, and drops a file.
STEP 2–3 — The file is uploaded and stored; a `documentUrl` is returned.
STEP 4 — The OCR / vision service parses the document.
STEP 5–6 — If fields are found, they are returned; if only some are found,
the rest are left blank and the response flags low confidence.
STEP 7–8 — The verification form is shown pre-filled; the user fixes any
field.
STEP 9–10 — On confirm, a `ProjectFinanceRecord` is inserted with
`recordType`, `invoiceNumber`, `date`, `particulars`, `amount`,
`documentUrl`, and `extractedMetadata` holding the raw OCR response so a
later dispute can be traced to the source.
STEP 11 — The record appears in the project's financial view. Terminal.

**Exceptions**
- E1 — OCR service unavailable → the verification form opens empty; the
  user keys the four fields manually; the flow still completes.
- E2 — the file is not a readable document → rejected at STEP 2 with the
  accepted types.
- E3 — the user lacks financial-edit rights on the project → `403` at
  STEP 9 (RLS also blocks the insert).

---

## 9. Modules (the core)

Each module below follows the authoring-guide template: description →
actors, pre-conditions, trigger → process-flow figure → numbered STEP
description → alternate / exception flows → business rules → data touched →
related FRs. The three highest-traffic modules (Onboarding, PMG Project
Lifecycle, Task Management) are written in full; the rest are specified to
the same depth in `FRS.md` and summarised here.

### 9.1 Identity & Access Management

#### 9.1.A0 Recruitment & hiring pipeline

The HR-run flow that takes a hire from an open position to an accepted offer
and hands the person to onboarding (§9.1.A). It covers the position itself, an
optional request to a colleague for the job description, the candidate and
their interviews, the offer letter with its salary structure, and the
employment agreement. Candidates and interviewers never log in: every
candidate-facing or interviewer-facing form is an unguessable token link sent
by email, filled on the bypass client.

**Actors:** HR user, JD requester (any employee), Candidate, Interviewer, CEO,
System.
**Pre-conditions:** the acting user is in `dept-hr` with role `HR`
(`requireHrDepartment` + `rls.is_hr()`); the JD-requester and application-review
routes are open to any signed-in employee, scoped in the controller to the
caller's EMPNO.
**Trigger:** HR opens a role in the Recruitment Tracker.

**Process flow** — *Figure 9.1a*

```mermaid
flowchart TD
  a["1. HR opens a role: title, department, headcount, engagement type, reporting manager, work mode + location"] --> b{"2. Request the JD from a person?"}
  b -->|yes| c["2a. Role status = JD Pending · named employee notified"]
  c --> d["2b. Requester uploads the JD in their Recruitment requests inbox"]
  d --> e["3. Role status = Open"]
  b -->|no| e
  e --> f["4. HR adds a candidate to the role · optionally emails the interview application form (token)"]
  f --> g["5. Candidate opens the link, fills the application, attaches a CV, submits"]
  g --> h["6. JD requester reviews the application: Approve or Reject (reason)"]
  h --> i["7. HR schedules interview round 1..N (interviewer, date/time, mode)"]
  i --> j["8. HR emails the interviewer a feedback form (token) · interviewer submits"]
  j --> k{"9. HR records the round outcome"}
  k -->|Rejected| RJ(["Candidate stage = Rejected · closed"])
  k -->|Selected, not the last round| l["9a. Next round unlocks"]
  l --> i
  k -->|Selected, last round| m["10. Candidate stage = Offer"]
  m --> n["11. HR sends the offer letter: CTC, joining date, designation · salary structure computed · emailed (token)"]
  n --> o["12. Candidate opens the offer, reviews the breakdown, types their name to accept"]
  o --> p["13. OfferLetter.accepted_at set · an OnboardingSubmission (Pending) is created · candidate stage = Onboarding · HR notified"]
  p --> q["14. HR clicks Start onboarding: candidate is emailed the onboarding pack (portal + ESI + EPF + Nomination links)"]
  q --> r(["Hand off to §9.1.A onboarding"])
  p -. in parallel .-> s["A. HR drafts the employment agreement · CEO signs · candidate signs (token)"]
```

**Description of flow**

STEP 1 — HR opens a role. Required: `title`. Optional: `department`,
`headcount` (default 1), `employmentType` (`FullTime` / `Contract` / `Intern`,
default `FullTime`), `reportingManagerEmpno`, `workMode` (`InOffice` / `OnSite`
/ `Remote` / `Hybrid`) with an office from the office list or, for on-site, a
PMG project or a typed client-site name, and the type-specific fields
(contract purpose / end date / rate; intern purpose / mentor / period /
stipend). A `RecruitmentRole` row is created with `status = "Open"` and
`createdBy = ` the HR EMPNO.
STEP 2 — If HR names a person to request the job description from, the role is
created with `status = "JD Pending"` instead, `jdRequestedFrom` /
`jdRequestedAt` are set, and that employee gets an in-app notification plus a
best-effort email pointing at their Recruitment requests inbox.
STEP 2a-3 — The requester opens `/hrms/recruitment-requests`, uploads the JD
file; `jdFileUrl` / `jdSubmittedAt` are set and the role auto-flips to
`status = "Open"`. Candidates cannot be added while a role is `JD Pending`.
STEP 4 — HR adds a candidate: `name`, `email`, and either the role (position
title and department default from it) or a free-typed title. A
`RecruitmentCandidate` is created at `stage = "Applied"` with three
`InterviewRound` rows (`roundNumber` 1-3, `kind` HR / Technical / Final; round
1 `Pending`, rounds 2-3 `Locked`). HR may tick "and send the application form",
which emails the candidate a tokenised interview-application link and writes a
`RecruitmentFormSubmission` (`formType = "interview_application"`).
STEP 5 — The candidate opens the link (no login), fills the application form,
attaches a CV, and submits. `cvUrl` / `cvFileName` land on the candidate row;
the submission goes to `status = "Submitted"`.
STEP 6 — On submit, the JD requester (or, if none, HR) is asked to review:
Approve or Reject with a note. The decision is stored on the candidate
(`applicationDecision`, `applicationDecisionBy`, `applicationDecisionNote`,
`applicationDecisionAt`). A rejection here does not by itself close the
candidate; HR still controls the interview schedule.
STEP 7 — HR schedules a round: interviewer name / email, date and time, mode
(`In-person` / `Video` / `Phone`). The round moves `Pending -> Scheduled` and
the candidate stage moves to `Interviewing`. HR may add rounds beyond the
default three ("Add interview round", appended as `roundNumber = max + 1`) or
remove the last round while it has no outcome.
STEP 8 — HR emails the interviewer a tokenised feedback form
(`RecruitmentFormSubmission`, `formType = "interview_feedback"`, linked to the
round). The interviewer submits their assessment; HR can add an internal
"HR Use Only" review block (`hrReview`) on the submission.
STEP 9 — HR records the round outcome: `Selected`, `Hold` or `Rejected`.
  - `Rejected` -> round `status = "Rejected"`, candidate `stage = "Rejected"`.
    Terminal.
  - `Selected` on a round before the last -> round `status = "Cleared"`, the
    next round unlocks (`Locked -> Pending`). Back to STEP 7.
  - `Selected` on the last round -> round `status = "Cleared"`, candidate
    `stage = "Offer"`.
STEP 10 — With every round cleared, the Send-offer action is available.
STEP 11 — HR sends the offer: annual CTC, joining date, designation. The
system computes the salary structure from the CTC
(`buildOfferSalaryRows` -> `calculateCTCBreakdown`, using the `ctc.*`
`PolicyConfig` constants): Basic + DA, HRA, allowances, gross salary,
statutory deductions (professional tax, PF, ESI, TDS on the new regime), net
take-home, and the employer-side cost. An `OfferLetter` row is created with a
unique `acceptance_token`, the candidate `stage` moves to `Offer`, and the
offer link is emailed. A previously issued offer is never rewritten when the
CTC is later revised (a new offer is sent).
STEP 12 — The candidate opens `/offer/:token`, reads the terms and the
salary-structure annexure, optionally downloads the PDF, types their full name
to sign, ticks the acceptance box and submits.
STEP 13 — `OfferLetter.accepted_at`, `acceptance_name` and `acceptance_ip` are
set. An `OnboardingSubmission` (`status = "Pending"`) is created and its id
stored on both the offer and the candidate; the candidate `stage` moves to
`Onboarding`; every HR employee is notified to begin onboarding.
STEP 14 — HR clicks **Start onboarding** on the candidate. If no
`OnboardingSubmission` exists yet one is created. The candidate is emailed the
onboarding pack: the portal link plus the ESI, EPF and Nomination form links
(the same set the Onboarding link generator sends). The response reports
whether the mail was sent; if it was not, the portal link is copied to the
HR user's clipboard as a fallback. Control passes to §9.1.A.
STEP A (parallel) — Independently of acceptance, HR can draft the **employment
agreement** (`Agreement`, `status = "HrApproved"`). The CEO signs it
(authenticated; the CEO check is `User.is_ceo`, so a CEO outside `dept-hr` can
still sign) -> `CeoSigned`. The candidate signs it on a tokenised page
(`/agreement/:token`) -> `CandidateSigned` / `Completed`. Both signatures
present is the gate for creating the login on the joining date (the credential
delivery job).

**Alternate & exception flows**
- **A1 — Role opened as JD Pending, JD never arrives:** the role stays
  `JD Pending`; HR can re-request from the same or another person, or set the
  status to `Open` manually to proceed without a filed JD.
- **A2 — Candidate withdraws:** HR sets the candidate `stage = "Withdrawn"`;
  scheduled rounds and any unsent forms are left as-is for the record.
- **A3 — Application rejected by the reviewer but HR proceeds:** allowed; the
  rejection note stays on the candidate as context, the interview schedule is
  HR's call.
- **A4 — Round outcome set to `Hold`:** the round is `Completed` (done,
  pending); no next round unlocks and the candidate does not advance until HR
  sets `Selected` or `Rejected`.
- **A5 — HR removes an interview round:** allowed only for the highest-numbered
  round and only while it has no outcome; a candidate always keeps at least
  one round.
- **E1 — Offer email fails:** the `OfferLetter` still exists; HR can resend or
  give the candidate the link directly. Acceptance is unaffected.
- **E2 — Onboarding-pack email fails on Start onboarding:** the
  `OnboardingSubmission` is still created and the candidate still moves to
  `Onboarding`; HR is told the mail failed and gets the portal link on the
  clipboard.
- **E3 — Candidate opens an offer link after acceptance:** the page shows the
  accepted state read-only; a second acceptance is a no-op.

**Business rules**
- BR-9.1a.1 — Every recruitment write is HR-department only
  (`requireHrDepartment` + `rls.is_hr()`); the JD-upload and
  application-decision routes are open to any signed-in employee but each
  query is scoped in the controller to `req.user` (EMPNO), not by RLS.
- BR-9.1a.2 — A role at `JD Pending` accepts no candidates.
- BR-9.1a.3 — A candidate starts with three interview rounds; the count is
  editable afterwards. Only the last round is removable and only before it has
  an outcome.
- BR-9.1a.4 — The candidate reaches `Offer` only when every one of its
  interview rounds is `Cleared`.
- BR-9.1a.5 — The offer's salary structure is derived from the CTC and the
  `ctc.*` policy constants at send time; it is a facsimile for the letter, not
  a stored `hr_salary_structures` row (that is created later, at onboarding
  approval / first payroll).
- BR-9.1a.6 — Acceptance is an e-signature: typed full name + timestamp +
  IP, recorded on the `OfferLetter` and never editable.
- BR-9.1a.7 — Offer acceptance is the only automatic trigger that creates an
  `OnboardingSubmission` from the pipeline; **Start onboarding** is the manual
  equivalent and also sends the form pack.

**Data touched:** `recruitment_roles` (insert / update),
`recruitment_candidates` (insert / update, `stage`), `interview_rounds`
(insert / update / delete), `recruitment_form_submissions` (insert / update),
`OfferLetter` (insert / update), `agreements` (insert / update),
`OnboardingSubmission` (insert), `hr_notifications` (insert), `audit_logs`
(insert).
**Related FRs:** FR-11.1.50 … FR-11.1.78.

---

#### 9.1.A Employee onboarding

An HR-run flow that turns a candidate's submitted forms into a permanent
`Employee` record and, when the person needs system access, a login `User`
with a chosen system role. It is fed by the recruitment pipeline (§9.1.A0):
the tokenised link in STEP 1 below is normally created by **Start onboarding**
on an accepted candidate, and the onboarding form is pre-linked to that
`OnboardingSubmission`.

**Actors:** Candidate, HR user, System.
**Pre-conditions:** HR has generated a tokenised onboarding link for the
candidate's email.
**Trigger:** HR clicks "Approve" on a submitted onboarding form.

**Process flow** — *Figure 9.1*

```mermaid
flowchart TD
  a["1. HR generates onboarding link (token + deadline)"] --> b["2. Candidate opens link, fills Onboarding + ESI + EPF + Nomination forms"]
  b --> c["3. Candidate submits -> OnboardingSubmission status Pending"]
  c --> d{"4. HR reviews"}
  d -->|incomplete| e["4a. HR requests correction -> candidate edits, resubmits"]
  e --> d
  d -->|reject + reason| RJ(["Rejected · candidate notified · no record created"])
  d -->|approve| f["5. HR fills: department, designation, grade, reporting manager, employment type, DOJ"]
  f --> g["6. System checks EMPNO / email not already an Employee"]
  g -->|duplicate| DUP(["'Already onboarded' · no new record"])
  g -->|unique| h["7. Create Employee (status ACTIVE)"]
  h --> i{"8. Does this person need a login?"}
  i -->|no| j1(["Employee created · onboarding closed"])
  i -->|yes| k["9. HR picks a System Role (Junior / Team Leader / Senior Manager / Management / HR / Admin)"]
  k --> l["10. Create User (email, temp password hash, role, department_id, employee_id = EMPNO)"]
  l --> m["11. Email the person their sign-in details + policy acknowledgement prompt"]
  m --> n(["Employee + User created · onboarding closed"])
```

**Description of flow**

STEP 1 — HR generates a tokenised link for the candidate's email with a
submission deadline.
STEP 2 — The candidate opens the link (no login) and completes the
Onboarding form plus the statutory ESI / EPF / Nomination forms; partial
progress is saved.
STEP 3 — On submit, an `OnboardingSubmission` (and the three `*Submission`
rows) is created with `status = "Pending"`.
STEP 4 — HR reviews. If information is missing, HR requests a correction and
the candidate edits and resubmits (loop). If unsuitable, HR rejects with a
reason; the candidate is notified; **no `Employee` is created**. Terminal
(rejected).
STEP 5 — On approval, HR supplies the employment fields not on the
candidate form: department, designation, grade, `reportingManagerId`,
`employmentType`, `dateOfJoining`, probation end date.
STEP 6 — The system checks that no `Employee` already exists for the
`EMPNO` / email.
STEP 7 — If unique, an `Employee` row is created with `status = ACTIVE` and
the candidate's form JSON (family, education, employment history, …)
carried across.
STEP 8 — HR decides whether this person needs to log in.
STEP 9 — If yes, HR picks a **System Role** from the six onboarding roles.
STEP 10 — A `User` is created: email, a temporary password hash, the chosen
`role`, the `department_id`, and `employee_id = EMPNO`.
STEP 11 — The person is emailed their sign-in details and prompted to
acknowledge the active company policies on first login. Terminal.

**Alternate & exception flows**
- **A1 — Duplicate:** an `Employee` already exists for the EMPNO / email →
  "Already onboarded", no new record, HR is shown the existing record.
- **A2 — Correction loop:** unlimited correction requests; each resets the
  submission to an editable state and notifies the candidate.
- **A3 — Deadline passed with no submission:** the link stops accepting
  input; HR must regenerate it.
- **A4 — Login later:** an `Employee` created without a `User` can be given
  one afterwards from the admin console (same STEP 9–11).
- **E1 — Role not chosen:** STEP 10 is blocked; the `User` is not created
  with a null role (default would be `JUNIOR`, but the choice is explicit).

**Business rules**
- **BR-9.1.1** — one `Employee` maps to at most one `User`
  (`employee_id` unique).
- **BR-9.1.2** — the default role for any login is `JUNIOR`;
  `EMPLOYEE` is never offered but is accepted from legacy rows.
- **BR-9.1.3** — the free-text `reportingManager` on the candidate form is
  display-only; approval / read-scope uses `reportingManagerId` that HR
  sets at STEP 5.
- **BR-9.1.4** — the statutory PDFs are facsimiles for manual filing; Global-ERP
  does not transmit them.

**Data touched:** `OnboardingSubmission`, `ESISubmission`, `EPFSubmission`,
`NominationSubmission` (insert / update), `Employee` (insert), `User`
(insert), `hr_notifications` (insert), `audit_logs` (insert).
**Related FRs:** FR-11.1.1 … FR-11.1.12.

#### 9.1.B Authentication & session

See §8.1. **Related FRs:** FR-11.1.20 … FR-11.1.27.

#### 9.1.C Role & project-access model

The full rule set is in `SECURITY-RLS.md` §4–5. In summary: every department
except HR can reach projects; a junior sees a project only if a
`pmg_project_assignments` row staffs them on it; a head sees all; `Full`
visibility and edit rights need an explicit `pmg_project_access` grant;
PMG / Admin / Delivery see all; Finance sees all financials.
**Related FRs:** FR-11.1.30 … FR-11.1.40.

### 9.2 HRMS

Specified in full in `FRS.md` §11.2. Summary of the sub-modules and their
key flows:

| Sub-module | Trigger | Terminal state | Key branches |
|---|---|---|---|
| A. Employee master | HR edit / self profile edit | saved + audit row | self may edit only a limited subset |
| B. Salary structure & CTC | HR issues / revises CTC | new versioned row, previous `effectiveTo` closed | never in-place; breakup from `ctc.*` policy keys; ESI applicability toggles by threshold |
| C. Payroll / payslip | HR runs a pay month | one `payslips` row per employee | LOP days from attendance; TDS / PT / PF / ESI from policy; re-run overwrites only that month |
| D. Leave | employee applies | balance debited on final approval | insufficient balance blocks apply; planned-override flag; comp-off consumes a specific credit with its own expiry |
| E. Attendance | punch in / punch out | day row with red-day + penalty | punched-in-not-out is valid in-progress; penalty escalates by month's red-day count (free days → half-day → full-day) |
| F. Document centre | upload | metadata row + storage object | self and HR only |
| G. Grievance | employee raises | `RESOLVED` / `CLOSED` | SLA deadline fixed at submission; SLA breach notifies HR |
| H. Exit process | resignation recorded | relieving letter generated | each clearance checkbox (ID card, laptop, email, dues, KT) must be true before relieving |
| I. Policies & acknowledgement | HR uploads a version | tamper-evident acknowledgment row | acknowledgment snapshots the content hash; a new version re-prompts everyone |
| J. Offer letters | HR sends an offer to a pipeline candidate (§9.1.A0 STEP 11) | `OfferLetter` + emailed token link; on acceptance an `OnboardingSubmission` | salary structure (earnings, gross, statutory deductions, net take-home, employer cost) computed from the CTC and `ctc.*` policy at send time and shown on the HR preview, the candidate page and the PDF; a sent offer is never rewritten when CTC is revised |

### 9.3 PMG — Project Management Group

#### 9.3.A Project lifecycle (create, scope, edit)

PMG opens a project, decides which design disciplines it needs, and can edit
that scope later. Scope is enforced by RLS.

**Actors:** PMG user, System.
**Pre-conditions:** the PMG user is in `dept-pmg`.
**Trigger:** PMG clicks "Create project".

**Process flow** — *Figure 9.2*

```mermaid
flowchart TD
  a["1. PMG opens the Create Project dialog"] --> b["2. Enter projectId (4-digit), name, leads"]
  b --> c["3. Department scope checklist — all 5 checked by default"]
  c --> d{"4. Mechanical checked?"}
  d -->|yes| e["4a. 5 band checkboxes shown (General / ELV / FireFighting / Instrumentation / Utility), all checked"]
  d -->|no| f["skip bands"]
  e --> g["5. PMG unchecks any departments / bands not needed"]
  f --> g
  g --> h["6. Submit -> POST /api/pmg/projects { ...fields, scope }"]
  h --> i{"7. projectId unique?"}
  i -->|no| DUP(["'Project id already exists' · nothing created"])
  i -->|yes| j["8. Insert PmgProject"]
  j --> k["9. Insert one pmg_project_department_scope row per checked department (subDisciplines = checked bands, [] if all)"]
  k --> l["10. Return project incl. departmentScopes"]
  l --> m["11. War Room shows the project; out-of-scope department columns are greyed"]
  m --> n(["Project live · in-scope disciplines can now see and build their registers"])
  m --> o["12. Later: PMG opens the Scope editor on the project card"]
  o --> p["13. PATCH /api/pmg/projects/:id/scope — add / remove department rows, adjust bands"]
  p --> q(["Scope updated · RLS visibility changes immediately"])
```

**Description of flow**

STEP 1–2 — PMG opens the dialog and enters the human `projectId`, name and
discipline leads.
STEP 3 — The department-scope checklist shows all five design departments,
all checked.
STEP 4 — If Mechanical is checked, its five band checkboxes appear, all
checked.
STEP 5 — PMG unchecks anything the project does not need.
STEP 6 — Submit posts the fields plus a `scope` payload.
STEP 7 — If the `projectId` is already used, nothing is created and the
error is shown.
STEP 8 — `PmgProject` is inserted.
STEP 9 — One `pmg_project_department_scope` row is inserted per checked
department. `subDisciplines` is the list of checked bands, or `[]` when all
bands are checked (meaning "every band").
STEP 10–11 — The project is returned with its `departmentScopes`; the War
Room renders it and greys the columns of any department with no scope row.
STEP 12–13 — Later, PMG opens the Scope editor on the project card and
`PATCH`es the scope: adding a department row makes that department see the
project; removing it hides the project and greys the column; editing
`subDisciplines` re-bands Mechanical. RLS visibility changes on the next
request.

**Alternate & exception flows**
- **A1 — All five unchecked:** allowed; the project has no design scope
  (e.g. a study project); registers cannot be built until a department is
  added.
- **A2 — Backfilled projects:** every project that predates this feature was
  given a full scope (all five departments, empty `subDisciplines`).
- **A3 — Band narrowing after work started:** removing a band from scope
  hides that band's existing register rows from that band's members
  immediately; the rows are not deleted, and the Mechanical HOD still sees
  them.
- **E1 — Non-PMG caller:** `POST /projects` and the scope endpoints are
  PMG-only at the route and blocked by RLS.

**Business rules**
- **BR-9.3.1** — the band check in `rls.project_dept_in_scope` is against
  the **caller's own** `designSubDiscipline`, not a register row's
  `sub_discipline`.
- **BR-9.3.2** — a department with no scope row is invisible to its members
  and greyed in PMG's tracking table.
- **BR-9.3.3** — deleting a project cascades its scope rows; `projectId`
  updates cascade to child tables.

**Data touched:** `pmg_projects` (insert / update),
`pmg_project_department_scope` (insert / update / delete), `audit_logs`.
**Related FRs:** FR-11.3.1 … FR-11.3.10.

#### 9.3.B Delivery board / overview

Derived, read-only: KPI row + "Needs PMG attention" panel + per-project
planned-vs-issued progress bars, computed live from the drawing registers.

#### 9.3.C Delivery plan (90 / 30 / weekly)

One tab with a Horizon selector. Reads `PmgDeliverable.deadline` (the
denormalised cache) so no join is needed. Shows drawings whose earliest
unissued revision falls inside the horizon.

#### 9.3.D Weekly scrum & Kanban

`pmg_scrum_tasks` on a board. Tasks are `source = "manual"` or
`source = "auto_deadline"` (created when a drawing deadline is set).
`movedBy` records which HOD advanced a card.

#### 9.3.E WWW action tracker

`pmg_www_items`: What / by When / by Who / status. Simple list with add /
edit / mark-done.

#### 9.3.F Backlog & premortem

`pmg_premortems`: risk description, potential failure mode, severity,
mitigation plan, owner, target date.

#### 9.3.G Billing & collection tracker

`pmg_billing_collection_entries` + `pmg_billing_collection_months`: per
project, per metric, per month, planned vs `isActual`. Editable by Finance
and by project `can_edit` holders.

#### 9.3.H HOD weekly updates & delivery-head remarks

`pmg_hod_weekly_updates` (current status + upcoming plan, per project /
department / week) and `pmg_delivery_head_remarks` (one remark per project /
week, owned by Delivery).

**Related FRs:** FR-11.3.20 … FR-11.3.70.

### 9.4 Design Department

#### 9.4.A Sub-departments & Mechanical bands

Five registers (`design_sub_departments`). Architecture uses the
Tender / Schematic / GFC layout; the others GFC only. Mechanical rows may
carry a band; a banded employee sees only their band plus unbanded rows.

#### 9.4.B Drawing register (editable spreadsheet)

**Actors:** Design HOD / member, System.
**Trigger:** the HOD opens their department's register for a project.

**Process flow** — *Figure 9.3*

```mermaid
flowchart TD
  a["1. HOD opens Design > Projects > <project> > Register"] --> b{"2. Is the department in scope for this project?"}
  b -->|no| X(["Register not shown · project greyed"])
  b -->|yes| c["3. Register loads: section-header rows + drawing rows + dynamic revision sub-columns"]
  c --> d["4. HOD edits inline: Drawing No / Description / Remarks / Total / Status / revision dates"]
  d --> e["5. '+' on a family header adds an empty revision column (T-n / S-n / R-n)"]
  e --> f["6. Setting a revision's planned date -> auto-create a pmg_scrum_task (source auto_deadline)"]
  f --> g["7. syncDrawingDeadline() recomputes PmgDeliverable.deadline (earliest planned-unissued, else latest issued)"]
  g --> h["8. PMG's Overview / Delivery Plan / Weekly Scrum update from the same rows"]
  d --> i["9. Mark a revision issued -> issuedDate + isActual = true"]
  i --> g
  d --> j["10. 'New section' / rename section / 'Add drawing' under a section"]
  j --> c
```

**Description of flow**

STEP 1–2 — The HOD opens the register. If the department has no scope row
for the project, the register is not shown.
STEP 3 — The register renders as a spreadsheet: full-width renameable
section headers, drawing rows under each, and dynamic revision sub-columns
per family.
STEP 4 — Every cell is inline-editable; each write goes through `req.db`
(RLS-checked) and surfaces any rejection.
STEP 5 — "+" on a family header inserts a new empty revision column.
STEP 6 — Setting a revision's planned date auto-creates a
`pmg_scrum_task` linked to the deliverable
(`source = "auto_deadline"`).
STEP 7 — `syncDrawingDeadline()` recomputes the deliverable's `deadline`
cache.
STEP 8 — PMG's Overview, Delivery Plan and Weekly Scrum read the same rows,
so they update without a separate step.
STEP 9 — Marking a revision issued fills `issuedDate` and sets `isActual`;
the deadline cache recomputes.
STEP 10 — Section create / rename and "Add drawing" restructure the register.

**Alternate & exception flows**
- **A1 — Mechanical banding:** a Utility-band member sees only Utility and
  unbanded rows; the Mechanical HOD sees every band.
- **A2 — Out-of-band project:** a project scoped `Mechanical=[ELV]` shows
  nothing to a Utility member (0 rows on a direct read).
- **E1 — RLS blocks a write** (department out of scope, wrong band): the row
  is not written and the UI shows the rejection (this was the cause of the
  historical "add sheet did nothing" bug, since fixed).

**Business rules**
- **BR-9.4.1** — the deadline column is a denormalised cache, never edited
  directly; it is always the earliest planned-unissued revision, else the
  latest issued.
- **BR-9.4.2** — Architecture = Tender + Schematic + GFC families; every
  other department = GFC only.
- **BR-9.4.3** — the design register is owned by the design department: no
  `pmg_project_access` grant is needed, only `project_dept_in_scope`.

**Data touched:** `pmg_deliverables` (insert / update),
`pmg_drawing_revisions` (insert / update), `pmg_scrum_tasks` (insert),
`audit_logs`.
**Related FRs:** FR-11.4.1 … FR-11.4.20.

#### 9.4.C Revision families & deadline sync

See 9.4.B STEP 6–8.

#### 9.4.D QA-QC inspections log

`pmg_design_inspections`: inspection type, result (Pass / Fail /
Conditional), inspector, date, optional link to a drawing. Project- and
sub-department-scoped.

#### 9.4.E Materials / procurement pipeline

`pmg_design_materials`: material, grade, quantity, unit, supplier, optional
cross-reference to a Procurement vendor, delivery date, status
(Pending / Ordered / In Transit / Delivered).

#### 9.4.F BIM models & design specs (Architecture)

`pmg_design_bim_models` (model no, LOD 200–500, status) and
`pmg_design_specs` (Facade / Interior Finish / Spatial Layout / Landscape,
status, reviewer).

### 9.5 Export

#### 9.5.A Vendor onboarding

**Process flow** — *Figure 9.4*

```mermaid
flowchart TD
  a["1. EXIM generates a registration link for a vendor email"] --> b["2. Vendor opens link, fills company / bank / capability / experience / compliance sections"]
  b --> c["3. Vendor submits -> ExportVendorSubmission"]
  c --> d{"4. EXIM reviews"}
  d -->|request revision + highlighted sections| e["4a. Vendor edits highlighted sections, resubmits -> ExportVendorSubmissionRevision"]
  e --> d
  d -->|reject| RJ(["Rejected · vendor notified"])
  d -->|approve| f["5. Create ExportVendor (vendorId, logistics modes)"]
  f --> g(["Vendor available for inquiry assignment"])
```

**Description of flow**

STEP 1 — EXIM generates a tokenised link for the vendor's email.
STEP 2 — The vendor fills the sectioned form (no login).
STEP 3 — Submit creates an `ExportVendorSubmission`.
STEP 4 — EXIM reviews. To request changes, EXIM highlights specific
sections; the vendor edits only those and resubmits, creating an
`ExportVendorSubmissionRevision` (history preserved). Reject notifies the
vendor and stops.
STEP 5 — Approve creates an `ExportVendor` with a generated `vendorId` and
`logisticsModes`. Terminal.

#### 9.5.B Vendor master data

The list of approved `ExportVendor` rows, filterable by logistics mode.

#### 9.5.C Inquiry forms

**Process flow** — *Figure 9.5*

```mermaid
flowchart TD
  a["1. EXIM creates an inquiry (Ocean / Air / Rail / Road / Customs / Transport / PL-WH RFQ)"] --> b["2. EXIM fills the prefilled sections (A / B / C[/ D])"]
  b --> c["3. EXIM assigns N vendors -> one InquiryVendorAssignment + access token each"]
  c --> d["4. System emails each vendor their tokenised link · sets expiresAt"]
  d --> e["5. Each vendor opens their link, fills the quote sections (D–H / F1 / F2)"]
  e --> f["6. Vendor submits -> InquirySubmission status SUBMITTED"]
  f --> g["7. EXIM opens the Rate Comparison: all submissions side by side"]
  g --> h{"8. EXIM decision per submission"}
  h -->|reject + remarks| RJ["submission REJECTED · vendor notified"]
  h -->|approve one| i["9. Winner APPROVED"]
  i --> j["10. Snapshot inquiry + winning submission -> ApprovedInquiryArchive (immutable)"]
  j --> k(["Inquiry closed · archive is the record of decision"])
```

**Description of flow**

STEP 1–2 — EXIM creates an inquiry of one of the seven form types and fills
the buyer-side sections.
STEP 3 — EXIM assigns vendors; each gets an `InquiryVendorAssignment` with a
unique `accessToken`.
STEP 4 — Each vendor is emailed a tokenised link; `expiresAt` is set.
STEP 5–6 — Each vendor fills their quote sections and submits; the
`InquirySubmission` goes `SUBMITTED`.
STEP 7 — EXIM opens the Rate Comparison view.
STEP 8 — Per submission EXIM may reject with remarks (vendor notified) or
approve one as the winner.
STEP 9–10 — The winner is `APPROVED` and an immutable
`ApprovedInquiryArchive` snapshot of the inquiry and the winning submission
is written.
STEP 11 — The inquiry is closed; the archive is the record of decision.

**Alternate & exception flows**
- **A1 — No submissions by `expiresAt`:** EXIM may extend the assignment or
  close the inquiry unfilled.
- **A2 — Re-inquiry:** EXIM may clone an inquiry to re-run with revised
  requirements.
- **A3 — Delete:** a soft delete (`deletedAt`, `deletionReason`) with an
  audit-log row; archives are never deleted.
- **E1 — Vendor opens an expired link:** read-only, "this inquiry has
  closed".

**Business rules**
- **BR-9.5.1** — a vendor sees only their own assignment and submission,
  never another vendor's quote.
- **BR-9.5.2** — the archive is immutable; corrections after approval
  require a new inquiry.
- **BR-9.5.3** — every state change writes an `InquiryAuditLog` row.

**Data touched:** `export_inquiries`, `inquiry_vendor_assignments`,
`inquiry_submissions`, `approved_inquiry_archives`, `inquiry_audit_logs`.
**Related FRs:** FR-11.5.1 … FR-11.5.25.

#### 9.5.D Submission review & rate comparison / 9.5.E Archive & audit

See 9.5.C STEP 7–11.

### 9.6 Procurement / Vendor Management

Mirrors Export's link-based onboarding for goods-and-services vendors:
`VendorRegistrationRequest` (status machine in `ARCHITECTURE.md` Figure 5.8)
→ review with a correction loop → `Vendor`. Adds escalation contacts, a
blacklist path, and the IT / general asset registers. **Related FRs:**
FR-11.6.1 … FR-11.6.20.

### 9.7 Finance

| Sub-module | Description |
|---|---|
| A. Travel expense analytics ("Finance Dashboard") | company-wide charts over `travel_claims`; now also surfaces PMG projects Finance can see |
| B. Travel claims (data entry) | one row per claim; a filter-responsive numbered analytics strip sits below the search bar |
| C. Project billing | `pmg_billing_collection_*`, planned vs actual per month; editable by Finance |
| D. Project collections | same structure, collection metrics |
| E. Invoice OCR | §8.5 |

**Related FRs:** FR-11.7.1 … FR-11.7.20.

### 9.8 Task Management

A general task system, separate from PMG's scrum board, reached from a
dedicated sidebar item under the PMG dashboard. It has a **master view** (all
tasks the user can see) and a **per-project view** (filtered by
`projectId`), and four synchronised views.

**Actors:** any non-HR employee, System.
**Pre-conditions:** authenticated; not HR (`NOT rls.is_hr()`).
**Trigger:** the user opens `/tasks`, or clicks "+ Add task" in any view.

**Process flow** — *Figure 9.6*

```mermaid
flowchart TD
  a["1. Open /tasks (master) or /tasks?project=1007 (project view)"] --> b["2. Load tasks (RLS-scoped) + directory + my projects + calendar events"]
  b --> c{"3. Pick a view"}
  c --> L["List — grouped by status, expandable subtasks, inline + Add task per group"]
  c --> B["Board — 7 status columns, add-in-column, drag between columns"]
  c --> CAL["Calendar — month grid, task due dots + events, day-hover + -> Task or Event"]
  c --> G["Gantt — bars start..due, today line"]
  L --> d["4. + Add task -> POST /api/tasks {title, status=group, orderKey=last+1000}"]
  B --> d
  CAL --> e["4b. + -> Task (dueDate = day) or Event (opens EventDialog)"]
  G --> d
  d --> f["5. Open the task -> resizable right drawer"]
  f --> g["6. Edit inline: title, status, priority, dates, assignees, project, tags, estimate"]
  g --> h["7. Start timer -> stops my other running timers, inserts an open TaskTimeEntry"]
  h --> i["8. Stop timer -> fills endedAt + durationSeconds"]
  g --> j["9. Add / tick round checklist items · add comments"]
  g --> k["10. Set status COMPLETE -> completedAt = now (clearing it on reopen)"]
  d --> m["11. Every change appends a task_activity row (kind + from/to)"]
  e --> n["12. Calendar event saved -> shows in Calendar; all four views read the same data"]
```

**Description of flow**

STEP 1 — The user opens the master or project-filtered Tasks screen;
`?view=` and `?scope=mine` are URL params.
STEP 2 — The screen loads the RLS-scoped task list, the employee directory
(for the assignee picker, via the bypass client), the user's projects, and
calendar events in view.
STEP 3 — The user picks List / Board / Calendar / Gantt. All four render the
same task set.
STEP 4 — "+ Add task" in a List group or a Board column creates a task with
`status` = that group / column and `orderKey` = last + 1000. In Calendar the
day-hover "+" offers Task (with `dueDate` = that day) or Event.
STEP 5 — Opening a task opens the **resizable right-side drawer** (drag the
left edge to widen; width persisted per `storageKey`).
STEP 6 — The drawer edits every property inline: title (commit on
blur / Enter), status and priority (selects), start / due dates
(DatePickers), assignees (chips + directory-search popover), project, tags
(chips + add), time estimate (minutes).
STEP 7 — "Start" inserts an open `TaskTimeEntry` after stopping any other
running timer the user has; the drawer shows a live 1-second tick.
STEP 8 — "Stop" fills `endedAt` and `durationSeconds`; logged time is shown
against the estimate.
STEP 9 — Checklist items are round-checkbox toggles with add / delete;
comments are appended.
STEP 10 — Setting status to `COMPLETE` stamps `completedAt`; reopening
clears it.
STEP 11 — Every change appends a `task_activity` row
(`created` / `status` / `priority` / `assignee` / `due_date` /
`checklist` / `comment` / `title` / `time`, with `fromValue` / `toValue`).
STEP 12 — A calendar event is a `calendar_events` row (not a task); it
appears in the Calendar view; the four views stay in sync because they read
the same data on each load / mutation.

**Alternate & exception flows**
- **A1 — Subtask:** "+ Add subtask" in the drawer creates a task with
  `parentTaskId`. Deleting the parent cascades.
- **A2 — Drag on Board:** dropping a card in another column patches
  `status`; the activity row records the transition.
- **A3 — Reassign:** `PUT /:id/assignees` replaces the set (delete-not-in +
  upsert); an activity row records it.
- **A4 — Dashboard pull-through:** the employee dashboard's task list is the
  same task set, grouped by status and highlighted by priority / overdue,
  with a "today" section.
- **E1 — HR user:** `POST /api/tasks` is refused (`created_by = empno AND
  NOT is_hr()`); HR does not use the task system.
- **E2 — Task on a project the user loses access to:** it disappears from
  their list on the next load (RLS), unless they are the creator or an
  assignee.
- **E3 — Two timers:** starting a second timer always stops the first;
  there is never more than one open entry per employee.

**Business rules**
- **BR-9.8.1** — a task with no `projectId` is free-standing and visible to
  its creator and assignees only.
- **BR-9.8.2** — `orderKey` is a float; inserting between two tasks uses the
  midpoint, so reordering never renumbers siblings.
- **BR-9.8.3** — all four views are read models over one `tasks` set; there
  is no per-view state to reconcile.
- **BR-9.8.4** — one running timer per employee, enforced on start.

**Data touched:** `tasks`, `task_assignees`, `task_checklist_items`,
`task_comments`, `task_activity`, `task_time_entries`, `calendar_events`,
`calendar_event_attendees`.
**Related FRs:** FR-11.8.1 … FR-11.8.40.

### 9.9 AI Chat & RAG

See §8.4. Chat is scoped to the asker's department: retrieval filters Qdrant
by the department that ingested the document. **Related FRs:**
FR-11.9.1 … FR-11.9.10.

### 9.10 Cross-cutting

| Feature | Description |
|---|---|
| Notifications | `hr_notifications`, one bell in the shell; `dedupeKey` makes scheduled re-runs idempotent; `requiresAction` items surface until acted on |
| Audit logging | `audit_logs`: `action`, `moduleName`, `recordId`, `previousValue` / `newValue`, actor, IP, user-agent |
| Data flags | right-click any entity → "flag": `entityType`, `entityId`, `remark`, `targetDept`; `OPEN` until the target department resolves |
| Global search | project search bar in the PMG sidebar; directory search in the assignee picker |

---

## 10. Use-case diagrams

**Figure 10.1 — PMG**

```mermaid
flowchart LR
  pmg((PMG user))
  pmg --> uc1(Create project + set scope)
  pmg --> uc2(Grant / revoke project access)
  pmg --> uc3(Staff employees onto a project)
  pmg --> uc4(View delivery board)
  pmg --> uc5(Record premortem risk)
  pmg --> uc6(Track billing & collection)
  pmg --> uc7(Edit department scope later)
```

**Figure 10.2 — Design HOD / member**

```mermaid
flowchart LR
  hod((Design HOD))
  mem((Banded member))
  hod --> d1(Open department register)
  hod --> d2(Add drawing / section)
  hod --> d3(Add revision column)
  hod --> d4(Set planned date -> auto scrum task)
  hod --> d5(Mark revision issued)
  hod --> d6(Log QA-QC inspection)
  mem --> d1
  mem --> d5
  mem -. sees only own band .-> d1
```

**Figure 10.3 — Employee (tasks & HRMS)**

```mermaid
flowchart LR
  e((Employee))
  e --> t1["See the my-day dashboard"]
  e --> t2(Create / update task)
  e --> t3(Track time)
  e --> t4(Add calendar event)
  e --> l1(Apply for leave)
  e --> l2(Punch in / out)
  e --> l3(Raise grievance)
  e --> l4(Acknowledge policy)
```

**Figure 10.4 — HR**

```mermaid
flowchart LR
  hr((HR user))
  hr --> h1(Review & approve onboarding)
  hr --> h2(Create Employee + login + role)
  hr --> h3(Issue / revise CTC)
  hr --> h4(Run payroll)
  hr --> h5(Approve leave — HR stage)
  hr --> h6(Upload policy version)
  hr --> h7(Process exit & relieving)
  hr --> h8(Edit policy constants)
```

**Figure 10.5 — EXIM / Procurement**

```mermaid
flowchart LR
  x((EXIM user))
  p((Procurement user))
  x --> x1(Create inquiry)
  x --> x2(Assign vendors + send links)
  x --> x3(Compare rates)
  x --> x4(Approve winner -> archive)
  x --> x5(Onboard export vendor)
  p --> p1(Generate vendor registration link)
  p --> p2(Review submission / request correction)
  p --> p3(Approve -> create Vendor)
  p --> p4(Blacklist vendor)
  p --> p5(Manage assets)
```

---

## 11. Reporting & MIS

| Report | Source | Slices |
|---|---|---|
| Employee "my day" | `tasks` (visible set) | status group, priority, overdue, due-today |
| Task distribution | `tasks` where assignee = me | by project (pie) |
| Committed vs completed | `task_activity` / `tasks` | day / week / month / quarter / 6-month / year (combo bar + line) |
| PMG delivery board | `pmg_deliverables` + `pmg_drawing_revisions` | per project, planned vs issued; "needs attention" |
| Delivery plan | `PmgDeliverable.deadline` | 90-day / 30-day / weekly horizon |
| Billing & collection | `pmg_billing_collection_*` | per project, per metric, per month, planned vs actual |
| Finance dashboard | `travel_claims` + PMG projects | expense type, project, department, period |
| Travel-claims analytics strip | `travel_claims` filtered | count, total, billable split, top project — recomputed on every filter change |
| Rate comparison | `inquiry_submissions` for one inquiry | per vendor, per line item |
| Attendance register | `hr_attendance_records` | per employee, per month; red days; penalties |
| Leave register | `hr_leave_*` | per employee, per type; accrued / used / pending / lapsed |
| Audit log | `audit_logs` | module, action, actor, record, date range |

**NFR-RPT.1** — every chart's axis, legend and label text SHALL use token
text colours and remain legible in both light and dark themes.
**NFR-RPT.2** — filter-responsive analytics SHALL recompute client-side or
via a scoped API call within 300 ms of a filter change on a typical
dataset.

---

## 12. Interfaces

| Interface | Detail |
|---|---|
| Web application | React 19 SPA, responsive; primary and only UI |
| Tokenised forms | candidate onboarding, export inquiry, vendor registration — no login, unguessable token, deadline |
| API | `/api/*` JSON over HTTPS, httpOnly cookie auth, CORS with credentials for the Pages origin |
| Email | outbound only (links, notifications) |
| File download | drawings, invoices, policy PDFs, generated offer / relieving letters via signed storage URLs |
| Native mobile | none in this version |

---

## 13. Technology

### 13.1 Frontend

React 19, React Router, Vite, Tailwind CSS v4, shadcn/ui primitives,
Recharts, lucide icons, a semantic design-token layer enforced by eslint.
Hosted on Cloudflare Pages with per-branch previews.

### 13.2 Backend

Node.js + Express, Prisma 6 ORM, PostgreSQL 17 (Supabase) with Row-Level
Security, Qdrant vector store, Supabase Storage, Python helpers (PyMuPDF for
ingestion, a fitted PCA transform, an OCR / vision service). Containerised,
deployed on Render. Scheduled jobs for leave accrual, notifications,
deadline sync and calendar bonuses.

See `ARCHITECTURE.md` for the full stack, the ADRs, and the infrastructure
constraints.

---

## 14. Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-PERF.1 | A dashboard or list view SHALL render its first meaningful content within 2 s on a typical broadband connection with a representative dataset. |
| NFR-PERF.2 | An inline edit (task field, register cell) SHALL reflect optimistically within 100 ms and confirm or roll back within 1 s. |
| NFR-SEC.1–3 | See `SECURITY-RLS.md` §2, §11. Token expiry honoured; no hash disclosure; login lockout is an open item. |
| NFR-SEC.4 | Every table SHALL have an explicit RLS policy; the `generate.ts --check` gate (rule count == table count) SHALL pass before any deploy that touches RLS. |
| NFR-AVAIL.1 | A failed or slow `prisma migrate deploy` SHALL NOT prevent the API from starting (the `timeout 210 … \|\| echo …; exec node` start command). |
| NFR-AVAIL.2 | A production schema change SHALL be preceded by a `pg_dump -Fc` backup and applied by the documented hand-apply procedure (`RUNBOOK.md` §5). |
| NFR-AUDIT.1 | Every approval, acknowledgement, status change and destructive edit SHALL be attributable to a user and a timestamp. |
| NFR-A11Y.1 | Interactive controls SHALL be keyboard-reachable; colour SHALL never be the only carrier of state (paired with an icon or label). |
| NFR-COMPAT.1 | The SPA SHALL support current Chrome, Edge, Firefox and Safari. |
| NFR-DATA.1 | Versioned records (CTC, policy documents) SHALL never be updated in place; a change inserts a new version and closes the previous one. |
| NFR-RPT.1–2 | Chart text legible in both themes; filter analytics recompute within 300 ms. |

---

## 15. Assumptions, constraints, open questions

### 15.1 Assumptions

- Every user has exactly one department and one role.
- `projectId` (the 4-digit human id) is unique and stable for a project's
  life.
- A candidate's email is unique across submissions.
- Statutory ceilings (PF wage ceiling, ESI threshold) are maintained in
  `hr_policy_config` by HR when government notifications change.

### 15.2 Constraints

- `.env` points at production Supabase; local DB work must use a scratch
  container.
- The Supabase transaction pooler forbids parameterised prepared statements
  for per-request session SQL.
- `ALTER TYPE … ADD VALUE` must be split across two migrations.
- Render's zero-downtime deploy can wedge a migration; non-trivial
  migrations are applied by hand and recorded.
- The app DB role must not have `BYPASSRLS`.

### 15.3 Open questions / backlog (tracked in `docs/reference/rollout-backlog.md`)

| # | Item |
|---|---|
| 1 | Dashboard redesign ("Good morning" + status-grouped task list + charts) — designed, not yet built. |
| 2 | The two dashboard charts — pie (task distribution) and combo bar + line (committed vs completed) — not yet built. |
| 3 | IA restructure — remove "Vendor Master Data" tab from PMG; move "Master Deliverables" + "Vendor Master Data" to the sidebar as PMG sub-items; add a project search bar. |
| 4 | Finance dashboard must render the PMG projects Finance can already see (frontend only). |
| 5 | Travel Claims page — filter-responsive numbered analytics strip below the search bar. |
| 6 | Global modal → `ResizableDrawer` conversion across ~20 files (primitive built, rollout pending). |
| 7 | Onboarding "System Role" field that creates the login `User` from the UI. |
| 8 | Track A UI token/primitive rollout leftovers (ExportDashboard structural, `chat.tsx`, big statutory forms). |
| 9 | `financeController.ts` raw-loop `$executeRaw` + runtime `ALTER TABLE` cleanup. |
| 10 | Design department C14 (inspections), C15 (materials), C16 (demo-code cleanup). |
| 11 | Login lockout after N failed attempts (NFR-SEC.3). |
