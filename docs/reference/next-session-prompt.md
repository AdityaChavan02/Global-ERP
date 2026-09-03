# Continuation prompt - Global-ERP (next session)

Copy everything below the line into a new session. Self-contained.

---

You are picking up **Global-ERP**, the internal ERP for [Company Name].
Repo: `C:\Users\Aditya\Desktop\globalerp`. Windows, PowerShell primary shell,
Bash tool also available.

- Frontend: React 18 + Vite + TS + Tailwind + shadcn/ui, in `Frontend/`.
- Backend: Node + Express + TS + Prisma, in `rag_backend/`.
- DB: Postgres on Supabase (prod). Deploy: Render (API) + Cloudflare Pages (web).
- Working branch: **`main`** (the user merged everything; work directly on main).
  ~32 commits ahead of `origin/main`, all **local and unpushed**.
- `origin/feat/project-centric-rbac` / `origin/ui-overhaul` / `origin/aditya`
  are stale - user may delete them.

Read first, in order:
1. `docs/reference/globalerp-status-matrix.md` - the living tracker.
2. `docs/reference/hiring-pipeline-spec.md` - the epic being built now.
3. `docs/reference/hr-forms-audit` (the HTML in the user's files, or the
   commits) and `docs/reference/hr-modules-plan.md`.
4. `docs/official/RUNBOOK.md` section 5 (prod schema-change procedure).

## 1. STANDING RULES (never break)

1. **No em/en dashes, minus, non-breaking/soft hyphens, ellipsis char, curly
   quotes, nbsp** anywhere - commits, code, UI copy, emails, PDFs, docs.
   Plain ASCII (`-`, `...`, `'`, `"`). Grep before any commit touching copy:
   `[\x{2013}\x{2014}\x{2212}\x{2011}\x{00AD}\x{2026}\x{2018}\x{2019}\x{201C}\x{201D}\x{00A0}]`
   over `Frontend/src` and `rag_backend/src`.
2. No AI-sounding phrasing in product copy or commits.
3. **No `Co-Authored-By` trailers** unless the harness explicitly instructs it.
4. `rag_backend/.env` is PROD. Never `prisma migrate` / `db push` / seed against
   it. Local DB = scratch container `localhost:55432`, db `hrms_test`,
   `postgres:test`, `erp_app` NOLOGIN role, `rls` schema. Use
   `prisma db push --accept-data-loss` (there is a stray `rls_demo` table it
   wants to drop - fine on scratch). `migrate deploy` is broken from zero there.
5. **Frontend gates before every commit touching `Frontend/`**: `cd Frontend &&
   npx tsc -b` exit 0; `npx vite build` prints "built"; `npx eslint <files>`
   error count must not increase vs `git show be90062:<file>` piped through
   `eslint --stdin --stdin-filename`. New files must add zero `any` and zero
   `setState`-in-effect (derive loading from `state === null`, only setState in
   `.then` callbacks). Pre-existing findings in touched files are not yours.
6. UI-redesign / primitive work is className + JSX only, never logic.
7. Prod schema changes follow RUNBOOK section 5. You hand the user
   `migration.sql` + `RLS_apply.sql` + a PowerShell block; they apply + record
   the `_prisma_migrations` row with the git-blob sha256 of `migration.sql`
   (`git show HEAD:<path> | sha256sum`).
8. After ANY edit to `rag_backend/prisma/rls/config.ts` or
   `prisma/rls/helpers.sql`: `npx tsx prisma/rls/generate.ts` then `--check`
   (must report "rules == schema tables", currently **93 == 93**). Review
   `git diff prisma/rls/generated/`.
9. `git push --force` is blocked for you. Hand the user every `git push`.
10. Commit bug fixes found mid-feature separately and immediately.

## 2. DESIGN SYSTEM (unchanged; type scale was tightened this session)

Tokens in `Frontend/src/styles/theme.css` + `aesthetic.css`. Never hardcode hex.
- Brand `--primary #010073`. Neutrals `--background #f6f7f9` / `--card #fff` /
  `--border #ccd2dc` / `--muted-foreground #52596a`. Semantic `--good #1b7f5c`
  / `--warn #9a6b00` / `--crit #b4232a` (+ `-soft`). Charts `--chart-1..6`.
- Radius `rounded-field` / `rounded-card` / `rounded-pill`.
- Typography classes: `text-display / -page-title / -section / -body / -label /
  -caption / -overline / -metric`. Use these, not `text-sm font-semibold`.
  (This session shrank `--fs-page-title` to ~21px max, `-section` to ~17,
  `-display` to ~32 - do not re-inflate.)
- Login + every pre-auth / public token page is always light
  (`useForceLightTheme()`, via `recruitment/PublicFormShell.tsx`).
