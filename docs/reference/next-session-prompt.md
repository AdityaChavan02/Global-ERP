# Continuation prompt - Global-ERP (next session)

Copy everything below the line into a new session. It is self-contained.

---

You are picking up **Global-ERP**, the internal ERP for [Company Name].
Repo: `C:\Users\Aditya\Desktop\globalerp`. Windows, PowerShell primary shell,
Bash tool also available.

- Frontend: React 18 + Vite + TypeScript + Tailwind + shadcn/ui, in `Frontend/`.
- Backend: Node + Express + TypeScript + Prisma, in `rag_backend/`.
- DB: Postgres on Supabase (prod). Deploy: Render (API) + Cloudflare Pages (web).
- Live API: `https://example.invalid`.
- Working branch: `feat/project-centric-rbac`, currently ~41 commits ahead of
  `main`. `main` head is `fd702da`.

Read these first, in order:
1. `docs/official/README.md` then `docs/official/SRS.md` §9 (module flows),
   `docs/official/FRS.md` (the `FR-*` items), `docs/official/RUNBOOK.md` §5
   (prod schema-change procedure).
2. `docs/reference/master-execution-plan.md` (Blocks 0-5, the running status).
3. `docs/reference/hr-modules-plan.md` (recruitment + exit detail).
4. This file, section "PENDING WORK" below.

---

## 1. STANDING RULES (never break these)

1. **No em dashes, en dashes, minus signs, non-breaking hyphens, soft hyphens,
   ellipsis characters, curly quotes or non-breaking spaces** anywhere: not in
   commit messages, not in code, not in product UI copy, not in emails, not in
   generated PDFs/DOCX, not in docs. Plain ASCII only (`-`, `...`, `'`, `"`).
   A sweep script pattern lives in the session history; re-run a grep for
   `\x{2013}\x{2014}\x{2212}\x{2011}\x{00AD}\x{2026}\x{2018}\x{2019}\x{201C}\x{201D}\x{00A0}`
   over `Frontend/src` and `rag_backend/src` before any commit that touches copy.
