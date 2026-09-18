# Global-ERP - master status matrix

Living tracker. Every feature and task raised across all Global-ERP
sessions, with what is implemented and what is left. Rebuilt 2026-09-03 from
`master-execution-plan.md`, `rollout-backlog.md`, `next-session-prompt.md`,
`hr-modules-plan.md`, `hr-forms-audit`, `design-department-*`, `docs/official/FRS.md`,
git history, and the session transcripts.

Legend: **DONE** shipped to prod - **PROD?** in code, prod state unverified -
**PARTIAL** some of it done - **TODO** not started - **BLOCKED** waiting on the user.

---

## 0. Repository / deployment state (read first)

| # | Item | Status | Detail / what is left |
|---|------|--------|------------------------|
| 0.1 | Git history rewrite (LFS / filter-repo) | DONE | Every pre-rewrite commit hash is dead. |
| 0.1a | Session work shipped to prod (2026-09-04) | DONE | `be90062..1dbf0a9` pushed to `origin/main`; **7** migrations (`20260904120000`..`20260904180000`) + RLS_apply applied to prod Supabase by hand, `_prisma_migrations` recorded, `prisma migrate status` green. Audit `docs/reference/audit-2026-09-03.md` fully closed. Prod backups under `../globalerp-backups/`. Render redeploys from `main` (its `migrate deploy` is now a no-op); if it stalls, Manual Deploy from the dashboard. |
| 0.2 | `feat/project-centric-rbac` merged to `main` | DONE (implicitly) | The force-push put the entire branch body **plus 5 newer UI commits** onto `main`. `origin/feat/project-centric-rbac` (`fd702da`) is stale pre-rewrite history - that is why GitHub shows "nothing to compare". Nothing to merge. All future work goes straight to `main`. |
| 0.3 | Uncatalogued UI-overhaul commits on `main` | PROD? | `3b68957` UI Overhaul (global background, ClickUp task drawer, AI Chat layout, TopNavbar sizing, PMG insights +146 L), `6dcee1e` forgot-password flow, `e29bcf2` clock icons + task-comment upload, `53741c9` PMG type fixes, `be90062` partial sidebar/appshell revert. Not in any plan doc. Touch tasks, theme, PMG, chat - want their own test pass. |
| 0.4 | Stale remote branches | TODO (user) | `origin/aditya` (4 mo), `origin/ui-overhaul` (12 d), `origin/feat/project-centric-rbac` (superseded) can be deleted. |
| 0.5 | Repo hygiene - scratch files | TODO | ~30 one-off scripts tracked in `rag_backend/` root (`scratch_*.ts` x13, `check-*.js`, `patch_*.js`, `fix-migration.*`, `test_*.js`, loose `*_seed.sql`), `Frontend/scratch_update.py`. Keep the flow/smoke tests and `diag_calendar.sql`. |
| 0.6 | Cloudflare Pages / Render build cleanup | TODO (user only) | No API access from here, and pruning production deploys is the user's call. Cloudflare: Pages project -> delete old preview deployments. Render: service -> Settings -> Clear build cache; check log retention. Old preview builds are inert - pruning only frees space. |
| 0.7 | `git gc --prune=now` post-LFS | TODO | After everyone re-clones. `.git` is 63 MB. |
| 0.8 | `pca_model.json` (33.8 MB) in repo | BLOCKED (decision) | `git rm` only if prod gets it another way (volume / download). |

---

## 1. Platform / foundation (Phase 1-2, on prod)

| # | Feature | Status | Left to do |
|---|---------|--------|------------|
| 1.1 | Project-centric RBAC + Postgres RLS, six-role model | DONE | P.3: end-to-end walkthrough that a fresh JUNIOR-in-department gets correct nav + route access. 91 RLS rules == 91 tables invariant holds. |
| 1.2 | RLS deny-all landmine | RISK | Prod audit: 62 tables RLS-on with zero policies. Not a task, a hazard - the calendar 500 (1.4) is likely a symptom. |
| 1.3 | Task management (List/Board/Calendar/Gantt, subtasks, checklists, comments, activity, time tracking, tags, estimates) | DONE | ClickUp-style drawer rework (`3b68957`) needs verification. |
| 1.4 | Calendar events INSERT 500 on prod (`42501`) | BLOCKED (user) | `POST /api/calendar/events` fails for every persona. `diag_calendar.sql` ready. User runs it, we fix per output (likely an AFTER INSERT trigger writing to a deny-all audit table). |
| 1.5 | `minutes=0` time-entry guard | PROD? | Fixed in code (`f8f3f1c`); ships with the next deploy. |
| 1.6 | Clean-aesthetic UI redesign (high-traffic screens) | DONE | Track A leftovers: see 8.x. |
| 1.7 | Official docs set (`docs/official/`) | DONE | Keep SRS/FRS/TEST-PLAN rows updated as modules change. |
| 1.8 | PMG project department-scope (RLS) | DONE + verified prod | - |

