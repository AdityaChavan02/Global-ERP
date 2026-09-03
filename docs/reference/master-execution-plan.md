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

## Nothing was dropped

Every item from the session's status table (1-36) maps into a block above.
Continuation-prompt items 2-9 are Block 3 (19-25). The UI fixes from the
long message are Block 2. The HR modules from messages 3-5 are Block 1.