2. **No AI-sounding phrasing** in product copy or commits ("delve", "seamless
   experience", "empower", "in today's fast-paced world", etc.).
3. **Do NOT add `Co-Authored-By` trailers** unless the harness explicitly tells
   you to in the current session. Global-ERP history was scrubbed of AI attribution
   once already; match whatever the active session instruction says and nothing
   more.
4. **`rag_backend/.env` points at PROD Supabase.** Never run `prisma migrate`,
   `prisma db push`, or seed scripts against it. All local DB work uses the
   scratch container: Postgres on `localhost:55432`, db `hrms_test`, creds
   `postgres:test`, plus a NOLOGIN `erp_app` role and an `rls` schema. Bring
   schema onto it with `prisma db push` (migrate deploy is broken from zero on
   that container). Two pre-existing test failures there are not yours to fix.
5. **Frontend gates before every commit that touches `Frontend/`:**
   - `cd Frontend && npx tsc -b` must exit 0.
   - `npx vite build` must print "built".
   - `npx eslint <changed files>` finding count must not increase vs the
     pre-change baseline (measure with `git stash` if unsure). Pre-existing
     `setState`-in-effect and `any` are not yours to fix; new files you add
     must not introduce either.
6. **UI redesign / primitive work is className + JSX only.** Never change logic,
   fetches, handlers, effects, RBAC checks or routing while restyling.
7. **Prod schema changes follow `RUNBOOK.md` §5 exactly:** user takes a backup,
   you hand them `migration.sql` + any `RLS_apply.sql`, they apply it, then the
   `_prisma_migrations` row is recorded with the git-blob sha256 of
   `migration.sql`, then `npx prisma migrate status` must be green before merge.
   You cannot reach prod; hand every prod command to the user as a copy-paste
   block.
8. After ANY edit to `rag_backend/prisma/rls/config.ts`, run
   `npx tsx prisma/rls/generate.ts` then `npx tsx prisma/rls/generate.ts --check`.
   The check must report "rules == schema tables" (currently 91 == 91).
9. **`git push --force` is blocked for you.** Hand force-push and any
   `git push` the user has not pre-authorised to the user.
10. Commit bug fixes found mid-feature **separately and immediately**, not
    bundled into the feature commit.

---

## 2. DESIGN SYSTEM (follow exactly, do not invent new tokens)

Token layer: `Frontend/src/styles/theme.css` (+ `aesthetic.css`). Never hardcode
hex in components; use the CSS variables / Tailwind token classes.

- **Brand:** `--primary: #010073` (COMPANY navy). `--primary-foreground` white.
- **Neutrals (light):** `--background #f6f7f9`, `--foreground #0f1521`,
  `--card #ffffff`, `--muted #eef0f3`, `--muted-foreground #52596a`,
  `--border #ccd2dc`, `--input #ccd2dc`, `--input-background #ffffff`.
  Dark mode redefines these; sidebar has its own `--sidebar*` set.
- **Semantic (separate from the accent):** `--good #1b7f5c`, `--warn #9a6b00`,
  `--crit #b4232a`, each with a `-soft` background variant. Use these for
  status pills / severity, never as decoration.
- **Charts:** `--chart-1` through `--chart-6`. All chart text (axis, legend,
  tooltip, labels) must use token text colours and stay legible in light AND
  dark mode.
- **Radius:** `rounded-field` (~10px, inputs/buttons), `rounded-card` (12px,
  cards/panels), `rounded-pill`.
- **Typography classes:** `text-display`, `text-page-title`, `text-section`,
  `text-body`, `text-label`, `text-caption`, `text-overline`, `text-metric`.
  Use these instead of ad-hoc `text-sm font-semibold` combinations.
- **Motion:** `--dur-fast 120ms`, `--dur-base 200ms`, `--dur-slow 320ms`,
  `--ease-out`. Transitions are targeted (declared on interactive elements),
  NOT a universal `* { transition }`. Theme switches add a `.theme-transition`
  class for `--dur-slow`. Respect `prefers-reduced-motion`.
- **Login page is always light.** `useForceLightTheme()`
  (`Frontend/src/theme/useForceLightTheme.ts`) strips `dark` on mount. Any
  public / pre-auth page uses it.
- **Drawers over centre-screen modals.** `Frontend/src/app/components/ui/
  resizable-drawer.tsx` is the non-modal right-side drawer (sizes
  `content` ~520px / `regular` ~42% / `wide` ~58% of the main area). `dialog.tsx`
  `DialogContent` defaults to the right-side slide-in; pass `centered` only for
  small confirmations (EventDialog, command palette). Deep border shadow, no
  grey-out. Overflow scrolls INSIDE the drawer, never the page behind.
- **Tables never overflow the page.** Wide tables scroll inside their own
  `overflow-x-auto` container; `body` has `overflow-x: clip`.

## 3. CODE QUALITY / NAMING CONVENTIONS

- Files: React components `PascalCase.tsx`, hooks `useThing.ts`, services
  `thingApi.ts`, backend controllers `thingController.ts`, routes
  `thing.routes.ts` (newer) or `thingRoutes.ts` (older, both exist).
- Backend: RLS-bound Prisma client is `req.db` via `attachRlsDb` middleware;
  it falls back to the bypass `prisma` client when `RLS_DATABASE_URL` is unset
  (that is how routes get tested locally; RLS itself is verified separately in
  psql with `SET ROLE erp_app`). Notification fan-out and other cross-user
  writes deliberately use the bypass `prisma` client.
- When a controller helper needs `groupBy`/`aggregate`, type it
  `const db = (req: AuthRequest): typeof prisma => (req.db as typeof prisma | undefined) ?? prisma;`
  (the union type otherwise makes it "not callable").
- Every Prisma model field that maps to a snake_case column needs an explicit
  `@map("...")`. New channel/recruitment/exit models already do this; match it.
- No sync `setState` inside `useEffect`. Move it into a promise callback, a lazy
  `useState(() => ...)` initialiser, or an event handler. Silent refetch pattern:
  `load(true)` refetches without flipping a loading flag, so tables do not flash.
- Emails: `sendEmail({ to, subject, html, department })` via Graph API in
  `src/services/mailService.ts`. Links use `req.get("origin") || CLIENT_URL`.
- Scheduler: `registerDailyJob({ name, run })` in `src/services/scheduler.ts`,
  jobs registered in `src/server.ts`, cron `0 6 * * *`.
- Storage: `Frontend/src/app/utils/supabaseStorage.ts` `uploadFile(file, folder)`
  returns `{ downloadURL, storagePath }`. 10MB cap on attachments.
- Six-role model: `JUNIOR / TEAM_LEADER / SENIOR_MANAGER / MANAGEMENT / HR /
  ADMIN` (legacy `EMPLOYEE` == `JUNIOR`). `rls.is_hr()` == role HR AND
  `department_id = 'dept-hr'`.

---

## 4. WHAT IS DONE (do not redo)

### Platform (through Phase 2, applied to prod and recorded)
Project-centric RBAC with Postgres RLS, six-role model, PMG department scope,
the task-management system (List/Board/Calendar/Gantt, subtasks, checklists,
comments, activity feed, time tracking, tags, estimates, calendar events),
the clean-aesthetic UI redesign across high-traffic screens, the official
docs set in `docs/official/`.

### This branch (built, gates green, NOT yet merged to main)

**UI fixes**
- Silent refetch across HRMS + tasks screens; no more full-table flash on save.
- Login page forced light; targeted transitions (no universal transition);
  black input boxes removed, meaningful placeholders added.
- Page never scrolls sideways; wide tables scroll in place.
- Light palette tuned for legibility.
- Em/en-dash, minus, ellipsis, curly-quote, nbsp sweep across the product
  (commit `37ca1d6`).
- Login sign-in card enlarged +8% wide / +20% tall (commit `bbefe84`).
- Dialogs render as right-side drawers, not centre-screen popups (`0c721a4`).

**HR / Recruitment (Blocks A-D, flow test 23/23)**
- HR Dashboard nav item + page (`/hrms/dashboard`): stat row + department
  headcount, employee status, employment type, gender charts. Those two charts
  removed from Master Employee data. `getEmployeeStats` HR/Admin endpoint.
- Interview Tracker (`/hrms/recruitment`, HR only): candidate table, 3 gated
  interview rounds (round n+1 unlocks when round n outcome = Selected),
  per-round assignable interviewer + date/time, round 3 Selected -> stage
  "Offer", any Rejected -> stage "Rejected". Models `RecruitmentCandidate`,
  `InterviewRound`, `RecruitmentFormSubmission`. Controller
  `recruitmentController.ts`, routes `/api/recruitment/*`.
- Interview Application Form + Interview Feedback Form: token-based public
  pages (`/interview-application`, `/interview-feedback`), HR types name+email,
  candidate gets an email with the form link, submission saved to
  `RecruitmentFormSubmission`, forms-log view in the tracker shows
  submitted / not.
- Offer -> `startOnboarding` creates an `OnboardingSubmission`, returns the
  candidate portal URL.
- Exit Process: `ExitCase` umbrella model (JSON slices checklist / handover /
  noDues / settlement / exitInterview, `employeeId @unique`). Pages
  `/hrms/exit/checklist|handover|no-dues|settlement`
  (`<ExitProcessPage slice="..." />`), employee search prefills the header.
  Exit sidebar group restructured. IT Asset Issuance moved to the Employment
  sidebar group. Dead sidebar routes fixed.
- Company email generation (`src/utils/companyEmail.ts`):
  `firstname.s@company.in` (s = surname initial), collision ->
  `s.firstname@company.in`, then numeric suffix. `approveOnboarding` accepts
  `{ systemRole, loginEmail }`, creates the login `User` with a bcrypt-hashed
  random temp password, queues `credentialDelivery`.
- Joining-day credential delivery job (`src/jobs/credentialDelivery.job.ts`):
  on/after the joining date, generates a fresh random password, updates the
  `User`, emails company email + password to the personal email, marks
  delivered.

**Channels (Slack clone, flow test 14/14)**
- `Channel` / `ChannelMember` / `ChannelMessage` / `MessageAttachment` models.
- `/channels` two-pane page: named channels + DMs, message feed (5s poll),
  composer with `@` people picker and `/` task picker (client-parsed
  `MentionSpan[]`), attachments. `@name` highlighted, `#task` is a button.
- Only head roles (TEAM_LEADER / SENIOR_MANAGER / MANAGEMENT / ADMIN / HR) can
  create a channel; creator sets name / description / colour / icon / members.
- Message three-dot menu: "Add as task" (own tasks), "Set reminder",
  "Flag for later".
- Notification fan-out on post: `channel_mention` to mentioned users,
  `task_referenced` to the referenced task's creator, deduped.
- `NotificationToaster` (mounted in AppShell): polls unread every 20s, pops a
  bottom-right Windows-style toast for new ones, click -> mark read + navigate.

**Personal dashboard**
- `MyWork` section on the home page: status-grouped task list, "Due today",
  by-project pie, committed-vs-completed combo chart with period buckets.

**Finance**
- PMG project list / picker on the Finance Dashboard.
- Travel Claims analytics strip (count, total, billable split, top project),
  recomputes on filter change.

### Prod migration status for this branch
- `20260903140000_recruitment_interview_tracker` - APPLIED to prod + recorded.
- `20260903150000_exit_cases` - APPLIED to prod + recorded (via
  `prisma migrate resolve --applied`).
- `20260903160000_channels` - APPLIED to prod (migration.sql + RLS_apply.sql)
  + recorded via `prisma migrate resolve --applied`.
- Calendar (`20260903120000_task_time_and_events`) RLS is applied but
  `calendar_events` INSERT still 500s on prod: see Block A1.

---

## 5. PENDING WORK (atomic items, in execution order)

### BLOCK A - unblock the merge

**A1. Fix calendar events 500 on prod.** (A2 and A3 are DONE - both migrations
applied and recorded.)
`POST /api/calendar/events` with no project and no attendees (a flat single-row
INSERT, structurally identical to the task INSERT that works) returns 500 on
prod. The insert policy is a single PERMISSIVE
`((created_by = rls.empno()) AND (NOT rls.is_hr()))` and
`has_table_privilege('erp_app','calendar_events','INSERT')` is true, so the
failure is inside the statement, not at the policy gate. Leading hypothesis: an
`AFTER INSERT` trigger on `calendar_events` writes to an audit/history table
that has RLS on with no policy (the 62-table deny-all landmine), so the
trigger's own insert throws 42501; `tasks` has no such trigger or writes
somewhere `erp_app` can.
Diagnostic committed at `rag_backend/prisma/rls/diag_calendar.sql`. Ask the user:
```
cd rag_backend
$PROD = ((Select-String -Path .env -Pattern '^DIRECT_URL=').Line -replace '^DIRECT_URL=','' -replace '"','')
psql $PROD -f prisma\rls\diag_calendar.sql
```
It lists triggers/constraints/columns and does a rolled-back insert as
`erp_app` so the true SQLSTATE shows. Fix per what it reveals (most likely:
grant `erp_app` INSERT on the audit table, or add an INSERT policy there, or
make the trigger `SECURITY DEFINER`), hand the user the fix SQL, then re-run
`node smoke-tasks-calendar.mjs` (expect 16/16 once the `minutes=0 -> 400` guard
below is also deployed).

**A1b. Deploy the `minutes=0` guard.** `smoke A11` fails (`manual entry
minutes=0 -> 400` returns 201). The guard exists in the code
(commit `f8f3f1c`) but prod is still on `fd702da`. It ships with the merge.

**A2. DONE** - `20260903150000_exit_cases` recorded.

**A3. DONE** - `20260903160000_channels` migration.sql + RLS_apply.sql applied
to prod and recorded.

**A4. Merge `feat/project-centric-rbac` into `main`** once A1 is green and
`npx prisma migrate status` is clean. Hand the user the merge + push commands.
This also deploys the API to `fd702da -> HEAD` (picks up the minutes guard,
recruitment, exit, channels, credential job, all UI fixes).

### BLOCK B - notification panel redesign

Current: `Notification` model (`@@map("hr_notifications")`),
`NotificationService.send({ recipientEmployeeId, type, title, body,
relatedEntityType, relatedEntityId, dedupeKey })`, `GET /api/notifications`,
`/notifications/unread-count`, `PATCH /notifications/:id/read` and
`/action-taken`. Frontend `NotificationBell.tsx` + `NotificationToaster.tsx`.

**B1. Category taxonomy.** Add a `category` derived from `type`:
`mentions` (channel_mention, comment_mention), `approvals` (leave_request,
onboarding_approval, exit_clearance, offer_approval), `reminders`
(reminder_due, reminder_snoozed), `tasks` (task_assigned, task_referenced,
task_due, checklist), `system` (everything else). Expose it in the API
response; add a `?category=` filter to `GET /api/notifications`.

**B2. Panel UI.** Replace the flat dropdown with a categorised panel (tabs or
grouped sections in the above order), unread count per category, "mark all
read" per category, empty states. Use the right-side drawer pattern, width
responsive to content. Tokens + typography classes only.

**B3. Per-item 3-dot menu** on the right of each notification row:
- `Approve` / `Reject` - only for `approvals` category; call the relevant
  approve/reject endpoint then `PATCH /action-taken`.
- `Delete` - soft-delete the notification (add `deleted_at`, filter it out).
- `Mention in chat for clarification` - opens a channel / DM composer
  pre-addressed to the relevant person with the entity linked.
- `Set a reminder` - opens the reminder dialog (Block C) pre-linked to the
  notification's related entity.
- `Mark read` / `Mark unread`.

**B4. Toast** keeps working; clicking a toast deep-links to the entity
(`relatedEntityType` + `relatedEntityId` -> route).

### BLOCK C - cross-cutting reminders + desktop notifications

**C1. Schema.** New `Reminder` model: `id`, `ownerEmpno`, `title`, `note?`,
`entityType?`, `entityId?`, `dueAt` (timestamptz), `frequency`
(`ONCE|DAILY|WEEKLY|MONTHLY`), `status` (`SCHEDULED|FIRED|DONE|CANCELLED`),
`lastFiredAt?`, `nextFireAt`, timestamps. All fields `@map`. RLS: owner-only
(`owner_empno = rls.empno()`). Migration via RUNBOOK §5.

**C2. API.** `POST/GET/PATCH/DELETE /api/reminders`, plus
`POST /api/reminders/:id/snooze` (bump `nextFireAt`). List supports
`?entityType=&entityId=` so any screen can show "reminders on this item".

**C3. Reminder dialog primitive.** `ReminderDialog` (right-side drawer): title,
optional note, date + time picker, frequency select. Reusable; already used in
a basic form in `ChannelsPage.tsx` (message menu) - promote it to a shared
component under `components/reminders/`. Lazy `useState(() => ...)` for the
default date.

**C4. "Set reminder" affordance** on any feature/data point: a small bell
button in table row menus and detail-panel headers across tasks, projects,
leave, invoices, candidates, exit cases. Wires to C3 with the entity prefilled.

**C5. Scheduler job.** `registerDailyJob` is daily-only; reminders need
minute granularity. Add a lightweight `setInterval` (60s) worker in
`server.ts` (or a `* * * * *` cron) that: finds reminders with
`nextFireAt <= now + 5min AND status = SCHEDULED`, sends an in-app
notification (category `reminders`) and an email, marks `FIRED`; on the actual
`dueAt` recomputes `nextFireAt` from `frequency` or sets `DONE`.

**C6. Desktop notification.** Frontend: request `Notification.permission` once
(a settings toggle, not on load). A client poller (reuse the 20s toaster poll)
checks `GET /api/reminders/imminent` (due within 5 min, not yet shown this
session) and fires `new Notification(title, { body, tag })`. Clicking it
focuses the tab and deep-links to the entity. Fall back to the in-app toast
if permission is denied.

### BLOCK D - icons + typography consistency

**D1. Icon audit.** Standardise on `lucide-react` (already the primary set,
free, MIT). Sizes: `w-4 h-4` (16px) inline with body text and in buttons,
`w-3.5 h-3.5` in dense table rows / chips, `w-5 h-5` (18-20px) for section
headers and nav. Never mix `size={}` and `className="w-.. h-.."` on the same
icon. Sweep every component for stray sizes and for non-lucide icon imports;
replace them. Produce a short `docs/reference/icon-usage.md`.

**D2. Text scale enforcement.** Grep for ad-hoc `text-xs|text-sm|text-base`
+ `font-medium|font-semibold|font-bold` combinations in components and replace
with the `text-*` typography classes from section 2. Specifically:
- Buttons: label is `text-label` weight, never bold; icon `w-4 h-4`; height
  from the shared `Button` variants only.
- Table headers: `text-overline` (uppercase, tracked). Table cells:
  `text-caption`. Numeric cells: add `tabular-nums`, right-align.
- Card titles `text-section`, page titles `text-page-title`.
Do this file-group by file-group (hrms, finance, tasks, pmg, design, shell),
gates after each group, one commit per group.

### BLOCK E - complete the HR flow end to end

**E1. Phase C submission-log tables.** The forms-log view exists in the tracker
but there is no standalone submission-log screen under Onboarding for the
Interview Application Form (HR view: candidate, sent-at, submitted-at, status,
open submission). Build it as a plain table page, `recruitmentApi` already has
`listFormSubmissions`.

**E2. Offer-letter deep-link wiring.** When round 3 = Selected, HR sets the
agreed salary and generates the offer letter (reuse `OfferLetterOutput.tsx` /
`hrDocumentBuilders.ts`), the candidate email links to the onboarding portal,
portal submission feeds `approveOnboarding` which (with `systemRole`) creates
the login and registers the person in the Master Employee DB. Verify each hop
works against the scratch DB with a flow test addition.

**E3. Phase D.2 - dedicated IT Asset Issuance form** in the Employment sidebar
group (currently only the nav item moved; the form itself is the generic one).
Model the 6 asset rows from `docs/reference/hr-forms/`.

**E4. Phase D.3 - friction-reduction prefill.** When a new employee is created,
pre-fill the exit-process and IT-asset form headers (auto from the employee
record, manual override allowed, hybrid). Header prefill already works on the
exit pages via `getEmployeeByEmpNo`; extend the same helper to the remaining
forms.

**E5. Exit Interview form (8th doc)** as a public token page like the feedback
form, saved into the `exitInterview` slice of `ExitCase`.

### BLOCK F - deferred (do only if the user asks)

- PMG IA restructure (rollout-backlog item 23): remove "Vendor Master Data"
  from the PMG War Room tab strip, add "Master Deliverables" + "Vendor Master
  Data" as sidebar sub-items, add a PMG project search bar.
- Invoice OCR (Finance): schema + routes exist
  (`POST /api/finance/invoice/upload`, `/confirm`); blocked on the user picking
  an OCR provider + budget.
- `ExportDashboard.tsx` structural pass (27 `<select>`, 6 `<table>`, 4 inline
  modals), `VendorManagementDashboard.tsx` (3659 L), `chat.tsx` (3125 L),
  statutory forms batch - convert hand-rolled `fixed inset-0` modals to the
  drawer primitive, className/JSX only.
- Light-mode component sweep + delete the legacy `!important` dark-mode block
  in `theme.css` (verify dark mode after).
- Design C14 (QA-QC inspections log, `pmg_design_inspections`), C15 (materials
  pipeline, `pmg_design_materials`), C16 (orphaned demo code in
  StructuralDashboard).
- `git gc --prune=now` after everyone re-clones post-LFS.

---

## 6. FIRST STEP FOR THE SESSION

Read `docs/official/README.md` and `docs/reference/master-execution-plan.md`,
then start on **Block A1** (calendar prod fix) unless the user redirects.
Ask the user to run the `pg_policy` query in A1 and paste the result.