---

## 2. Design Department module (Track C)

| # | Feature | Status | Left to do |
|---|---------|--------|------------|
| 2.1 | Drawing Register + 5 sub-departments + Mechanical sub-disciplines | DONE + prod | "Add revision column" UX polish. |
| 2.2 | Editable spreadsheet register, revision sub-cols, section bands, the organization doc-number composer, mark-complete, deadline cache | DONE + prod | - |
| 2.3 | RLS ownership (design dept owns its rows on every project) | DONE + prod | - |
| 2.4 | DesignProjects "items pending" panel | DONE | - |
| 2.5 | C13 DatePicker adoption in remaining `<input type=date>` | PARTIAL | Bundled with each file's Track A pass. |
| 2.6 | **C14** QA-QC Inspections log per sub-dept | DONE (PR #122) | `pmg_design_inspections` table + RLS (cluster 1, PROJECT-scoped) + CRUD routes (`/api/pmg/design/inspections`) + `DesignInspectionsPanel` were built; PR #122 wires the "Inspections" tab into the Architecture / Mechanical / Electrical / Plumbing dashboards (Structural already had it). |
| 2.7 | **C15** Materials procurement pipeline per sub-dept | DONE (PR #122) | Same story - `pmg_design_materials` + RLS + `/api/pmg/design/materials` + `DesignMaterialsPanel`; PR #122 adds the "Materials" tab to the other four dashboards. |
| 2.8 | **C16** Remove orphaned demo code | DONE (PR #124) | Deleted the dead `MasterDeliverablesList` (localStorage demo) import from all 5 design dashboards + the component file. Removed the hardcoded `defaultPmgProjects` list, the `pmg_projects_v3` localStorage read/write, and the dead `editCounts` + `save*Deliverables` functions from the Mechanical / Electrical / Plumbing / Architecture dashboards - all load real projects from `GET /api/pmg/projects` on mount. StructuralDashboard was already clean. -272 lines. |

---

## 3. HR module

### 3a. Recruitment

| # | Feature | Status | Left to do |
|---|---------|--------|------------|
| 3.1 | HR Dashboard (`/hrms/dashboard`) - headcount + charts | DONE + prod | - |
| 3.2 | Interview Tracker - now **role-centric** (`1dbf0a9`): HR opens a role (title/dept/headcount/status), adds candidates to it; each candidate's title/dept inherit from the role. Candidates keep the 3 gated rounds + stage transitions. | DONE + prod | Kanban / board view per role; role-level notes timeline. |
| 3.3 | Interview Application Form (public token page) | DONE (`6210cc2`, `8ff641e`, PR #107) | Structured Education + Employment History rows, Reason for change added. Submissions readable via SubmissionDetailDrawer (has a Download PDF). PR #107 adds a "Download a copy (PDF)" for the candidate on the submitted screen. Declaration checkbox still open. |
| 3.4 | Interview Feedback Form (public token page, 10 criteria) | PARTIAL | HR reads the ratings/recommendation and fills the "HR Use Only" block (`hr_review` JSONB, migration `20260904150000`, `PATCH /api/recruitment/submissions/:id/hr-review`, `HrReviewBlock` in `SubmissionDetailDrawer`). PDF: HR side (SubmissionDetailDrawer) + interviewer side (PR #107, "Download a copy" on submit). Still open: candidate-context card for the interviewer. |
| 3.5 | Forms-log with submission read view | DONE (`8ff641e`) | Rows open a drawer showing the filled formData. `GET /api/recruitment/submissions/:id`. |
| 3.6 | Offer Letter create + output + send email | DONE + prod | - |
| 3.7 | "Extend offer" deep-link from the tracker | DONE (`467abfd`) | Carries name / email / position / department / CTC to the offer form via router state; `OfferLetterForm` takes an `initial` prop. Flow-test of the full offer -> portal -> approve hops still worth adding. |
| 3.8 | Offer -> Start Onboarding wiring | DONE | Creates `OnboardingSubmission`, returns portal URL. |

### 3b. Onboarding / provisioning

| # | Feature | Status | Left to do |
|---|---------|--------|------------|
| 3.9 | Candidate portal + onboarding / ESI / EPF / Nomination forms + review + approve -> Master | DONE + prod | - |
| 3.10 | Company-email + login generation at approval (`{systemRole, loginEmail}`) | DONE + prod | - |
| 3.11 | System Role dropdown in the approve flow | DONE + prod | - |
| 3.12 | Joining-day credential delivery job | DONE + prod | - |

### 3c. Exit process

| # | Feature | Status | Left to do |
|---|---------|--------|------------|
| 3.13 | `ExitCase` umbrella model + `/api/exit/case/*` + migration | DONE + prod | - |
| 3.14 | Exit Checklist (slice) | DONE (`954813c`) | + 3-party approval sign-off. PDF still open (3.22). |
| 3.15 | Handover form (slice) | DONE (`954813c`) | + Location & Remarks on projects, pending-notes, declaration / acceptance / dept-head approval. PDF open. |
| 3.16 | No Dues Clearance (slice) | DONE (`954813c`) | + authorised signatory per dept, N/A + remarks per asset, Office Use Only block, declaration / HR confirmation / 3-head approval. PDF open. |
| 3.17 | Full & Final Settlement (slice) | DONE (`954813c`) | + Total (A) / Deductions (B) / Net (A-B) maths, resignation date, department clearance, prepared/approved-by. Printable statement open (3.22). |
| 3.18 | Exit Interview form | DONE (`251a7e1`, `20260904150000`) | HR side + public token page. `exit_cases.interview_token` / `interview_token_expires_at`, `GET/POST /api/public/exit-interview/:token`, `ExitInterviewPublicPage` at `/exit-interview/:token`. PDF still open (3.22). |
| 3.19 | Legacy exit model cleanup | DONE - UI (`076e83d`) | `ExitFormHrms` / `ExitFeedbackHrms` deleted, nav items dropped, group renamed to Separation. `ExitClearance` / `ExitFeedback` tables + `/api/exit/clearance\|feedback` routes kept pending a check for prod rows to migrate. |

### 3d. IT Asset Issuance

| # | Feature | Status | Left to do |
|---|---------|--------|------------|
| 3.20 | IT Asset Issuance form | PARTIAL | Migration `20260904120000_asset_issuance_form` applied to prod (0.1a). Backend endpoints (`/api/assets/issuance/:empNo`) + `assetIssuanceApi` exist. But the current `ITAssetsHrms` `IssueAssetsSection` is a **simple** name/model/serial/tag form - the full the organization laptop+mobile+T&C+acknowledgement+return capture was retired in F8 and nothing writes `issuanceForm` today. Rebuild that capture (or a dedicated issuance flow) to feed `buildAssetIssuanceDoc` for 3.22. |

### 3e. Cross-cutting HR

| # | Feature | Status | Left to do |
|---|---------|--------|------------|
| 3.21 | Form prefill from the Employee record | DONE (PR #109) | `hooks/useEmployeePrefill.ts` - `toEmployeePrefill()` pure mapper + `useEmployeePrefill()` imperative lookup. `ITAssetsHrms` `IssueAssetsSection` and `ExitProcessPage` both use it. `approveOnboarding` upserts an empty `AssetAssignment` shell for the new EMPNO. Office location stays manual (no Employee column). |
| 3.22 | PDF / print for the HR forms | PARTIAL | Done: exit slices (F12), onboarding ESI/EPF/Nomination (F9), offer letter + agreement, payslip, reimbursement expense sheet, interview application/feedback (HR side + PR #107 candidate side). Left: IT Asset Issuance (needs the full the organization `issuanceForm` capture first - see 3.20; `buildAssetIssuanceDoc` already written, unused). |
| 3.25 | Biometric device management (HR screen) | DONE (PR #104) | `/hrms/attendance/biometric`, HR-only. Devices + health + re-pull roster; device-user classification; unmapped-punch queue; unenrolled staff; reconcile; map-code dialog. Frontend for the #90 endpoints. Biometric go-live (roster import + demo purge) still waits on the DigiSME export. |
| 3.23 | Sidebar IA - forms grouped by lifecycle stage | DONE (`076e83d`, `8ff641e`) | Recruitment: + Interview Applications + Interview Feedback. Separation group with Exit Interview. IT Asset Issuance rebuilt in Employment. Legacy items dropped. |
| 3.24 | Salary/Payroll, Reimbursements, Leave, Attendance, Document Center, Issue Management, Policy Config | DONE + prod | Operational HRMS, not part of this audit. |

---

## 4. Channels (team chat)

| # | Feature | Status | Left to do |
|---|---------|--------|------------|
| 4.1 | Channels: 4 models + RLS + routes, two-pane UI, DMs, 5s poll, `@`/`/` autocomplete, attachments, head-only creation, message 3-dot menu, notification fan-out, toaster | DONE + prod | Real-time transport is polling (SSE/websocket deferred); retention policy undecided; message reactions not built. |

---

## 5. Notifications + Reminders (Block B + C) - the "what happened to this" batch

Original ask (session `edd3d542`, 2026-09-03): "make the notification panel
smarter, better looking, easy to use and functional ... categorised into
mentions, approvals, reminders and more ... every notification item will have
3 dots ... approve/reject ... delete ... mention in chat for further
clarification ... set new reminder ... reminders across any feature or data
point, time bound, certain time/date/frequency ... 5 mins before, a
notification window pops up on the laptop screen."

| # | Feature | Status | Left to do |
|---|---------|--------|------------|
| 5.1 | Notification base (model, service, `GET /api/notifications`, bell, 20s toaster) | DONE + prod | - |
| 5.2 | **B1** Category taxonomy + `?category=` filter | DONE (`ca3aca6`) | `categoryForType()`; every row carries `category`; unread-count returns `byCategory`. |
| 5.3 | **B2** Categorised panel UI | DONE (`9c551c2`) | Right-side drawer, category chips + counts, grouped sections, global + per-category mark-all-read, empty states. |
| 5.4 | **B3** Per-item 3-dot menu | DONE (`9c551c2`, `470415d`) | Open (deep-link), mark read/unread, set reminder, mention in chat, delete (soft `deleted_at`). Generic inline approve/reject shipped: `notificationActions.ts` `registerQuickDecider` registry + `PATCH /notifications/:id/quick-decide`, deciders for leave / comp-off / reimbursement, surfaced as inline Approve/Reject in `/inbox` and the notification popover where `quickDecidable`. New pending types register their own decider. |
| 5.5 | **B4** Toast deep-links | DONE (`9c551c2`) | Shared `notificationLink.ts` maps every `relatedEntityType` to a route; used by panel + toaster + desktop notification. |
| 5.6 | **C1** `Reminder` model + migration + owner-only RLS | DONE (`ca3aca6`) | Migrations `20260904130000` + `20260904140000` (+ RLS_apply), RLS check 92==92. **Not applied to prod.** |
| 5.7 | **C2** CRUD API + snooze + entity filter | DONE (`ca3aca6`) | `/api/reminders` GET/POST/PATCH/DELETE, `/:id/snooze`, `/imminent`. |
| 5.8 | **C3** Shared `ReminderDialog` | DONE (`9c551c2`) | `components/reminders/ReminderDialog.tsx` + `ReminderButton.tsx`. |
| 5.9 | **C4** "Set reminder" bell on rows + detail headers | DONE (`02e285f`, `470415d`, PR #100) | Exit cases, candidates, tasks, projects, travel claims, approval-queue rows, plus (PR #100) leave "My Applications" rows, leave HR "Applications" tab, and Finance Project Collections rows. `notificationLink` resolves Reimbursement / TravelClaim / ProjectBilling / ProjectCollection so fired reminders deep-link. No dedicated "invoice" list screen exists (Invoice OCR still blocked, 7.4). |
| 5.10 | **C5** Minute-granularity worker | DONE (`ca3aca6`) | `reminderWorker.ts`, 60s tick, in-app + email 5 min before, rolls recurring forward / closes one-offs. |
| 5.11 | **C6** Desktop `Notification` API | DONE (`9c551c2`) | Toaster polls `/reminders/imminent`, raises `new Notification()` (click focuses + deep-links) or an in-app toast; "Enable desktop alerts" in the panel header requests permission on demand. |

---

## 6. Icons + typography consistency (Block D)

| # | Feature | Status | Left to do |
|---|---------|--------|------------|
| 6.1 | **D1** Icon audit - standardise lucide, sizes `w-4` / `w-3.5` / `w-5`, no `size=` + `className` mix, write `docs/reference/icon-usage.md` | DONE (PR #119) | Doc written; every `size={N}` prop -> width/height class across 19 files; ActivityTimeline raw `text-*-500` -> tokens. |
| 6.2 | **D2** Typography enforcement | PARTIAL | Most of the app was already swept (`4358de2` HR/Finance, `a6d51af` type-scale tokens, `1c606ef` table scale) - `components/hrms`, `pmg`, `recruitment`, `shell`, `finance` have **zero** ad-hoc `text-xs/sm`. The token layer also remaps `text-sm`->caption, `text-base`->body, `text-lg`->section, so the sizes are already right. Swept the last clean small screens (CTCCalculatorDisplay, FormSubmitHeader, ActivityTimeline, CandidatePortal) in PR #120. Remaining ad-hoc typography lives in (a) the Phase G giants (ExportDashboard, VendorManagementDashboard, chat, AdminDashboard) - do it in their structural pass; (b) the PDF-facsimile forms (export / freight / ESI / EPF / Nomination) - 8.10 defers these; (c) the inline-hex profile screens (EmployeeProfile, AssetProfile, VendorAssetProfile) - need a colour+type pass together, bigger than D2. |

---

## 7. Finance

| # | Feature | Status | Left to do |
|---|---------|--------|------------|
| 7.1 | Finance Dashboard PMG project list | DONE + prod | - |
| 7.2 | Travel Claims analytics strip | DONE + prod | - |
| 7.3 | Project Billing / Collections | DONE + prod | - |
| 7.4 | Invoice OCR | BLOCKED (user) | Schema + routes exist (`/api/finance/invoice/upload`, `/confirm`). Needs an OCR provider + budget. Then: drag-drop + scanning state + verification form. |

---

## 8. UI / Track A leftovers

| # | Item | Status | Left to do |
|---|------|--------|------------|
| 8.1 | Silent refetch across HRMS + tasks screens | DONE | `ExportDashboard` still pending its pass. |
| 8.2 | Login always light, targeted transitions, real placeholders, no black inputs | DONE | - |
| 8.3 | Page never scrolls sideways / tables scroll in place | DONE | - |
| 8.4 | Dash / quote / nbsp sweep of product copy | DONE | Watch new copy. |
| 8.5 | `DialogContent` -> right-side drawer | DONE | Hand-rolled `fixed inset-0` modals in the giants still pending. |
| 8.5a | Right drawers push the main content left (like the Copilot panel) | DONE (PR #106) | `shell/rightPanel.ts` + `RightPanelProvider`: an open drawer reserves its width, `AppShell` pads `<main>` by `reservedWidth + 2px` (transitioned), route container reflows. `DialogContent` drawer mode + `ResizableDrawer` wired. Only >= 1024px; overlay below that and while Copilot is open. The hand-rolled `fixed inset-0` modals in the giants don't push yet (they bypass the shared components) - fold in during their Track A pass. |
| 8.6-8.9 | The four giants - structural passes (Phase G) | PARTIAL | **Typography** swept across all four in PR #125 (`text-xs`->caption, `text-2xl/3xl/xl/lg`->role classes, `font-bold`->`font-semibold`; `text-sm` left - the token layer already maps it to caption size). Raw colour scales were already clean (0 `text-gray-*` etc). **Still open, and QA-gated (needs the app running with real data, not a mechanical pass):** ExportDashboard 27 `<select>` + 6 `<table>` + 4 `fixed inset-0` modals -> Radix `Select`/`Table` + shared drawer; sub-component extraction; the same for Vendor / chat / Admin. |
| 8.10 | Big forms: `OnboardingFormModal`, `PayslipGenerationHrms`, `AssetManagementForm`, vendor + export + freight + statutory forms | TODO | className/JSX only; PDF facsimiles out of scope. |
| 8.11 | Delete the `!important` dark-mode block in `theme.css` | PARTIAL (PR #126) | `RightClickFlag` (the last component still on raw `bg-white` / `slate-*` / `rose-*` / `text-sm`) moved to tokens, so the whole `.dark .bg-gray-* / .text-gray-* / .border-gray-* / .hover:bg-gray-*` and `html:not(.dark) .*-gray-*` compatibility layer is now dead - deleted. `!important` count 12 -> 7. Left (need dark-mode QA on a deploy, no logic value): `.dark { bg + gradient + color !important }` (the dark ambient) and `.dark * { border-color !important }`. |
| 8.12 | Polish primitives + recipe components (StatTile / DataTable / FormRow / SectionCard) | TODO | - |

---

## 9. PMG

| # | Feature | Status | Left to do |
|---|---------|--------|------------|
| 9.1 | War Room: Overview delivery board, Delivery Plan (horizon selector), Weekly Scrum kanban | DONE + prod | - |
| 9.2 | **PMG IA restructure** (FR-11.3.90) | DONE (PR #121) | War Room tab strip already dropped Vendor Master Data + PMG project quick-search (`PmgProjectQuickSearch`) shipped in the #60 batch. PR #121 adds `NavItem.children` + nested `NavPanel` rendering, and "Master Deliverables" (`/pmg/master-deliverables`, real `GET /api/pmg/deliverables` register) + "Vendor Master Data" (`/pmg/vendor-master-data`, `MasterVendorsTable`) as sub-items under PMG Portal. |

---

## 10. Personal dashboard

| # | Feature | Status | Left to do |
|---|---------|--------|------------|
| 10.1 | `MyWork` home section: status-grouped list, due today, by-project pie, committed-vs-completed combo chart | DONE + prod | - |

---

## 11. Hiring pipeline epic (spec: `hiring-pipeline-spec.md`)

Reconciled 2026-09-08 against the code: the epic was built in
`6eee96f` (schema), `02c3c14` (backend), `5d7cbdb` (frontend), `b6b1a8a`
(docs + close-the-loop). Prod migration `20260904150000_hiring_pipeline`
(agreements table, `User.is_ceo`, `OfferLetter` acceptance cols,
`rls.is_ceo()`, `RLS_apply.sql`) applied 2026-09-04 (see 0.1a). Backend:
`hiringPipeline.service.ts`, `hiringPipelineController.ts`,
`publicHiringController.ts`, routes `hiringPipeline.routes.ts` +
`publicHiring.routes.ts`. Frontend: `AgreementsHrms.tsx`,
`OnboardingHrms.tsx` `HiringPipelineStrip`, `RecruitmentTracker.tsx`
`SendOfferDialog`, `hiring/OfferAcceptPage.tsx`,
`hiring/AgreementSignPage.tsx`. `flow-test-hiring.mjs` covers the chain.

| # | Feature | Status | Left to do |
|---|---------|--------|------------|
| 11.1 | Send offer letter -> HR preview -> email to candidate | DONE | `SendOfferDialog` has a form -> preview step; `POST /api/hiring/candidates/:id/send-offer` -> `HiringPipeline.sendOffer` mints `acceptance_token`, emails `/offer/:token`, moves the candidate to stage Offer, audit row. |
| 11.2 | Candidate offer-acceptance page + typed-name e-signature + audit log | DONE | Public `/offer/:token` (`OfferAcceptPage`, CTC annexure + offer-letter PDF, typed name + "I accept"); `acceptOffer` records `accepted_at` / `acceptance_name` / `acceptance_ip`, creates the `OnboardingSubmission`, `AuditLog` "Offer Accepted", notifies HR. |
| 11.3 | Accepted candidates flow into the Onboarding tab | DONE | `GET /api/hiring/pipeline` tags each onboarding row with a stage; `HiringPipelineStrip` in `OnboardingHrms` shows active rows with a "Start onboarding" action (`startOnboarding` emails the portal + ESI/EPF/Nomination links). |
| 11.4 | Onboarding submit -> HR approval -> Agreements tab | DONE | `Agreement` model + `/hrms/agreements` nav item (visible to HR + CEO); "Approve and route to CEO" (`RouteToCeoDialog` -> `createAgreement`, status `HrApproved`, empNo + role captured into `companyData`). |
| 11.5 | CEO role (MANAGEMENT + `is_ceo`), `rls.is_ceo()`, CEO dashboard | DONE (PR #113) | Role + `rls.is_ceo()` + `POST /api/hiring/ceo` + nav gating were already there. PR #113 adds the dashboard: `/ceo-overview` (nav item shown only when `is_ceo`), `GET /api/ceo/overview` (CEO-or-ADMIN) - agreements awaiting the CEO's signature, company headcount (active / on-leave / joined-30d / by department / by type), project roster + drawing totals, open recruitment roles. Signing still happens on the Agreements page. |
| 11.6 | Agreement: HR approve -> CEO sign -> candidate sign -> both signed | DONE | `CeoSignDialog` -> `ceoSign` (`is_ceo` re-checked in the service, status `CeoSigned`, mints `candidateToken`, emails `/agreement/:token`); public `AgreementSignPage` -> `candidateSign` (status `CandidateSigned`). `AgreementsHrms` shows "Signed by both"; agreement PDF via `buildAgreementDoc`. |
| 11.7 | Both signed -> register in Master + create login (join-date gated) | DONE | `AgreementsHrms` `RegisterDialog` on a `CandidateSigned` row calls `approveOnboardingForm` (empNo + systemRole + loginEmail). `approveOnboarding` (`employeeController.ts:340-349`) then flips the agreement to `Completed` + sets `employeeId`, moves the recruitment candidate to `Hired`, creates the login and queues `credentialDelivery.job.ts` (fires on `dateOfJoining`), and runs a biometric reconcile. |
| 11.8 | Onboarding main-area form restyled to match the other HR tabs | PARTIAL (`a6d51af`) | Onboarding page brought onto the design system. One stray `fontFamily: 'Montserrat'` + `text-base font-bold` heading left in `OnboardingFormModal.tsx:838`. |

Also delivered by the same migration/commits (folded from the old Phase
2b list): the Interview Feedback "HR Use Only" block (`hr_review` JSONB +
`PATCH /api/recruitment/submissions/:id/hr-review` + `HrReviewBlock` in
`SubmissionDetailDrawer`) - see 3.4; and the public Exit Interview token
page (`exit_cases.interview_token` + `/exit-interview/:token` +
`ExitInterviewPublicPage`) - see 3.18.

---

## 12. Cross-department task coordination

| # | Feature | Status | Left to do |
|---|---------|--------|------------|
| 12.1 | Any department / sub-department can assign a task to any other | DONE (`03c0962`) | Task RLS was never department-scoped; `/api/tasks/directory` returns every active employee with their department. |
| 12.2 | Users can assign tasks to themselves | DONE (`03c0962`, `52acf7a`) | `task_assignees` INSERT/UPDATE/DELETE policies allow `employee_id = rls.empno()` on any visible task; a `BEFORE UPDATE` trigger on `tasks` keeps a self-added assignee from rewriting title / dates / project (H2). |
| 12.3 | Design department inter-sub-department coordination | DONE (`03c0962`) | Same mechanism; nothing sub-department-specific blocks it. Nicety left: an "Assign to me" button + department grouping in the picker. |

---

## 13. Automatic task creation

| # | Feature | Status | Left to do |
|---|---------|--------|------------|
| 13.1 | Pending action items auto-create a task in the owner's list | DONE (`03c0962`) | `autoTasks.service.ts`. Live kinds: `agreement-sign` (CEO), `approval` (leave/comp-off/reimbursement current-stage approver), `interview-round` (cleared, unscheduled). Event hooks + daily `sweep()`. Assets-to-return / reminders-due left as future kinds. |
| 13.2 | User can still edit deadline + priority; no duplicate tasks per item | DONE (`03c0962`) | Upsert keyed by unique `Task.auto_source`; any edit/complete/assignee-change clears `auto_source` so it is never auto-archived; the row is otherwise a normal task tagged `auto`. |

---

## Typography / UI-size sweep (user-flagged, folded into Phase 3 window)

Onboarding page title and headings are oversized; the Onboarding main-area
form uses Montserrat + ad-hoc `text-base font-bold` unlike the redesigned
tabs. Interview sidebar item + its content want a pass to match the system
theme. This is Block D2 (typography enforcement) applied HR-first.

---

## Count

| Status | Count (approx) |
|--------|----------------|
| DONE | ~64 (hiring pipeline 11.1-11.4/11.6/11.7, feedback HR block 3.4, exit interview page 3.18 folded in on the 2026-09-08 reconcile) |
| PARTIAL | ~2 (3.22 IT-asset PDF needs the form rebuilt; F0.1 table migrations per-screen) |
| TODO | ~9 (Design C14/C15/C16, PMG IA restructure, HR form PDFs, icon+type enforcement, the Track A giants) |
| BLOCKED on the user | 4 (calendar RLS diag, Invoice OCR provider, Cloudflare/Render, pca_model decision) + biometric go-live waits on the DigiSME export |

---

## Progress log

- **Phase 1 done** (`343f5ee`, `026b638`) - matrix saved, 13 dead scratch
  scripts removed.
- **Phase 2 mostly done** (local commits `2f562a5` .. `39c26d3`, not pushed):
  Exit Interview form; Separation rename + legacy screens retired; all four
  exit forms completed against the organization's docs (approvals, arithmetic,
  missing columns); recruitment submissions now readable + Applications /
  Feedback nav; structured education / employment on the application form;
  Extend offer pre-fills the offer letter; real IT Asset Issuance form.
  flow-test-hr-modules.mjs: 32/32.
  **Pending prod migration:** `20260904120000_asset_issuance_form` (one
  nullable JSONB column, RUNBOOK section 5).
- **Phase 3 done** (`ca3aca6`, `9c551c2`, `02e285f`): notification panel
  Block B (categories, drawer, 3-dot menu, deep-links) and reminders Block
  C (model, API, dialog, worker, desktop alerts). flow-test-notifications
  17/17. Remaining: reminder bell on the rest of the row types; true
  inline approve/reject.
- **Phase 2b:** partly delivered.
  - DONE (`6eee96f`, migration `20260904150000`): feedback "HR Use Only"
    block + `hr_review` store; public Exit Interview token page.
  - DONE later: interview application/feedback PDF - candidate side
    (PR #107); shared `useEmployeePrefill` hook + `AssetAssignment` shell
    on approve (PR #109, C4); F0.5 audit-log capture swept across the
    employee-linked mutations (PR #115, C5).
  - STILL OPEN: IT Asset Issuance PDF - needs the full `issuanceForm`
    capture rebuilt first (see 3.20). This is the last Phase C item.
- **Hiring pipeline epic - built** (`6eee96f`, `02c3c14`, `5d7cbdb`,
  `b6b1a8a`; migration `20260904150000` on prod): offer send + preview ->
  public accept + e-sign + audit -> onboarding pipeline strip -> route to
  CEO -> CEO sign -> public candidate sign -> HR "register in master"
  (reuses the approve flow, which closes the loop: agreement -> Completed,
  candidate -> Hired, login + credential-delivery queued). Section 11
  reconciled 2026-09-08. 11.5 CEO dashboard shipped (PR #113), 11.8 heading
  fixed (PR #103) - section 11 now fully DONE. `flow-test-hiring.mjs` exists;
  re-run to confirm the count.
- **UI polish done** (`a6d51af`): global type scale tightened (page-title
  26->21, section 19->17, display 40->32); Onboarding page brought onto
  the design system. Interview area is already on-system (PublicFormShell
  matches Login's brand wordmark).

- **Phase B + C done** (`03c0962`): automatic task creation
  (`autoTasks.service.ts` + daily job + event hooks), cross-department /
  self assignment (`task_assignees` RLS). flow-test-hiring 28/28.
- **Notifications leftovers done** (`470415d`): inline Quick Approve / Quick
  Reject (leave + comp-off), reminder buttons on task/project/travel-claim/
  approval rows, "Mention in chat" pre-address.
- **HR/finance text sweep done** (`4358de2`): ad-hoc `text-xs/sm + bold`
  swapped for typography role classes, no logic change.
- **Reminder-bell wiring finished** (PR #100): `ReminderButton` on leave
  "My Applications" rows, leave HR "Applications" tab, Finance Project
  Collections rows; `notificationLink` deep-links Reimbursement / TravelClaim
  / ProjectBilling / ProjectCollection reminders. Closes matrix 5.9. Phase B
  B1 (calendar 500) still needs the user to run `diag_calendar.sql` on prod.

- **Audit fully closed** (`cb718e0` `81cd08c` `d62d7c2` `52acf7a` `21515bf`
  `b68dddf` `060fbf4` `b70a2ef`): C1 approval-decision race, H1
  unhandled-rejection safety, H2 task structural-edit trigger, H3 idempotent
  auto-task upsert + multi-instance daily-job lock, M1-M4, N1-N7. See
  `audit-2026-09-03.md`. New `flow-test-approval-race.mjs` 11/11.
- **Shipped to prod 2026-09-04**: all of the above pushed to `origin/main` and
  the 7 migrations below applied (see item 0.1a). `prisma migrate status` green.

### Prod migrations - APPLIED 2026-09-04 (RUNBOOK section 5)

1. `20260904120000_asset_issuance_form` - `AssetAssignment.issuance_form` JSONB.
2. `20260904130000_notification_soft_delete` - `hr_notifications.deleted_at`.
3. `20260904140000_reminders` - `reminders` table + `RLS_apply.sql`.
4. `20260904150000_hiring_pipeline` - `Agreement` + `User.is_ceo` +
   `OfferLetter` acceptance cols + `rls.is_ceo()` + `RLS_apply.sql`.
5. `20260904160000_auto_tasks` - `Task.auto_source` / `auto_kind` +
   `task_assignees` self-assign policies + `rls.tasks_restrict_assignee_edits`
   trigger (`RLS_apply.sql`).
6. `20260904170000_job_locks` - `job_locks` table (daily-batch single-run
   guard; RLS deny-all, no erp_app grant) (`RLS_apply.sql`).
7. `20260904180000_recruitment_roles` - `recruitment_roles` table +
   `recruitment_candidates.role_id` FK; backfills one role per distinct
   (positionTitle, department) among existing candidates (`RLS_apply.sql`).

### Prod migrations - APPLIED 2026-09-07 (RUNBOOK section 5)

8. `20260907160000_lock_project_financials` - `rls.project_visible(_, 'Financials')`
   and `rls.project_financial_editable()` narrowed: project billing / collections
   / contract values are now visible only to the PMG + Finance departments, the
   CEO, and senior management (SENIOR_MANAGER / MANAGEMENT). Delivery, department
   heads, staffed members, ADMIN and per-person `Financials` grants lost it.
   `Basic`/`Full` tiers byte-for-byte unchanged (persona matrix verified on prod).
   Idempotent `CREATE OR REPLACE`; backups + rollback script under
   `globalerp-backups/globalerp_full_20260907_222212.dump` /
   `rollback_project_financials_20260907_222212.sql`. PR #61.

---

## Recommended execution order

- **Phase 1 - Repo hygiene + git tidy** - DONE.
- **Phase 2 - HR forms end to end** - mostly DONE, Phase 2b queued (above).
- **Phase 3 - Notifications panel + Reminders** (Block B + C): high value,
  cross-cutting, mostly additive. One migration for the `Reminder` model.
- **Phase 4 - Icons + typography** (Block D): file-group by file-group.
- **Phase 5 - PMG IA restructure, Design C14/C15/C16**.
- **Ongoing / as capacity allows** - Track A giants, `theme.css` cleanup.
- **Blocked** - calendar RLS fix (needs the user to run the diagnostic),
  Invoice OCR (needs a provider + budget).

Each phase: complete one sub-item end to end (code -> `tsc -b` + `vite build`
+ eslint not up -> flow/smoke test where one fits -> commit), before the next.
