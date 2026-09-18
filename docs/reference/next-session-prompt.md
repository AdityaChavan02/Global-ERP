# Continuation prompt - Global-ERP (next session)

Copy everything below the line into a new session. Self-contained.

---

You are picking up **Global-ERP**, the internal ERP for {{ORGANIZATION_NAME}}.
Repo: `C:\Users\Aditya\Desktop\globalerp`. Windows, PowerShell primary shell,
Bash tool also available.

- Frontend: React 18 + Vite + TS + Tailwind + shadcn/ui, in `Frontend/`.
- Backend: Node + Express + TS + Prisma, in `rag_backend/`.
- DB: Postgres on Supabase (prod). Deploy: Render (API) + Cloudflare Pages (web).
- Working branch: **`main`**, tracks `origin/main`. Everything through
  `a45db81` is pushed and live on prod (section 8). Work directly on `main`.
- `origin/feat/project-centric-rbac` / `origin/ui-overhaul` / `origin/aditya`
  are stale - user may delete them.

Read first, in order:
1. `docs/reference/global-erp-status-matrix.md` - the living tracker.
2. `docs/reference/frontend-performance-plan.md` + `frontend-performance-exec-prompt.md`
   - the NEXT major epic (responsive + render perf + cinematic motion). Not started.
3. `docs/reference/audit-2026-09-03.md` - security/robustness audit of the
   hiring / auto-task / quick-decide work; every finding closed.
4. `docs/reference/hiring-pipeline-spec.md` and `hr-modules-plan.md`.
5. `docs/official/RUNBOOK.md` section 5 (prod schema-change procedure).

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
npx tsx prisma/seed-flow-test.ts    # re-seed before EVERY run; the tests mutate state
# start the backend against scratch (RLS_DATABASE_URL empty -> req.db = bypass):
$env:PORT="5099"; $env:JWT_SECRET="flowtestsecret"; $env:NODE_ENV="development"; npx tsx src/server.ts
# then in another shell:
node flow-test-hr-modules.mjs      # last: 32/32
node flow-test-notifications.mjs   # last: 18/18
node flow-test-hiring.mjs          # last: 33/33  (+ recruitment-role assertions)
node flow-test-approval-race.mjs   # last: 11/11  (C1 concurrency guard; flips
                                    #  leave.approval.stages to HR, restores it)
