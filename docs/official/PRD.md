# Product Requirements Document — Global-ERP

| | |
|---|---|
| **Document** | Product Requirements Document — Global-ERP |
| **Document ID** | GLOBALERP-PRD |
| **Version** | 1.1 |
| **Version date** | 2026-09-10 |
| **Status** | Draft — positioning & metrics sections need product-owner input |
| **Owner** | Product |
| **Applies to** | Global-ERP — the organization's internal ERP |

### Change log
| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-09-03 | — | Initial. Problem, personas, feature set (MoSCoW), success metrics, roadmap, risks. |
| 1.1 | 2026-09-10 | Engineering | Added the recruitment & hiring pipeline to the Must feature set. |

---

## 1. Problem statement

The organization runs a project-based engineering business on a patchwork of
spreadsheets, shared drives and email threads. The concrete pains:

1. **No single source of project truth.** Each design discipline keeps its
   own drawing register; PMG rebuilds a status picture by hand every week;
   Finance chases numbers separately. The three never quite agree.
2. **Access is "whoever has the file".** There is no way to say "this
   person sees only their projects" and have it hold. Salary data, project
   financials and client information sit in files anyone with the link can
   open.
3. **Repetitive manual work.** Onboarding is re-keyed from a form into a
   sheet into a payroll calculator. Leave balances are tracked by hand.
   Scrum tasks are copied from deadline lists. Invoice figures are typed
   from PDFs.
4. **No audit trail.** "Who approved this leave?", "which CTC did we offer?",
   "who changed the deadline?" have no reliable answer.
5. **Every person has to assemble their own to-do list** from email, chat
   and memory.

The cost is slow weekly reporting, delivery surprises, rework, and a
compliance exposure around who can see what.

## 2. Vision

**One role-secured system where every function of the business runs against
one database, every person sees exactly their slice, and the weekly picture
builds itself.**

A junior engineer opens Global-ERP and sees their projects, their drawings,
their tasks for today. A department head sees every project and approves
their team's leave. PMG sees a delivery board that is always current because
it is computed from the same rows the disciplines edit. Finance sees every
project's money in one view. HR runs onboarding-to-payslip without
re-keying. And the database itself refuses to hand anyone a row they should
not have.

## 3. Goals & non-goals

### 3.1 Goals

| # | Goal |
|---|---|
| G1 | Replace the project-status spreadsheet with a live, derived delivery board. |
| G2 | Enforce project-centric access at the database, not just the UI. |
| G3 | Automate onboarding → employee record → login → payroll. |
| G4 | Automate leave accrual, attendance penalties and deadline-driven scrum tasks. |
| G5 | Give every employee a "today" dashboard and a full task system with time tracking. |
| G6 | Make vendor RFQ and onboarding a secure, auditable link-based flow with rate comparison. |
| G7 | Capture invoice data by OCR into project financial records. |
| G8 | Keep an attributable audit trail for approvals, edits and acknowledgements. |

### 3.2 Non-goals (this version)

- A client-facing portal.
- Native mobile apps.
- Integrating an external accounting package.
- Transmitting statutory filings (ESI / EPF) — Global-ERP produces facsimiles.
- Government identity integrations.

## 4. Personas

| Persona | Role in Global-ERP | Primary goals | Biggest current pain |
|---|---|---|---|
| **Isha — Junior design engineer** | `JUNIOR`, `dept-mechanical` (ELV band) | see her projects and drawings, know today's tasks, log her time | rebuilds her to-do list every morning from three chat threads; can't tell which drawing revision is next |
| **Rohan — Structural HOD** | `TEAM_LEADER`, `dept-structural` | see all projects, keep the register current, approve his team's leave, file the weekly update | the weekly update is copy-paste from five places; leave approvals arrive by email |
| **Priya — PMG lead** | `dept-pmg` | open projects, set discipline scope, staff people, watch planned-vs-issued, track billing | Monday is spent chasing five disciplines for status; scope creep is invisible until a bill is queried |
| **Sunil — HR manager** | `HR`, `dept-hr` | onboard people fast, run payroll, keep policy constants current, hold an audit trail | onboarding is re-keyed three times; a CTC change means editing formulas by hand |
| **Meera — Finance analyst** | `dept-fin` | see every project's money, enter travel claims fast, capture invoices | project financials live in PMG's sheets she can't see; invoice figures are typed by hand |
| **Arjun — EXIM executive** | `dept-export` | send an RFQ to several vendors, compare quotes, keep a record of the decision | quotes arrive as email attachments in different formats; no record of why a vendor was picked |
| **Deepa — Admin / Management** | `ADMIN` / `MANAGEMENT` | manage users and roles, see the audit log, final approval override | no console; role changes are database edits |

