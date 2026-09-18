# Global-ERP — Official Documentation: Authoring Guide

**Version:** 1.0 · **Date:** 2026-09-03 · **Owner:** Engineering · **Status:** Living

This guide defines *how* the Global-ERP official documentation set is written:
the house format, the section-by-section method, the "account for every step and
every possibility" discipline, the diagram standards, and the review gates. It is
modelled on the reference SRS supplied by the organization (`SRS LM Phase II Ver III`, a
Government of India Legal-Metrology system) and adapted to a modern
React + Node + Postgres product.

Read this first. Every other document in `docs/official/` follows the rules here.

---

## 1. The document set

| # | Document | File | Audience | Answers |
|---|----------|------|----------|---------|
| 1 | **PRD** — Product Requirements | `PRD.md` | Founders, product, sales | *Why* Global-ERP exists, who it is for, what problems it solves, what "done" means, roadmap, success metrics |
| 2 | **SRS** — Software Requirements Specification | `SRS.md` | Whole team, auditors, new hires | *What* the system does — every module, every actor, every process flow step, every branch and exception, every integration |
| 3 | **FRS** — Functional Requirements Specification | `FRS.md` | Engineers, QA | *Exactly* what each screen/endpoint/field must do — testable statements (`FR-xxx`), acceptance criteria, validation rules, error states |
| 4 | **Architecture & Data Model** | `ARCHITECTURE.md` | Engineers, DevOps | *How* it is built — C4 context/container/component views, the full ERD, the tech stack with rationale, the RLS security model |
| 5 | **API Reference** | `API-REFERENCE.md` | Frontend, integrators | Every HTTP endpoint: method, path, auth, request, response, errors, RLS effect |
| 6 | **Security & RBAC/RLS Specification** | `SECURITY-RLS.md` | Security, auditors | The role model, the Postgres Row-Level-Security design, the policy for every table, the threat model |
| 7 | **Deployment & Operations Runbook** | `RUNBOOK.md` | DevOps, on-call | Build pipeline, environments, the migration + RLS apply procedure, backup/restore, incident playbooks |
| 8 | **Test Plan & Traceability Matrix** | `TEST-PLAN.md` | QA | Test strategy, per-module test cases mapped back to `FR-xxx`, RLS isolation tests, the release checklist |
| 9 | **Glossary** | `GLOSSARY.md` | Everyone | Every domain term, role, acronym, status enum — one definition, used consistently everywhere |

A reader who finishes the PRD + SRS + FRS + Architecture has the **complete blueprint**:
they know why the product exists, what every part does step by step, and how it is built.

---

## 2. House format (from the reference SRS)

The reference SRS has a recognisable shape. We keep the parts that add rigour and
drop the parts that are government-form ceremony.

### Keep

1. **Every document opens with an identity block** — name, document number,
   version, version date, status, owner, change log. Put it at the top, not in a
   header on every page (we are Markdown, not Word).
2. **Numbered sections and sub-sections** (`11`, `11.1`, `11.1.A`). Stable numbers
   so `FR-` items and test cases can cite them forever.
3. **A domain introduction before any software talk.** The reference SRS spends
   four pages on what the Weights & Measures division *is* before mentioning a
   screen. We do the same for the organization: what the company does, how a project runs,
   who the departments are — so the software sections have a place to stand.
4. **Purpose / Scope / Objective / Overview** as distinct short sections. Purpose
   = why we are building it. Scope = the boundary (what is in, what is explicitly
   out). Objective = the concrete list of things being automated. Overview = the
   product name, its advantages, its key benefits.
5. **A "General representation of the system"** — one architecture figure + a
   prose description + a **sequence diagram** showing the primary actors and their
   numbered interactions, then a numbered walk-through of that diagram.
6. **An escalation / hierarchy section** — the org chart *and* the rules that ride
   on it: who can do what, the SLA per role, what happens when an SLA lapses
   (auto-escalate), how a junior reverts to a senior.