- Drawers over centre modals: `DialogContent` defaults right-side; pass
  `centered` only for small confirmations. `ui/resizable-drawer.tsx` for wide.
- Tables never overflow the page; scroll inside their own `overflow-x-auto`.

## 3. CODE CONVENTIONS

- RLS-bound client is `req.db` via `attachRlsDb`; falls back to bypass `prisma`
  when `RLS_DATABASE_URL` unset (that is how flow tests run; RLS verified
  separately in psql `SET ROLE erp_app`). `const db = (req) => (req.db as
  typeof prisma | undefined) ?? prisma;` for groupBy/aggregate helpers.
- Every snake_case column needs `@map`. Loosely-coupled models use a plain id
  string, no FK (recruitment / reminders / agreements do this).
- Public token pages: bypass `prisma`, matched on an opaque token, same as the
  recruitment / vendor token forms.
- Emails: `sendEmail({ to, subject, html, department })` in
  `src/services/mailService.ts`. Links use `req.get("origin") || CLIENT_URL`.
- Six-role model: JUNIOR / TEAM_LEADER / SENIOR_MANAGER / MANAGEMENT / HR /
  ADMIN. `rls.is_hr()` = role HR AND `department_id = 'dept-hr'`.
  **CEO = a MANAGEMENT user with `User.is_ceo = true`**; `rls.is_ceo()` is a
  DB lookup helper (no JWT claim). `POST /api/hiring/ceo` (ADMIN) sets it.

## 4. FLOW TESTS (the test harness)

`rag_backend/prisma/seed-flow-test.ts` seeds the scratch DB idempotently
(departments, `flow.hr@ / flow.eng@ / flow.ceo@test.local` pw `test1234`,
Employee rows, 4 notifications, cleans prior-run artefacts).

```
cd rag_backend
$env:DATABASE_URL="postgresql://postgres:test@localhost:55432/hrms_test"; $env:DIRECT_URL=$env:DATABASE_URL
npx tsx prisma/seed-flow-test.ts
# start the backend against scratch (RLS_DATABASE_URL empty -> req.db = bypass):
$env:PORT="5099"; $env:JWT_SECRET=((Select-String -Path .env -Pattern '^JWT_SECRET=').Line -replace '^JWT_SECRET=','' -replace '"',''); npx tsx src/server.ts
# then in another shell:
node flow-test-hr-modules.mjs      # last: 32/32
node flow-test-notifications.mjs   # last: 17/17
node flow-test-hiring.mjs          # last: 28/28
```
There is a bash helper at
`<scratchpad>/start-flow-server.sh` from the last session; or just set the
env vars. Kill stale servers with PowerShell
`Get-CimInstance Win32_Process -Filter "Name='node.exe'" | ? { $_.CommandLine -like '*src/server.ts*' } | % { Stop-Process $_.ProcessId -Force }`.
`npx prisma generate` fails with EPERM while a server holds the query-engine
DLL - kill servers first.

## 5. WHAT WAS DONE THIS SESSION (32 unpushed commits on main, `be90062..HEAD`)

**Phase 1** (`343f5ee`, `026b638`): status matrix; removed 13 dead `scratch_*`.

**HR forms** (Phase 2):
- `251a7e1` Exit Interview form (ExitProcessPage `exitInterview` slice branch
  + `/hrms/exit/interview`).
- `076e83d` "Exit Process" group -> "Separation"; deleted `ExitFormHrms` +
  `ExitFeedbackHrms` (broken always-succeeds fetches); dropped the two legacy
  nav items.
- `954813c` completed all 4 exit forms vs the COMPANY docs: shared
  `ApprovalRows` sign-off block, F&F A/B/net maths, No Dues N/A + signatory
  columns, Handover Location/Remarks/notes. Checklist slice shape is now
  `{ items, approvals }` (bare array still read as legacy).
- `8ff641e` `GET /api/recruitment/submissions/:id` + `SubmissionDetailDrawer`
  (renders formData); Interview Applications / Feedback nav items ->
  `/hrms/recruitment/applications|feedback`.
- `6210cc2` structured Education + Employment History rows on the application
  form (`educationRows[]` / `employmentRows[]`), "Reason for change".
- `467abfd` (superseded) - offer prefill; now replaced by the Send-offer
  dialog in `5d7cbdb`.
- `39c26d3` real IT Asset Issuance form (`ITAssetFormHrms` rebuilt;
  `AssetAssignment.issuance_form` JSON; HR-only `GET/PUT /api/assets/issuance/:empNo`).
- `0bd7a33` `utils/exitFormDocs.ts` - printable COMPANY PDFs for all the exit
  forms + IT asset + interview submissions; `ui/download-pdf-button.tsx`.