## 5. User journeys (headline)

**Figure 5.1 — Isha's morning**

```mermaid
flowchart LR
  a[Open Global-ERP] --> b["'Good morning Isha' + task list grouped by status"]
  b --> c["'Today' section: 2 tasks due, 1 overdue (red)"]
  c --> d[Open the overdue task drawer]
  d --> e[Start timer · tick 2 checklist items]
  e --> f[Switch to her Mechanical/ELV register · mark R2 issued]
  f --> g[PMG's board updates automatically]
```

**Figure 5.2 — Priya opens a project**

```mermaid
flowchart LR
  a[Create Project 1042] --> b[Uncheck 'Electrical' · Mechanical = ELV + FireFighting only]
  b --> c[Staff 6 engineers]
  c --> d[Grant Finance-level access to Meera]
  d --> e[Disciplines build their registers · out-of-scope columns greyed]
  e --> f[Overview board shows planned vs issued from day one]
```

## 6. Feature set (MoSCoW)

### Must

| Feature | Notes |
|---|---|
| Login + JWT sessions + RLS claim injection | the security spine |
| Role model (Junior / Team Leader / Senior Manager / Management / HR / Admin) | six onboarding roles |
| Project-centric access (assignment / grant / department scope) enforced by RLS | G2 |
| PMG project lifecycle + department scope (Mechanical bands) | G1 |
| Design drawing registers (5) + revisions + deadline sync | G1 |
| PMG delivery board / plan / scrum / WWW / premortem / billing | G1 |
| HRMS: onboarding, employee master, CTC, payroll, leave, attendance, grievance, policies, exit | G3, G4 |
| Recruitment & hiring pipeline: roles + JD requests, candidates + interview application, variable interview rounds + feedback forms, offer letter with salary structure, e-signature acceptance, agreement + CEO sign, hand-off to onboarding | G3 |
| Approval engine (Manager → HR → Management-override) with SLAs | G4 |
| Task management: List / Board / Calendar / Gantt, subtasks, checklists, comments, activity | G5 |
| Task time tracking + estimates + tags | G5 |
| Calendar events synced across views | G5 |
| Export inquiries + vendor onboarding + rate comparison + archive | G6 |
| Procurement vendor registration + escalation contacts + blacklist + assets | G6 |
| Finance travel claims + project billing/collections | — |
| Audit logging, notifications, data flags | G8 |
| AI chat over company documents, department-scoped | — |

### Should

| Feature | Notes |
|---|---|
| Onboarding "System Role" field that creates the login from the UI | backlog |
| Dashboard redesign: "Good morning" + status-grouped task list + "today" | backlog |
| Dashboard charts: task distribution (pie) + committed vs completed (combo) | backlog |
| Finance dashboard shows PMG projects | frontend only; RLS ready |
| Travel Claims filter-responsive analytics strip | backlog |
| Invoice OCR pipeline | backlog |
| IA: Master Deliverables + Vendor Master Data as PMG sidebar sub-items + project search | backlog |
| Global modal → ResizableDrawer conversion | primitive built |
| Design QA-QC inspections (C14) + materials pipeline (C15) | backlog |

### Could

| Feature | Notes |
|---|---|
| Architecture BIM model + design spec registers | schema exists |
| Inquiry cloning / re-inquiry | — |
| Learned dashboard personalisation | — |

### Won't (this version)

Client portal · native mobile · accounting integration · statutory e-filing
· Aadhaar/DigiLocker/e-Sign · login lockout (tracked as NFR-SEC.3).

## 7. Success metrics

> These targets need product-owner confirmation; the instrumentation points
> are listed so they can be measured from day one.

| Metric | Baseline (today) | Target | Source |
|---|---|---|---|
| Time to produce the PMG weekly status | ~half a day, manual | < 5 min, self-serve | PMG self-report |
| Onboarding re-keys | 3 (form → sheet → payroll) | 0 | process audit |
| Cross-project data exposure incidents | not measured | 0 | RLS isolation test suite green each release |
| Employees using the task board weekly | 0 | > 70% of non-HR staff | `task_activity` distinct actors / week |
| Invoice entries captured by OCR (vs hand-keyed) | 0% | > 60% | `ProjectFinanceRecord.extractedMetadata` present |
| Leave approvals breaching SLA | not measured | < 10% | `hr_approval_steps` timing |
| "Why is my leave balance X" tickets to HR | recurring | near zero | `hr_leave_accrual_logs` self-serve |
| Median dashboard first-content time | n/a | < 2 s | front-end timing (NFR-PERF.1) |