7. **Integrations get their own sections** — each with: what it is, why we need
   it, a Process Flow figure, and a numbered "Description of Flow".
8. **Modules are the core.** Each major module → sub-modules (A, B, C). Each
   (sub-)module has: a plain-language description, a Process Flow figure
   reference, and a **"Description of Flow" written as `STEP 1, STEP 2, …`** that
   accounts for *every* branch and exception.
9. **Use-case diagrams** — one per major module, each with a short numbered
   description of the actor↔system interactions.
10. **A reporting / MIS section** — the list of every report the system produces
    and its slice dimensions (daily/weekly/monthly, zone/district/state…).
11. **Explicit technology sections** at the end — front-end stack, back-end stack.

### Drop / adapt

- Per-page Word headers and footers → a single identity block + a footer note.
- "Company Name / Xxxxxxxxx" placeholders → real names (the organization, the actual
  departments).
- Figures as embedded images we cannot diff → **Mermaid diagrams in fenced code
  blocks** (see §5). Every "Figure 1.x" becomes a named Mermaid block.
- Prose-only where a table is clearer → use tables for role×permission,
  status transitions, field validation, SLA matrices.
- Add what the reference lacks: **non-functional requirements**, a **data model**,
  an **API reference**, a **threat model**, and **traceability** from FR → test.

---

## 3. The identity block (paste at the top of every doc)

```markdown
| | |
|---|---|
| **Document** | Software Requirements Specification — Global-ERP |
| **Document ID** | GLOBALERP-SRS |
| **Version** | 1.0 |
| **Version date** | 2026-09-03 |
| **Status** | Draft \| In review \| Approved |
| **Owner** | Engineering |
| **Applies to** | Global-ERP — the organization's internal ERP |

### Change log
| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-09-03 | — | Initial draft |
```

---

## 4. The "Description of Flow" method — account for every step and every possibility

This is the heart of the reference SRS and the part most people do badly. A flow
description is **not** a happy-path summary. It is a numbered list where **every
step is an observable event** and **every decision point spawns its alternative
branches, named**.

### 4.1 Rules

1. **One STEP = one observable action or decision.** "User fills the form and it
   is validated and saved" is three steps, not one.
2. **Name the actor of every step.** `STEP 4 — The reviewing HOD…`, not "then it
   is reviewed".
3. **Every decision point gets its branches inline, as sub-steps or as explicit
   "if… else…" steps.** The reference SRS style:
   - `STEP 9 — System verifies OTP; if correct, the application fee is generated.`
   - `STEP 10 — If the OTP is wrong, the send process repeats; three wrong entries
     terminate the application.`
4. **Enumerate the exceptions that matter to the user or the auditor:**
   - wrong credential N times → lockout / termination
   - SLA timer lapses at a stage → auto-escalate to the next role
   - a reviewer reverts → back to the previous role with a reason
   - a reviewer rejects → notify the applicant with the reason, close the case
   - a payment fails / times out → the reference number is not issued
   - a duplicate is detected → "already registered", no new record
   - an upstream integration is down → the fallback path (offline / manual)
5. **State the notifications.** Every issuance and every rejection sends an SMS +
   email; say so, and say what the recipient must do next (log in to print /
   read the reason).
6. **State the timers.** "Each executive has a defined working timeline; if they
   do not act within it, the system escalates to the next level." Put the actual
   numbers in the SLA matrix and reference it.
7. **State what is persisted.** A reference number, an audit-log row, a status
   change, a document in storage — call it out so the data model and the audit
   trail line up.
8. **End the flow.** The last step is a terminal state: issued & printed,
   rejected & closed, escalated & pending, compounded & disposed.

### 4.2 Template for one module

```markdown
### 11.x <Module name>

<One paragraph: what this module is, who uses it, why it exists, what it
produces. Plain language — a new joiner should understand it.>

**Actors:** <role>, <role>, System
**Pre-conditions:** <what must already be true>
**Trigger:** <what starts the flow — a user action, a cron job, an SLA lapse>

**Process flow** — *Figure 11.x* (Mermaid, below)

```mermaid
flowchart TD
  ...