**Notifications + Reminders** (Phase 3):
- `ca3aca6` backend: `categoryForType()` (mentions/approvals/reminders/tasks/
  system), `?category=`, unread `byCategory`, soft delete (`deleted_at`),
  `POST /notifications/read-all`. `Reminder` model + owner-only RLS +
  `/api/reminders` CRUD + `/snooze` + `/imminent`. `jobs/reminderWorker.ts`
  (60s tick -> in-app + email 5 min before, rolls recurring / closes one-offs;
  wired in `server.ts`).
- `9c551c2` frontend: `NotificationBell` is now a right-side drawer with
  category chips + counts + grouped sections + mark-all-read + a per-row 3-dot
  menu (open / read-unread / set reminder / mention in chat / delete).
  `reminders/ReminderDialog.tsx` + `ReminderButton.tsx`;
  `utils/notificationLink.ts` (entity -> route); `NotificationToaster` also
  polls `/reminders/imminent` and raises a native desktop `Notification`
  ("Enable desktop alerts" asks on demand).
- `02e285f` `ReminderButton` on exit cases + candidates.
- Inline approve/reject is "Open to approve" (deep-link) - true inline decide
  needs a generic decide endpoint with per-type side effects; NOT built.

**Hiring pipeline epic** (`6eee96f` schema, `02c3c14` backend, `5d7cbdb` frontend):
- Schema: `Agreement` model, `User.is_ceo` + `rls.is_ceo()`, `OfferLetter`
  acceptance columns, `ExitCase.interview_token`,
  `RecruitmentFormSubmission.hr_review`.
- Backend: `POST /api/hiring/candidates/:id/send-offer` (creates OfferLetter +
  token + emails), `GET/POST /api/public/offer/:token[/accept]`,
  `GET /api/hiring/pipeline` (stage-tagged onboarding rows),
  `POST /api/hiring/onboarding/:id/start` (emails the package),
  `POST /api/hiring/agreements` (HR routes to CEO, carries empNo/role intent in
  `companyData`), `POST /api/hiring/agreements/:id/ceo-sign` (CEO only),
  `GET/POST /api/public/agreement/:token[/sign]`,
  `PATCH /api/recruitment/submissions/:id/hr-review`,
  `POST /api/exit/case/:empNo/interview-token`,
  `GET/POST /api/public/exit-interview/:token`.
- Frontend: `RecruitmentTracker` "Send offer letter" dialog (CTC / joining /
  designation -> preview -> send). Public pages `/offer/:token`,
  `/agreement/:token`, `/exit-interview/:token`. `hrms/AgreementsHrms.tsx`
  (`/hrms/agreements`, HR + CEO) - agreement table, CEO Sign dialog, "Register
  in master" (calls the existing `approveOnboarding` with the stored intent).
  `OnboardingHrms` Hiring-pipeline strip (Start onboarding / Approve and route
  to CEO). `SubmissionDetailDrawer` feedback "HR use only" block.
  `auth.ts` `is_ceo` + `isCeo()`.

**Auto-tasks + self-assign + inline decide** (`03c0962`, `470415d`, `4358de2`):
- `03c0962` `services/autoTasks.service.ts` + `jobs/autoTasks.job.ts`: pending
  items (CEO agreement-sign, current-stage approver of a leave/comp-off/
  reimbursement, unscheduled interview round) upsert a real task keyed by an
  opaque `Task.auto_source` (unique); editing/completing clears it; resolved
  items archive the pristine task. Event hooks on `approvalWorkflow.service`,
  `hiringPipeline.service`, `recruitmentController` + daily `sweep()`.
  `task_assignees` RLS widened so a user can add/remove themselves on any
  visible task (migration `20260904160000_auto_tasks` +RLS_apply). A
  `BEFORE UPDATE` trigger on `tasks` (`52acf7a`) then stops a self-added
  assignee from rewriting structural fields (title / dates / project).
  flow-test-hiring now 28/28 (2 auto-task assertions).
- `470415d` notification panel: Quick Approve / Quick Reject in the 3-dot
  (`PATCH /notifications/:id/quick-decide`, single-call types only);
  "Mention in chat" pre-addresses the composer; `comp_off_work_pending` /
  `reimbursement_approval_pending` -> approvals category. `ReminderButton`
  added to task / project / travel-claim / approval-queue rows.
- `4358de2` `style(hrms)`: mechanical text-xs/sm+bold -> role-class sweep
  across the HR + finance screens.

**Pending prod migrations** (5 folders, additive/guarded, one bundle, RUNBOOK 5):
`20260904120000_asset_issuance_form`, `20260904130000_notification_soft_delete`,
`20260904140000_reminders` (+RLS_apply), `20260904150000_hiring_pipeline`
(+RLS_apply with `rls.is_ceo()` + agreements policies),
`20260904160000_auto_tasks` (+RLS_apply: task_assignees self-assign policies +
the tasks structural-edit trigger).

## 6. IMMEDIATE FIRST STEPS