## 8. Roadmap

**Figure 8.1**

```mermaid
timeline
  title Global-ERP delivery
  Phase 1 (done) : Auth + RLS spine : HRMS foundation : PMG War Room : Design registers : Export + Procurement + Finance base : AI chat
  Phase 2 (done) : Project-centric RBAC rollout : Six-role model : Department scope (Mechanical bands) : Task management (List/Board/Calendar/Gantt) : Time tracking + tags + calendar events : Clean-aesthetic UI redesign
  Phase 3 (in progress) : Dashboard redesign + charts : Onboarding role field : Finance dashboard shows PMG projects : Travel-claims analytics strip : IA restructure (PMG sidebar) : Invoice OCR
  Phase 4 (next) : Global modal -> ResizableDrawer : Design QA-QC (C14) + materials (C15) : Track A UI leftovers (chat.tsx, big forms) : financeController raw-SQL cleanup : Login lockout
  Phase 5 (later) : Architecture BIM/spec registers : Inquiry cloning : Dashboard personalisation
```

## 9. Risk register

| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | An RLS policy gap leaks cross-project data | Medium | High | `generate.ts --check` gate (rule==table count); `SECURITY DEFINER` helpers for cross-referencing policies; per-release isolation test suite (`TEST-PLAN.md` §7); 62 policy-less tables being closed cluster by cluster |
| R2 | Supabase pooler prepared-statement bug crashes pooled connections | Medium | High | simple-protocol `$executeRawUnsafe` for session SQL; `?pgbouncer=true` forced; two remaining offenders in `financeController.ts` tracked |
| R3 | A production migration wedges Render's deploy loop | Medium | Medium | `timeout 210 … \|\| echo …; exec node` start command; non-trivial migrations applied by hand with a `pg_dump` backup and recorded in `_prisma_migrations` |
| R4 | `.env` points at prod; a dev mistake mutates production data | Medium | High | documented scratch-container workflow; `prisma db push` against `:55432`; client build guard throws under vitest with a Supabase `DATABASE_URL` |
| R5 | The design register's deadline cache drifts from the revisions | Low | Medium | `syncDrawingDeadline()` recomputes on every revision write; a periodic reconciliation job can be added |
| R6 | Adoption stalls because the old spreadsheets still work | Medium | High | make the derived board demonstrably faster than the manual one; retire the sheets per department once the register is populated |
| R7 | OCR misreads an invoice and a wrong figure is saved | Medium | Medium | mandatory human verification step; `extractedMetadata` keeps the raw response for dispute; the record is editable |
| R8 | Role model confusion (`EMPLOYEE` vs `JUNIOR`) | Low | Low | `EMPLOYEE` treated identically to `JUNIOR` everywhere; never offered in the UI; documented in `GLOSSARY.md` |
| R9 | Git LFS not pulled on a fresh clone → PCA model is a 133-byte pointer | Low | Low | `RUNBOOK.md` clone steps include `git lfs pull`; `PCA_ENABLED` can be turned off |

## 10. Business case (outline — needs product-owner input)

- **Build vs buy:** an off-the-shelf ERP would not model the organization's
  discipline-scoped drawing registers or the Mechanical band structure
  without heavy customisation, and would not give database-enforced
  project-centric RLS. The bespoke build keeps the data model exactly the
  shape of the business.
- **Cost drivers:** managed Postgres + storage (Supabase), a small API host
  (Render), static hosting (Cloudflare Pages, near-zero), an LLM/embeddings
  budget for AI chat, an OCR budget for invoice capture.
- **Return:** the recovered half-day-per-week of PMG reporting, eliminated
  onboarding re-keys, and the compliance value of an enforced access model
  and an audit trail.

*(Fill in headcount, licence costs and a payback period with the product
owner.)*

## 11. Open decisions

| # | Decision needed | Owner |
|---|---|---|
| 1 | Confirm the success-metric targets in §7 | Product owner |
| 2 | Login-lockout policy (attempts, window, unlock path) | Product owner + Security |
| 3 | OCR provider and budget for invoice capture | Product owner |
| 4 | Whether the dashboard "committed vs completed" chart is per-person, per-team or both | Product owner |
| 5 | Retirement plan for the legacy spreadsheets per department | Product owner + department heads |
| 6 | Positioning / naming for an eventual external rollout (if ever) | Product owner |