```

**Description of flow**

STEP 1 — <actor> <does X>.
STEP 2 — <System> <validates Y>; if <condition> then <branch A>, else <branch B>.
STEP 3 — …
STEP n — <terminal state>. Notifications: <who gets what>. Persisted: <what>.

**Alternate & exception flows**
- **A1 — Duplicate:** …
- **A2 — SLA lapse at stage <k>:** the system auto-escalates to <role>; …
- **A3 — Reviewer reverts:** …
- **E1 — Integration unavailable:** …

**Business rules**
- BR-11.x.1 — …
- BR-11.x.2 — …

**Data touched:** `table_a` (insert), `table_b.status` (update), `audit_logs` (insert)
**Related FRs:** FR-11.x.1 … FR-11.x.9
```

Use this template for **every** sub-module. It is verbose on purpose — the whole
point is that no step is left implicit.

---

## 5. Diagram standards

All diagrams are **Mermaid** in fenced ` ```mermaid ` blocks. They render on
GitHub, in the artifact viewer, and in most Markdown tools, and they *diff*.
Never paste a screenshot where a Mermaid diagram will do.

### 5.1 Which diagram for which job

| Purpose | Mermaid type |
|---|---|
| Process / workflow with branches | `flowchart TD` (or `LR` for wide) |
| Actor ↔ system message order over time | `sequenceDiagram` |
| Actor ↔ use-case coverage for a module | `flowchart` with an actor on the left and `(use case)` round nodes, or a simple bullet list under the figure |
| Status lifecycle of an entity | `stateDiagram-v2` |
| Data model | `erDiagram` |
| System context / containers (C4) | `flowchart` styled as C4, or `C4Context` if the renderer supports it |
| Timeline / roadmap | `timeline` or `gantt` |
| Org hierarchy / escalation matrix | `flowchart TD` top-down |

### 5.2 Conventions

- **Name every figure**: a bold caption line `**Figure 11.3 — Employee onboarding flow**`
  directly above the code block, matching the section number.
- **One decision per diamond**, labelled edges `-->|yes|` / `-->|no|`.
- **Terminal nodes** use the stadium shape `([Issued])` / `([Rejected])`.
- **System actions** vs **human actions**: prefix system nodes with `Sys:` or use
  a subgraph `subgraph System`.
- Keep a flowchart to **≤ ~20 nodes**; if it is bigger, split into a parent flow
  + linked sub-flows (exactly how the reference SRS splits online / single-window
  / offline into three figures).
- **Colour is optional and must be theme-safe** — if used, only via classDef with
  neutral fills; never rely on colour to carry meaning.
- Sequence diagrams: number the messages to match the numbered "Description"
  (`A->>B: 1. Request registration`).

### 5.3 Reusable snippets

**Escalation matrix (org + SLA):**

```mermaid
flowchart TD
  C[Controller / Management<br/>SLA: final] --> A[Asst / Deputy / Joint Controller<br/>SLA: 3 working days]
  A --> I[Inspector / Team Leader<br/>SLA: 3 working days]
  I -. revert for guidance .-> A
  A -. revert for guidance .-> C
  I -. SLA lapse: auto-escalate .-> A
  A -. SLA lapse: auto-escalate .-> C
```

**Entity status lifecycle:**

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Submitted: submit
  Submitted --> UnderReview: assigned
  UnderReview --> Approved: approve
  UnderReview --> Rejected: reject (reason)
  UnderReview --> Draft: revert (reason)
  Approved --> [*]
  Rejected --> [*]
```

---

## 6. Requirement IDs and traceability

- **Functional requirements** are numbered `FR-<section>.<seq>` — e.g. `FR-11.1.4`.
  Each is a single testable sentence with a MoSCoW priority.
  > **FR-11.1.4** *(Must)* — When a departmental user submits a registration
  > request, the system SHALL check the employee ID against existing `User`
  > rows and reject with "User already registered" if a match exists.
