# Continuation prompt — Global-ERP (next session)

Copy everything below the line into a new session.

---

Global-ERP (COMPANY internal ERP). Repo at `C:\Users\Aditya\Desktop\globalerp`.
Branch `feat/project-centric-rbac` (ahead of `main`; `main` is `fd702da`, our
last two commits are `16bd470` docs + `a4712c1` backlog note).

## Standing rules (do not break)

- **No em dashes** anywhere — not in commits, not in code, not in the product
  UI, not in docs. No AI-sounding phrasing in product copy.
- **No `Co-Authored-By: Claude`** in commits (already stripped from history
  once).
- **`.env` points at PROD Supabase.** Never run `prisma migrate` / `db push`
  / seeds against it. Local DB work: scratch container on `:55432`,
  `prisma db push`.
- Frontend redesign / primitive work is **look-and-feel and className/JSX
  only** — never touch logic, fetches, handlers, effects, RBAC or routing.
- Frontend gates before every commit: `cd Frontend && npx tsc -b` (exit 0),
  `npx vite build` ("✓ built"), `npx eslint <files>` (finding count must not
  increase). `setState`-in-effect and `any` in pre-existing code are not ours
  to fix.
- Prod schema changes follow `docs/official/RUNBOOK.md` §5 exactly (backup →
  hand-apply `migration.sql` + `RLS_apply.sql` → record in
  `_prisma_migrations` with the git-blob checksum → `prisma migrate status`
  green → merge). After any `prisma/rls/config.ts` edit run
  `npx tsx prisma/rls/generate.ts` then `--check` (rule count must equal the
  schema table count).
- `git push --force` is blocked for you — hand the commands to the user.

## What is already done (through Phase 2)

Project-centric RBAC, six-role model (`JUNIOR / TEAM_LEADER / SENIOR_MANAGER /
MANAGEMENT / HR / ADMIN`, plus legacy `EMPLOYEE` == `JUNIOR`), PMG department
scope (Mechanical bands), the task-management system (List / Board / Calendar
/ Gantt, subtasks, checklists, comments, activity feed, time tracking, tags,
estimates, calendar events), the clean-aesthetic UI redesign across the
high-traffic screens, Git LFS for `pca_model.json`, and the full official
documentation set in `docs/official/` (read `docs/official/README.md` first —
SRS §9 has every module's flow, FRS has the `FR-*` items, RUNBOOK has the ops
procedures).

All tasks / time / events / roles / dept-scope migrations are applied to prod
and recorded.

## Pending work (from `docs/reference/rollout-backlog.md`, Phase 3 first)

Do these in order unless the user redirects:

1. **Smoke-test task time-tracking + calendar events on the live API**
   (backend deployed as `fd702da`, not yet exercised end to end): start/stop
   timer, manual minutes, one-running-timer invariant, create/edit/delete a
   calendar event, RLS visibility of an event across two personas.

2. **Dashboard redesign** (`Frontend/src/app/components/.../Dashboard*` /
   the department dashboards' landing). "Good morning {employee name}" then a
   ClickUp-style status-grouped task list (ongoing / overdue / in progress /
   complete / on hold) pulled from the same task set as `/tasks`, highlighted
   by priority + overdue, with a "today" section. Reuse the `tasksApi` and
   `taskMeta.ts` helpers. FRS FR-11.8.40.

3. **Dashboard charts** (Recharts): a pie of the user's task count by project;
   a combo bar + line of committed vs completed per selectable period
   (day / week / month / quarter / 6-month / year). **All chart text
   (axis / legend / labels) must use token text colours and be legible in
   both light and dark mode.** FR-11.8.41–42, NFR-RPT.1.

4. **IA restructure** (`Frontend/src/app/config/navigationConfig.ts` + PMG
   dashboard): remove the "Vendor Master Data" tab from the PMG War Room tab
   strip; add "Master Deliverables" and "Vendor Master Data" as sidebar
   sub-items under "PMG Dashboard"; add a project search bar in the PMG
   sidebar. FR-11.3.90, FR-11.10.5.

5. **Finance dashboard shows PMG projects** — RLS already permits Finance to
   see every project; this is frontend only. Add the project list / picker to
   the Finance Dashboard. FR-11.7.2.

6. **Travel Claims analytics strip** — below the search bar on the Travel
   Claims page, a numbered analytics strip (count, total, billable split, top
   project) that recomputes on every filter change within 300 ms. FR-11.7.4.

7. **Onboarding "System Role" field** — add a role dropdown to the onboarding
   approval flow (`OnboardingFormModal` / the approve path) that creates the
   login `User` with the chosen role. Backend: extend
   `POST /api/employee/approve` to optionally create the `User`. FR-11.1.9–10.
   Note: login Users are currently only created by seed scripts.

8. **Global modal → `ResizableDrawer` conversion** — the primitive is built
   (`Frontend/src/app/components/ui/resizable-drawer.tsx`). Convert every
   `<Dialog>` / `fixed inset-0` modal across ~20 files to the right-side
   resizable drawer pattern. className/JSX only. `EventDialog.tsx`
   deliberately stays a `<Dialog>`.

9. **Invoice OCR** (Finance) — schema (`ProjectFinanceRecord`) and the routes
   (`POST /api/finance/invoice/upload`, `/confirm`) exist. Wire the OCR
   provider, the drag-drop upload modal, the "Scanning document…" state, and
   the pre-filled verification form. SRS §8.5, FR-11.7.10–14. Needs the user
   to pick an OCR provider + budget (PRD open decision 3).

## Lower priority (Track A UI leftovers + Track C)

- `ExportDashboard.tsx` structural pass (27 native `<select>`, 6 `<table>`,
  4 inline modals → primitives), `VendorManagementDashboard.tsx` (3659 L),
  `chat.tsx` (3125 L), the big statutory forms batch — see rollout-backlog
  "Remaining — giants" and "big forms".
- Delete the ~60-line `!important` dark-mode block from
  `Frontend/src/styles/theme.css` (do last, verify dark mode after).
- Design **C14** (QA-QC inspections log — table shells exist as
  `pmg_design_inspections`), **C15** (materials pipeline —
  `pmg_design_materials`), **C16** (clean up orphaned demo code in
  StructuralDashboard).
- `financeController.ts` — two raw-loop `$executeRaw` + a runtime
  `ALTER TABLE` (same pooler anti-pattern as the `26000` bug; empty-table
  only, low urgency).
- `git gc --prune=now` after everyone re-clones post-LFS.

## First step for the session

Read `docs/official/README.md`, then `docs/reference/rollout-backlog.md`,
then start on item 1 (smoke-test) unless the user says otherwise.