```
RLS trigger/policy checks run separately in psql:
`PGPASSWORD=test psql -h localhost -p 55432 -U postgres -d hrms_test -v ON_ERROR_STOP=1 -f prisma/rls/verify_task_edit_guard.sql`  (7/7)
There is a bash helper at
`<scratchpad>/start-flow-server.sh` from the last session; or just set the
env vars. Kill stale servers with PowerShell
`Get-CimInstance Win32_Process -Filter "Name='node.exe'" | ? { $_.CommandLine -like '*src/server.ts*' } | % { Stop-Process $_.ProcessId -Force }`.
`npx prisma generate` fails with EPERM while a server holds the query-engine
DLL - kill servers first.

## 5. WHAT WAS DONE (all local on `main`, `be90062..HEAD`; run `git log` for the count)

**Phase 1** (`343f5ee`, `026b638`): status matrix; removed 13 dead `scratch_*`.

**HR forms** (Phase 2):
- `251a7e1` Exit Interview form (ExitProcessPage `exitInterview` slice branch
  + `/hrms/exit/interview`).
- `076e83d` "Exit Process" group -> "Separation"; deleted `ExitFormHrms` +
  `ExitFeedbackHrms` (broken always-succeeds fetches); dropped the two legacy
  nav items.
- `954813c` completed all 4 exit forms vs the organization's docs: shared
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
- `0bd7a33` `utils/exitFormDocs.ts` - printable the organization PDFs for all the exit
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
  (`PATCH /notifications/:id/quick-decide`); "Mention in chat" pre-addresses
  the composer; `ReminderButton` on task / project / travel-claim / approval
  rows.
- `4358de2` `style(hrms)`: mechanical text-xs/sm+bold -> role-class sweep
  across the HR + finance screens.

**Audit + fixes** (`cb718e0` `81cd08c` `d62d7c2` `52acf7a` `21515bf` `b68dddf`;
see `docs/reference/audit-2026-09-03.md`):
- `cb718e0` **C1**: `decideApprovalStep` now atomically claims the request
  inside the transaction (`UPDATE ... WHERE status = PENDING AND
  current_stage_index = ?`); a raced second decision loses -> `AlreadyDecidedError`
  -> 409. Stops double-deducting a leave balance / comp-off credit on a
  double-clicked Quick Approve. Plus `utils/fireAndForget.ts` (background hooks
  can no longer crash the process on an unhandled rejection) +
  `process.on("unhandledRejection"|"uncaughtException")` in `server.ts`.
- `81cd08c` **H3/M2**: `AutoTasks.ensureTask` is a `prisma.task.upsert` on the
  unique `autoSource` (no read-then-create race); `syncApprovals` catches
  per-request and only reconciles stale tasks when the whole pass succeeded.
- `d62d7c2` **M1/M3**: `NotificationBell.quickDecide` rolls the row back + toasts
  on failure and guards repeat clicks; "Mention in chat" now works when the
  target channel is already open, and `?text=` is stripped once consumed.
- `52acf7a` **H2**: `BEFORE UPDATE` trigger `rls.tasks_restrict_assignee_edits`
  on `tasks` - a self-added assignee (Finance / Delivery / project-grant /
  staffed junior, none `task_manageable`) can move status/priority/order but
  NOT rewrite title / description / project_id / parent / dates. Skipped for the
  bypass client (no JWT claims). In `helpers.sql` + `00_helpers.sql` +
  `20260904160000_auto_tasks/RLS_apply.sql` (live on prod). Verified by
  `prisma/rls/verify_task_edit_guard.sql`.
- `21515bf` **M4**: `services/notificationActions.ts` - a
  `registerQuickDecider(type, fn)` registry (like `registerDailyJob`).
  `leaveApplication.service` / `compOffWork.service` register their own decider;
  `quickDecideNotification` is a thin dispatcher. Add a new inline-decidable
  type = one `registerQuickDecider` line in that feature's module.
- `b68dddf` **N1-N3/N5**: `approverRole()` drops the inert `"ADMIN"`;
  `reimbursement_approval_pending` removed from the category map;
  `listForEmployee` returns `quickDecidable` and the panel only shows Quick
  Approve/Reject for those rows; `syncApprovals` uses
  `resolveApproverCandidatesBatch` (2 queries, not N+1); `markActionTaken` is
  best-effort so it can't 500 a committed approval.

**Frontend performance plan** (`8b05231`): `docs/reference/frontend-performance-plan.md`
+ `frontend-performance-exec-prompt.md` - phased plan for the responsive /
render-perf / cinematic-motion epic. Baseline captured, not started.

**Prod migrations - APPLIED 2026-09-04** (section 8): the 7 folders
`20260904120000_asset_issuance_form` .. `20260904180000_recruitment_roles` and their
RLS_apply are live on prod; `_prisma_migrations` recorded; `migrate status`
green. Nothing pending. **The full audit (`audit-2026-09-03.md`) is closed** -
C1/H1/H2/H3/M1-M4/N1-N7 all fixed and shipped.

## 6. IMMEDIATE FIRST STEPS

1. `git status` - clean, `main` up to date with `origin/main`.
2. Re-seed then run the 4 flow tests (section 4). Expect 32 / 18 / 28 / 11
   (hr-modules / notifications / hiring / approval-race). Optionally the psql
   RLS check (7/7).
3. Then PENDING WORK below - the frontend performance epic (A) is the headline.

## 7. PENDING WORK (in order)

### A. Frontend performance / responsive / cinematic motion (THE headline epic)
Full plan: `docs/reference/frontend-performance-plan.md`. Execution manual:
`frontend-performance-exec-prompt.md`. User's ask: responsive down to phone
width; all text except titles medium-small with proportionate controls +
breathing-room padding; leaner/faster render; a data change re-renders one
component not the app; smooth, sequenced, professional animation. Phased:
0 measure -> 1 data layer (TanStack Query, kills the polling storms + gives
per-key re-render) -> 2 route code-split + lazy `xlsx`/`recharts`/`jspdf` +
memo/virtualize the big tables -> 3 type-scale + control-size tokens ->
4 responsive pass -> 5 Framer Motion variant lib + `<Reveal>`/`<Stagger>` +
route transitions -> 6 CI budgets. Start at Phase 0, fill the baseline numbers
into the plan, report back before Phase 1.

### B. Finish the hiring-pipeline epic
- B1. **Browser-test the whole flow** with the Chrome MCP against a local
  frontend+backend: HR sends offer -> `/offer/:token` accept -> Onboarding
  pipeline strip -> Start onboarding -> candidate fills forms -> Approve and
  route to CEO -> log in as `flow.ceo@test.local` -> `/hrms/agreements` Sign ->
  `/agreement/:token` sign -> Register in master. Fix whatever breaks.
- B2. **Agreement document**: the public `/agreement/:token` page shows a stub
  paragraph. Build a real the organization employment-agreement HTML (reuse
  `OfferLetterOutput.tsx` / the `exitFormDocs.ts` doc shell) + a Download PDF
  on both the candidate page and the Agreements tab.
- B3. **Offer letter document**: `send-offer` does not attach/generate the
  actual offer-letter PDF. Reuse `OfferLetterForm` / `OfferLetterOutput` /
  `ctcCalculator` so the emailed offer and the `/offer/:token` page show the
  full CTC-broken-down letter, not just a summary.
- B4. The `AgreementsHrms` "Link sent" button builds a placeholder URL
  (`/agreement/${a.id}` not the real token) - the real link is only in the
  candidate email. Either surface `signUrl` from the `ceo-sign` response
  (store it) or add `candidateToken` to the `listAgreements` payload (HR-only).
- B5. Auto-advance the candidate's recruitment `stage` to "Hired" and mark the
  OnboardingSubmission `status` when the agreement completes + registration
  runs (right now registration is the existing `approveOnboarding`, which does
  set status Approved - verify the pipeline strip then shows "Registered").
- B6. Consider auto-calling registration on `candidateSign` instead of the HR
  "Register in master" button (the user asked for automatic). Safer path:
  extract `approveOnboarding`'s Employee-create + login-create into a shared
  service and call it from `HiringPipeline.candidateSign`. The flow test would
  need the onboarding form pre-filled with enough fields. Currently deliberately
  a one-click HR step to keep the tested path intact.

### C. Done this session (no action unless extending)
- **Cross-department tasks** (matrix 12, `03c0962` + `52acf7a`): task RLS was
  never department-scoped; `task_assignees` allows self add/remove on any
  visible task; the structural-edit trigger keeps that from being an
  escalation. Nicety left: an "Assign to me" button + department grouping in
  the `TaskDrawer` picker.
- **Automatic task creation** (matrix 13, `03c0962` + `81cd08c`):
  `autoTasks.service.ts`, kinds `agreement-sign` / `approval` /
  `interview-round`. Add a kind = a `syncX()` called from `sweep()` + the
  event path. `assets-to-return` is the obvious next one.
- **Inline approve/reject** (`470415d` + `21515bf` + `b68dddf`): fully wired
  for leave + comp-off via the `notificationActions` registry. A new
  inline-decidable type (reimbursement, ...) is one `registerQuickDecider`
  line in that feature's module + a `CATEGORY_FOR_TYPE` entry - no controller
  or panel change (the panel reads `quickDecidable`).

### D. UI polish leftovers
- Type-scale + Onboarding restyle + HR/finance text sweep (`4358de2`) done.
  `233a50e` shipped f8f8f8 canvas, softer hairlines, resizable right panels,
  inset main well. `9646f89` unified sidebar tokens, added the product-wide
  table-header treatment (fill + bold), trimmed the AI-chat / Copilot chrome,
  hid internal candidate/onboarding ids, added Button `size="xs"`.
- **Combobox rollout is phased** (`f16f624` `ui/combobox.tsx` -
  searchable + type-Enter-to-create). Applied: Add Candidate + New Role
  (title/department/source), Tasks project filter, Onboarding new-candidate
  department, travel-claim department + expense-type (`e770fe9`), PMG Risk
  Owner + WWW "BY WHO" lead pickers (`cf01be3`). Interview application /
  feedback forms were reviewed and left as `<Select>` - marital status and
  final recommendation are closed 3-4 value enums, no friction win.
  Remaining candidates if it cuts clicks: other finance/export dropdowns.
  Skip free-text notes / names / dates / 2-3 value enums (a Select is less
  friction there).
- Tasks + Channels got token unification + the combobox + `.flow-children`,
  not a deep redesign - more aesthetic passes welcome.
- `OnboardingHrms` still has ~22 pre-existing `any`.
- Block D1 (fold into epic A Phase 2/3): standardise lucide icon sizes
  (`w-4` / `w-3.5` / `w-5`), write `docs/reference/icon-usage.md`.
- **Onboarding -> Global-ERP account is NOT automatic**: after both agreement
  signatures HR still clicks "Register in master" on the Agreements tab
  (picks the System Role) - that one call creates the Employee + the login;
  credentials auto-email on the joining date. Wiring it to fire on
  candidate-sign is a small follow-up (extract `approveOnboarding`'s
  create logic into a shared service, call from `HiringPipeline.candidateSign`).

### E. Deferred (only if asked)
- PMG IA restructure (matrix 9.2). Design C14/C15/C16 (matrix 2.6-2.8).
- Invoice OCR (blocked on provider + budget). ExportDashboard / Vendor /
  chat.tsx structural passes. `theme.css` `!important` dark block removal.
- Calendar events prod 500 (`42501`) - still blocked on the user running
  `prisma/rls/diag_calendar.sql`.
- `git gc --prune=now` post-LFS; delete stale remote branches; prune
  Cloudflare / Render old builds (user only).

## 8. SHIP STATUS - done 2026-09-04

`be90062..1dbf0a9` pushed to `origin/main`. All 7 migrations
(`20260904120000`..`20260904170000`) + their RLS_apply applied to prod Supabase
by hand, `_prisma_migrations` recorded, `npx prisma migrate status` -> green.
Prod backups under `../globalerp-backups/` (`globalerp_pre_migrate_*`,
`globalerp_pre_job_locks_*`).

Render redeploys from `main` on push (its `migrate deploy` is now a no-op); it
sometimes stalls - if the new build is not live in ~10 min, Manual Deploy ->
Deploy latest commit from the Render dashboard. Cloudflare Pages publishes
`main` automatically. Smoke-test once live: log in, notification panel,
`/hrms/agreements`, `/tasks`.

For the NEXT schema change, follow RUNBOOK section 5: `pg_dump` first, apply
`migration.sql` then `RLS_apply.sql` per folder, record `_prisma_migrations`
(checksum = `git show HEAD:<migration.sql> | sha256sum`), `prisma migrate
status` green, then push.