- **Non-functional requirements** are `NFR-<area>.<seq>` — performance, security,
  availability, accessibility, auditability, browser support.
- **Business rules** are `BR-<section>.<seq>` — policies the flow enforces.
- The **Traceability Matrix** (`TEST-PLAN.md`) has one row per `FR-` linking it to
  its SRS section, its API endpoint(s), its DB table(s), and its test case(s).
  Nothing is "done" until its row is complete and green.

---

## 7. Writing style

- **Plain language.** A new joiner and a non-technical founder must both follow
  it. Define a term once (in the Glossary) then use it consistently — never
  switch between "HOD", "head", "department head" mid-document.
- **Active voice, present tense** for behaviour ("The system sends…"), **SHALL**
  for normative FRs.
- **No marketing adjectives** in the SRS/FRS ("seamless", "powerful",
  "cutting-edge"). Those belong only in the PRD's positioning section, sparingly.
- **No em dashes** in any committed artefact (house rule). Use commas, colons, or
  parentheses.
- **Tables over paragraphs** for anything structured: role×permission,
  field×validation, status×transition, endpoint×auth.
- **One fact, one place.** The role model is defined once in `SECURITY-RLS.md`;
  every other doc links to it. The ERD lives once in `ARCHITECTURE.md`.
- **Cite the code.** Where a rule is enforced by a specific file, name it
  (`rag_backend/prisma/rls/helpers.sql`) so the doc and the system stay in sync.

---

## 8. Section-by-section method for the SRS

| SRS § | What goes in it | Source material in this repo |
|---|---|---|
| 1. Introduction to the organization | What the company does (MEP consulting, design, project management, procurement, export), how a project flows from award to delivery, the departments and their roles | `docs/reference/*`, `CLAUDE.md`, domain knowledge from the team |
| 2. Purpose | Why Global-ERP exists — replace spreadsheets + email + siloed tools with one RBAC-scoped ERP | rollout-backlog, RBAC plan |
| 3. Scope | In: HRMS, PMG, Design, Export, Procurement, Finance, Tasks, AI Chat/RAG. Out (for now): external client portal, mobile native apps, accounting-package integration | — |
| 4. Objective | The concrete automations: onboarding, payroll, leave/attendance, project war-room, drawing registers, vendor onboarding + inquiry comparison, travel claims, billing/collections, task management | route list, module specs |
| 5. Overview | The product name (Global-ERP), deployment shape (Cloudflare Pages + Render + Supabase), advantages, key benefits | `RUNBOOK.md` |
| 6. General representation | C4 context + container diagram; the primary sequence diagram (login → RLS-scoped request → response) | `ARCHITECTURE.md` |
| 7. Escalation matrix | The role model (`JUNIOR / TEAM_LEADER / SENIOR_MANAGER / MANAGEMENT / HR / ADMIN`), the reporting-manager chain, approval SLAs, auto-escalation, revert | `SECURITY-RLS.md`, `rag_backend/prisma/rls/helpers.sql`, `hr_approval_*` tables |
| 8-10. Integrations | Supabase Auth/JWT, Supabase Storage (+ zstd), the RAG pipeline (embeddings → PCA → Qdrant), any Aadhaar/DigiLocker/e-sign if in scope | code + `RUNBOOK.md` |
| 11. Modules | The full module tree (below), each written with the §4.2 template | every `*.routes.ts`, every screen component, the module specs |
| 12. Use-case diagrams | One per major module | derived from §11 |
| 13. Interfaces | Web app (React), no native mobile yet; responsive breakpoints | — |
| 14-15. Technology | Front end: React 19, Vite, Tailwind v4, shadcn/ui, Recharts. Back end: Node/Express, Prisma 6, PostgreSQL 17 (Supabase), Qdrant, Python (PyMuPDF etc.) | `package.json` both sides, Dockerfile |
| 16. NFRs | performance, security, availability, accessibility, audit, browser support | new |
| 17. Assumptions, constraints, open questions | — | new |

### 8.1 The Global-ERP module tree (SRS §11)