1. `git log --oneline be90062..HEAD` - confirm the 32 commits, tree clean.
2. Run the 3 flow tests (section 4) to confirm nothing rotted. Expect
   32 / 17 / 28 (hr-modules / notifications / hiring).
3. Then continue PENDING WORK below.

## 7. PENDING WORK (in order)

### A. Finish the hiring-pipeline epic
- A1. **Browser-test the whole flow** with the Chrome MCP against a local
  frontend+backend: HR sends offer -> `/offer/:token` accept -> Onboarding
  pipeline strip -> Start onboarding -> candidate fills forms -> Approve and
  route to CEO -> log in as `flow.ceo@test.local` -> `/hrms/agreements` Sign ->
  `/agreement/:token` sign -> Register in master. Fix whatever breaks.
- A2. **Agreement document**: the public `/agreement/:token` page shows a stub
  paragraph. Build a real COMPANY employment-agreement HTML (reuse
  `OfferLetterOutput.tsx` / the `exitFormDocs.ts` doc shell) + a Download PDF
  on both the candidate page and the Agreements tab.
- A3. **Offer letter document**: `send-offer` does not attach/generate the
  actual offer-letter PDF. Reuse `OfferLetterForm` / `OfferLetterOutput` /
  `ctcCalculator` so the emailed offer and the `/offer/:token` page show the
  full CTC-broken-down letter, not just a summary.
- A4. The `AgreementsHrms` "Link sent" button builds a placeholder URL
  (`/agreement/${a.id}` not the real token) - the real link is only in the
  candidate email. Either surface `signUrl` from the `ceo-sign` response
  (store it) or add `candidateToken` to the `listAgreements` payload (HR-only).
- A5. Auto-advance the candidate's recruitment `stage` to "Hired" and mark the
  OnboardingSubmission `status` when the agreement completes + registration
  runs (right now registration is the existing `approveOnboarding`, which does
  set status Approved - verify the pipeline strip then shows "Registered").
- A6. Consider auto-calling registration on `candidateSign` instead of the HR
  "Register in master" button (the user asked for automatic). Safer path:
  extract `approveOnboarding`'s Employee-create + login-create into a shared
  service and call it from `HiringPipeline.candidateSign`. The flow test would
  need the onboarding form pre-filled with enough fields. Currently deliberately
  a one-click HR step to keep the tested path intact.

### B. Cross-department task coordination (matrix section 12) - DONE (`03c0962`)
- RLS never department-scoped tasks; `task_assignees` now also allows self
  add/remove on any visible task; the assignee directory already spans every
  department. Remaining nicety (not required): an "Assign to me" quick button
  and department grouping in the `TaskDrawer` picker.

### C. Automatic task creation (matrix section 13) - DONE (`03c0962`)
- `autoTasks.service.ts`. Covered kinds: `agreement-sign`, `approval`,
  `interview-round`. To extend later: assets-to-return, reminders-due (the
  reminder worker already notifies, a task may be redundant). Add new kinds by
  writing a `syncX()` + calling it from `sweep()` and the relevant event path.

### D. Notifications leftovers - DONE (`470415d`)
- Quick Approve / Quick Reject wired for leave + comp-off work. Reimbursement
  approval is multi-step-ish; it currently falls through to "open the screen".
  If the user wants inline reimbursement decide, add a branch to
  `quickDecideNotification` once that decide service is a single call.

### E. UI polish leftovers (user-flagged: "text too big in a lot of places")
- Type-scale tightening + Onboarding restyle + the HR/finance text sweep
  (`4358de2`) are done. `OnboardingHrms` still has ~22 pre-existing `any`.
- Block D1 (not started): standardise lucide icon sizes (`w-4` / `w-3.5` /
  `w-5`), write `docs/reference/icon-usage.md`.

### F. Deferred (only if asked)
- PMG IA restructure (matrix 9.2). Design C14/C15/C16 (matrix 2.6-2.8).
- Invoice OCR (blocked on provider + budget). ExportDashboard / Vendor /
  chat.tsx structural passes. `theme.css` `!important` dark block removal.
- Calendar events prod 500 (`42501`) - still blocked on the user running
  `prisma/rls/diag_calendar.sql`.
- `git gc --prune=now` post-LFS; delete stale remote branches; prune
  Cloudflare / Render old builds (user only).

## 8. WHEN READY TO SHIP

The user's call was "hold, one big batch later". When they say go:
1. Apply the 5 migrations to prod (RUNBOOK 5: backup, apply migration.sql then
   RLS_apply.sql for the three that have it - reminders, hiring_pipeline,
   auto_tasks - record each `_prisma_migrations` row). Hand PowerShell paste
   blocks.
2. `git push origin main` (hand to the user - deploys Render + Cloudflare).
3. `npx prisma migrate status` green before calling it done.
