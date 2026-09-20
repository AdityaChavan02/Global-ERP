# Master execution plan — everything asked for, in order

Consolidated from every prompt this session. Status legend: ✅ done ·
🟡 partial · ⬜ not started · 🔒 blocked on the user. Detail for each item is
in [`hr-modules-plan.md`](hr-modules-plan.md) and the status table in the
session transcript.

Standing rules unchanged: no em dashes in product text / commits / docs;
`.env` is prod, never migrate/push against it (scratch `:55432`); frontend
work is className/JSX only for the redesign track, but behaviour fixes
(refetch, theme, animation) are allowed where asked; frontend gates before
every commit (`tsc -b`, `vite build`, `eslint` count not up); prod schema
changes follow RUNBOOK §5 and the user runs them; `git push --force` is
handed to the user.

## Block 0 — user-run, unblocks verification (do anytime)

- 🔒 **P0.1** Apply `20260903120000_task_time_and_events/RLS_apply.sql` to
  prod (calendar events are 500 without it). PowerShell handed over.
- 🔒 **P0.2** Apply `20260903140000_recruitment_interview_tracker`
  (migration + RLS + record). PowerShell handed over.

## Block 1 — HR feature set (merge #1 target)

1. ✅ **Phase A** HR Dashboard + remove the 2 charts from Master Employee. (`f13530a`)
2. ✅ **Phase B** Recruitment schema + RLS + backend routes. (`c5624d3`)
3. ✅ **Phase C.1** Interview Tracker page (`/hrms/recruitment`, new
   Recruitment nav group) + `recruitmentApi.ts`. (`3af83f4`)