```
11.1  Identity & Access Management
      A. Employee onboarding (Employee record + optional login User + role)
      B. Authentication, JWT, refresh, RLS claims
      C. Role & project-access model
11.2  HRMS
      A. Employee master & profile
      B. Salary structure & CTC
      C. Payroll & payslip generation
      D. Leave management (balances, applications, comp-off, approvals)
      E. Attendance (punch in/out, register, org overview, penalties)
      F. Document centre
      G. Grievance / issue management
      H. Exit process (clearance, feedback, IT-asset)
      I. Company policies & acknowledgement
      J. Offer letters
11.3  PMG — Project Management Group (War Room)
      A. Project lifecycle (create, department-scope, edit)
      B. Delivery board / overview (planned vs issued)
      C. Delivery plan (90 / 30 / weekly horizons)
      D. Weekly scrum & Kanban
      E. WWW (What / by When / by Who) action tracker
      F. Backlog & premortem (risk)
      G. Billing & collection tracker
      H. HOD weekly updates & delivery-head remarks
11.4  Design Department
      A. Sub-departments & Mechanical bands
      B. Drawing register (editable spreadsheet, section groups, revisions)
      C. Revision families (Tender / Schematic / GFC) & deadline sync
      D. QA-QC inspections log
      E. Materials / procurement pipeline
      F. BIM models & design specs (Architecture)
11.5  Export
      A. Vendor onboarding (link generation, form, review, revision)
      B. Vendor master data
      C. Inquiry forms (Ocean / Air / Packing-Labelling-Warehouse)
      D. Vendor submission review & rate comparison
      E. Inquiry archive / audit / delete
11.6  Procurement / Vendor Management
      A. Vendor registration & escalation contacts
      B. Vendor master & blacklist
      C. Asset management
11.7  Finance
      A. Travel expense analytics
      B. Travel claims (data entry, filter-responsive KPIs)
      C. Project billing
      D. Project collections
11.8  Task Management
      A. Task model (status, priority, assignees, dates, tags, subtasks)
      B. Views: List, Board, Calendar, Gantt
      C. Checklists, comments, activity feed
      D. Time tracking & estimates
      E. Calendar events
11.9  AI Chat & RAG
      A. Document ingestion (PyMuPDF, chunking, embeddings, PCA, Qdrant)
      B. Retrieval-augmented answering, department-scoped
11.10 Cross-cutting
      A. Notifications
      B. Audit logging
      C. Data flags (right-click flag)
      D. Global search
```

---

## 9. Review gates (Definition of Done for a document)

A document is **Approved** only when:

1. Every section in the house format is present (or explicitly marked "N/A" with a reason).
2. Every module in the tree has the full §4.2 treatment — description, figure, numbered flow, alternate/exception flows, business rules, data touched, related FRs.
3. Every figure is a named Mermaid block that renders.
4. Every `FR-` has a priority and appears in the Traceability Matrix.
5. The Glossary covers every term used.
6. A second engineer has read it end to end and can answer "what happens if X fails" for three randomly chosen flows without opening the code.
7. No em dashes, no marketing language, no "TBD" without an owner and a date.

---

## 10. How to continue this work

Documents are large; write them module by module. Suggested order:

1. `GLOSSARY.md` (small, unblocks everything)
2. `ARCHITECTURE.md` (C4 + ERD + stack + RLS overview) — the technical spine
3. `SECURITY-RLS.md` (role model + every-table policy + threat model)
4. `SRS.md` — framing sections 1-10, then modules in tree order
5. `FRS.md` — grows in lockstep with each SRS module
6. `API-REFERENCE.md` — one pass per `*.routes.ts` file
7. `PRD.md` — can be written any time; needs founder input on positioning + metrics
8. `RUNBOOK.md` — from the Dockerfile, the migration procedure, the backup runbook
9. `TEST-PLAN.md` + Traceability Matrix — last, once FRs are stable

Keep `docs/reference/rollout-backlog.md` as the living task list; the official
docs are the stable blueprint.