4. ✅ **Phase C.2** Interview Application Form: send from the tracker,
   emailed token link, public page `/interview-application`. (`3af83f4`)
   Still to add: a dedicated submission log table in the Onboarding area
   (the tracker's detail panel shows per-candidate application status now).
5. ✅ **Phase C.3** Interview Feedback Form: send per round to the
   interviewer, public page `/interview-feedback`. (`3af83f4`)
   Still to add: a feedback submission log view.
   **← next: flow-test C against a running backend, then C.4/C.5.**
6. ⬜ **Phase C.4** Wire "3 rounds cleared → Extend Offer" (prefill the
   existing offer-letter flow) and "offer accepted → Start Onboarding"
   (existing candidate portal), so the tracker feeds the existing
   offer → onboarding → `POST /api/employee/approve` back half.
7. ⬜ **Phase C.5 / continuation item 7** Onboarding "System Role" dropdown
   in the approve flow → creates the login `User` with the chosen role.
   Extend `POST /api/employee/approve`. (FR-11.1.9-10)
8. ⬜ **Phase D.1** Exit Process: `ExitCase` umbrella + Handover, No Dues
   Clearance, Full & Final Settlement pages under the Exit Process nav
   group; Exit Interview form (build on `ExitFeedback`). New tables →
   folded into one more prod migration for the user.
9. ⬜ **Phase D.2** IT Asset Issuance form (laptop + mobile + T&C ack +
   HR return block); move the nav item from Exit Process to Employment.
   Uses the existing `AssetAssignment` / `ITAssetDetail` models.
10. ⬜ **Phase D.3** Friction reduction: prefill every exit/asset form's
    employee block from the `Employee` record; auto-create the
    `AssetAssignment` shell on approve.
11. ⬜ **Merge #1**: gates green → merge `feat/project-centric-rbac` to `main`.

## Block 1.5 — light-mode legibility (user: do this first)

11a. ✅ **Light palette pass 1** (`3172e8c`) + preview sent. Pass 2 (component sweep of off-token screens) still open. (`theme.css`): grey `--background` `#f6f7f9`
    so white cards separate, `--border` `#e5e7eb → #ccd2dc` (visible),
    `--muted-foreground` `#6b7280 → #52596a` (WCAG AA on every surface),
    deeper `--muted` / `--secondary` / `--sidebar`, and `html:not(.dark)`
    fallbacks that lift raw `text-gray-300/400` + `border-gray-100/200`.
    `.light` block (Login / token forms) mirrors it. Next: eyeball on a
    deploy, then a component-level sweep of any screen still using
    off-token colours.

## Block 2 — UI / behaviour fixes (merge #2 target)

12. ✅ **E.1** Login + public token forms always light (`useForceLightTheme`). (`b7e6486`)
13. ✅ **E.2** Silent refetch across DrawingRegister, Finance Billing/Collections, Attendance, Company Policies, Documents, Policy Config, Tasks page (`2d3c8aa`, `4bbe7b8`). Recruitment/Exit pages built silent. ExportDashboard giant still pending its Track A pass. — silent refetch / optimistic
    update, swept across the ~26 files that use the pattern.
14. ✅ **E.3** Removed the two universal `*{transition!important}` rules; transitions now target interactive elements only; `.theme-transition` is a transient 360ms class the provider stamps. (`b7e6486`): remove the universal
    `* { transition … !important }` rules in `theme.css`, make
    `.theme-transition` transient, keep per-primitive transitions, tune
    durations to `--dur-fast/base/slow`.
15. ✅ **E.4** Dropped the forced `!important` dark input background; lightened `--input`, added `--input-background`; primitive drops the /30 tint. Light `--input` corrected. (`b7e6486`) Raw `<input>` on un-redesigned screens still use `bg-card`; fine, covered by the Track A pass.: lighten dark `--input`, make
    inline table-cell inputs read as inputs, give every field a meaningful
    placeholder.
16. ✅ **E.5** `body{overflow-x:clip}` + `<main>` clips X + route wrapper `min-w-0`; every real table already has its own `overflow-x-auto`. (`4d179cb`), never the
    page. Audit the ~92 `overflow-x-auto` sites; fix the missing `min-w-0`
    ancestors that let the page scroll sideways.
17. ✅ **E.6** 107 files, ~600 occurrences, frontend + backend, plus the AdminDashboard mojibake. (`5e9c7eb`) of product copy in `Frontend/src` (incl. the
    mojibake `â€"` / `â€¦`). Not PDF facsimiles.
18. ⬜ **Merge #2**: gates green → merge to `main`.

## Block 3 — deferred Phase 3 backlog (merge #3 target)

19. ✅ Personal Dashboard: status-grouped task list + Due today (`fe2d816`).
19b. done — replaced mock dept-analytics, DashboardHome now lints clean.
19c. old: Personal Dashboard redesign: "Good morning {name}" + ClickUp
    status-grouped task list from the `/tasks` set. (FR-11.8.40)
20. ✅ Personal Dashboard charts: tasks-by-project pie + committed vs completed combo w/ period selector (`fe2d816`).
20c. old: Personal Dashboard charts: task-count-by-project pie + committed vs
    completed combo bar/line with a period selector, token colours.
    (FR-11.8.41-42)
21. ✅ Finance Dashboard PMG project table (`3278d59`, FR-11.7.2).
22. ✅ Travel Claims numbered analytics strip (`3278d59`, FR-11.7.4).
23. ⬜ PMG IA restructure: drop the "Vendor Master Data" War Room tab; add
    "Master Deliverables" + "Vendor Master Data" as PMG sidebar sub-items;
    PMG sidebar project search. (FR-11.3.90)
24. ⬜ Global modal → `ResizableDrawer` across ~20 files (`EventDialog`
    stays a `<Dialog>`).
25. 🔒 Invoice OCR: wire the provider + drag-drop + scanning state +
    verification form. **Needs the user to pick an OCR provider + budget.**
    (SRS §8.5)
26. ⬜ **Merge #3**: gates green → merge to `main`.

## Block 4 — lower priority (as capacity allows)

- ⬜ Track A leftovers: `ExportDashboard` structural pass,
  `VendorManagementDashboard`, `chat.tsx`, big statutory forms.
- ⬜ Delete the `!important` dark-mode block from `theme.css` (last).
- ⬜ Design C14 (inspections), C15 (materials), C16 (demo-code cleanup).
- ⬜ `financeController.ts` raw-loop `$executeRaw` + runtime `ALTER TABLE`.
- ⬜ `git gc --prune=now` post-LFS.

## Block 5 — Collaboration + Task UX (new batch, 2026-09-03)

Large. Needs product decisions before the big pieces start.

### Task drawer (partly done)
- ✅ **T.1** ResizableDrawer is non-modal now: no dim overlay, background
  interactive, deep left shadow, `overscroll-contain` so panel scroll never
  chains to the page; `size` prop (content / regular / wide ~58%);
  TaskDrawer = wide. (`08b0db5`)
- ✅ **T.2** (`dc897d9`) Split drawer: fields/description/checklist/subtasks left, Activity feed + composer right.
- ~~old T.2~~ Rebuild the drawer body to the ClickUp layout: property rows
  (Status / Assignees / Dates / Priority / Time estimate / Track time /
  Tags), description, subtasks, Fields, and the Activity feed as a
  right-hand column *inside* the drawer (edit left, chat right).
- ✅ **T.3** (`dc897d9`, `f212df4`) List rows show a checklist chip that expands items inline with a tick; board cards show a progress chip.
- ~~old T.3~~ Checklist visible in every task view: a checklist icon by the
  task name expands the items inline as sub-rows with the same columns.

### Channels (Slack clone) — XL, decisions needed
- ✅ **CH.1-CH.4** (`8f59e68`, `025f706`, `a078c02`) Channels: schema + RLS + routes, two-pane UI, DMs, file attach, `@`/`/` autocomplete with highlighted tokens + task chips, bottom-right notification toasts (mention / task-ref -> task drawer), message three-dot menu (add-as-task / reminder / flag). 14/14 flow test. migration `20260903160000_channels` for the user.
- ~~old CH.1~~ Sidebar item "Channels" under AI Chat. Schema: `channels`,
  `channel_members`, `channel_messages`, `message_attachments`,
  `message_reactions`. HOD/manager creates a channel (title, colour, icon,
  members); everyone posts. DMs (1:1 and group). Full history. File upload
  (reuse the R2 storage service).
- ⬜ **CH.2** Composer: `@name` mention (autocomplete from the directory,
  highlighted token) and `/` task reference (autocomplete from the
  department's task list, renders as a task chip that links to the task).
- ⬜ **CH.3** Notifications: when you are `@`-mentioned OR your task is
  referenced, the task creator / mentioned user gets a bottom-right toast
  (Windows-style); clicking it opens that task's drawer. Needs a
  `notifications` feed + a delivery mechanism (poll every N s, or SSE).
- ⬜ **CH.4** Manager message actions (three-dot menu): "Add as a task"
  (into the manager's own task list), "Set reminder" (drawer form -> a
  reminder record + a scheduled toast), "Flag for later" (into a "Just Do
  It" list / a saved filter on the task list).
- **Open decisions**: real-time transport (polling vs SSE vs websockets);
  where messages live (new tables vs reuse `task_comments` shape);
  retention; whether DMs are RLS-scoped per pair or app-enforced;
  attachment size limits.

### Modal -> drawer sweep (was item 24, expanded)
- ✅ **M.1** (`0c721a4`) `DialogContent` defaults to a right-side content-width drawer; `centered` prop kept for EventDialog + command palette. Hand-rolled `fixed inset-0` modals in the Track A giants still pending.
- ~~old M.1~~ Every centred `<Dialog>` / `fixed inset-0` modal (~20 files)
  becomes a right-side drawer; width follows content
  (`size="content"` for short forms, `"regular"`/`"wide"` for long ones).
  `EventDialog` stays a `<Dialog>`.

### Employee provisioning (partly done)
- ✅ **P.1** Company-email login generated at approval:
  `<first>.<surname-initial>@example.com`, flipped on collision, numeric
  suffix as fallback. Personal email carried through. (`08b0db5`)
- ✅ **P.2** (`f883ccc`) daily job resets the password and mails company email + password to the personal address on the joining date. Verified on scratch.
- ~~old P.2~~ Joining-day credential email: a scheduled job (extend
  `scheduler.ts`) that, on `dateOfJoining`, emails the company email +
  temp password to the joiner's personal address, and (optionally) forces a
  password reset on first login.
- ⬜ **P.3** Scope-based screen access on department assignment: confirm the
  nav `visible()` predicates + route guards cover a fresh
  JUNIOR-in-department correctly end to end (mostly there via RBAC; needs a
  walkthrough).

## Block 4 — lower priority (as capacity allows)

- ⬜ Track A leftovers: `ExportDashboard` structural pass,
  `VendorManagementDashboard`, `chat.tsx`, big statutory forms.
- ⬜ Delete the `!important` dark-mode block from `theme.css` (last).
- ⬜ Design C14 (inspections), C15 (materials), C16 (demo-code cleanup).
- ⬜ `financeController.ts` raw-loop `$executeRaw` + runtime `ALTER TABLE`.
- ⬜ `git gc --prune=now` post-LFS.
- ⬜ PMG IA restructure (item 23): drop the War Room "Vendor Master Data"
  tab, add "Master Deliverables" + "Vendor Master Data" as PMG sidebar
  sub-items, PMG sidebar project search. FR-11.3.90.

## Nothing was dropped

Every item from every prompt maps into a block above. Continuation-prompt
items 2-9 = Block 3. The long UI-fix message = Block 2. HR modules
(messages 3-5) = Block 1. The task-drawer / Channels / provisioning batch
(2026-09-03) = Block 5.
