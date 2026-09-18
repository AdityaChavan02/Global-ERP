# UX refresh - implementation plan

Status: PLANNED. Not started. Runs on a branch with a Cloudflare Pages
preview so the user can review before merge.

Scope comes from two user messages (2026-09-04). Eleven workstreams,
grouped: WS1-WS8 are targeted functional/UX fixes, WS9-WS10 are the
global visual refresh, WS11 is the branch + preview mechanics.

Hard rules (from user memory + standing prompt):
- Plain ASCII everywhere: `-`, `...`, `'`, `"`. No em/en dash, no ellipsis
  char, no curly quotes, no nbsp. Commits, code, UI copy, docs.
- No AI-sounding phrasing in product copy or commit messages.
- No `Co-Authored-By: Claude` trailer on commits (history was stripped once).
- `rag_backend/.env` is PROD. No `prisma migrate` / `db push` / seed against
  it. Schema changes for this branch: none needed except WS6 (one nullable
  column-free change - see WS6; it is data-only, no migration).
- Every change must keep `Frontend: npx tsc -b` and `npx vite build` clean,
  and per-file `eslint` not regressing from its baseline count.

---

## 0. Deployment: branch + Cloudflare Pages preview (WS11)

### How the frontend is served

- `Frontend/functions/api/[[catchall]].ts` is a Cloudflare Pages Function
  that proxies every `/api/*` request server-side to
  `https://example.invalid`. The browser only ever talks to
  its own origin, so there is **no CORS and no API-base config** to change
  for a preview.
- Consequence: **a branch preview runs against the PROD API and PROD
  database.** Anything created/edited on the preview is real prod data.
  Test with disposable records and clean up, or test read-only flows.
- Build command (Cloudflare Pages project settings, already configured):
  `cd Frontend && npm ci && npx vite build`, output dir `Frontend/dist`.
- Per RUNBOOK 2.1: "Every branch gets a preview URL; `main` publishes
  production."

### Exact steps for the user to see the preview

1. Claude pushes branch `feat/ux-refresh` to `github.com/{{ORGANIZATION_NAME}}/Global-ERP` (historical — this fork now lives in its own private repo, see `IMPLEMENTATION_PROMPT.md`).
2. Claude opens a PR from `feat/ux-refresh` into `main`.
3. On the PR, the **Cloudflare Pages bot posts a comment** within a few
   minutes with:
   - the per-commit URL `https://<commit-hash>.<project>.pages.dev`
   - the branch alias URL `https://feat-ux-refresh.<project>.pages.dev`
     (branch name, lowercased, non-alphanumerics to `-`, truncated to 28
     chars).
   The PR also shows a **"Cloudflare Pages" check**; click "Details" to open
   the same deployment.
4. Alternative if the bot comment is disabled: Cloudflare dashboard ->
   Workers & Pages -> the Global-ERP Pages project -> **Deployments** tab ->
   filter by branch `feat/ux-refresh` -> open the top deployment -> "Visit".
5. Each new commit pushed to the branch redeploys the **same branch alias
   URL**. Hard-refresh (Ctrl+Shift+R) to skip the browser cache.
6. When approved: **merge the PR to `main`** -> production build runs
   automatically. No manual deploy step for the frontend.

### Branching for this work

- One branch, `feat/ux-refresh`, holds all eleven workstreams so the user
  reviews the whole thing as one coherent change.
- Commit per workstream (or per logical sub-step) with plain messages, so
  the PR history is legible and any single piece can be reverted.
- Do NOT merge to `main` without explicit user say-so on this branch.

---

## 1. Current visual system audit (read before touching WS9/WS10)

All tokens live in two files, layered: `Frontend/src/styles/theme.css`
(colour) then `Frontend/src/styles/aesthetic.css` (type, spacing, elevation,
motion, chart palette).

### 1.1 Colour tokens - light (`theme.css` `:root`, lines 3-43)

| token | value | role |
|---|---|---|
| `--background` | `#f8f8f8` | app canvas (page behind cards) |
| `--foreground` | `#0f1521` | primary text (near-black, slight blue) |
| `--card` | `#ffffff` | card / panel / input surface |
| `--popover` | `#ffffff` | menus, dropdowns, dialogs |
| `--primary` | `#010073` | brand indigo (used sparingly) |
| `--secondary` | `#eceef1` | secondary button / chip fill |
| `--muted` | `#f0f1f4` | muted fill |
| `--muted-foreground` | `#52596a` | secondary text |
| `--accent` | `#eceef1` | hover fill |
| `--border` | `#e4e6ea` | **the one hairline used everywhere** |
| `--input` | `#dfe2e7` | input border |
| `--input-background` | `#ffffff` | input fill |
| `--ring` | `#010073` | focus ring |
| `--sidebar` | `#ffffff` | every left rail surface |
| `--sidebar-border` | `#e4e6ea` | sidebar hairlines |
| `--sidebar-accent` | `#eceef1` | sidebar hover fill |
| `--table-header` | `#f1f2f5` | `<thead>` row fill, product-wide |

Dark palette (`theme.css` `.dark`, lines 45-75) is a separate set and is
**out of scope for this refresh** - do not touch dark values.

### 1.2 Every faint line / border in the shell (catalogue)

- `theme.css:131-135` - `@layer base * { @apply border-border ... }`: the
  global default border colour for any element that gets a border utility.
- `theme.css:202-204` - **`.light * { border-color: #e4e6ea !important }`**:
  a blanket `!important` that forces EVERY border in light mode to the same
  grey. This is the single biggest reason the UI reads flat: no component
  can carry a lighter, tinted, or stronger edge. WS9 must narrow this.
- `theme.css:220-229` - `.dark * { border-color: var(--border) !important }`
  - dark equivalent, leave alone.
- `aesthetic.css:60` - `--shadow-flat`:
  `0 1px 2px rgba(17,17,34,0.035), 0 1px 1px rgba(17,17,34,0.02)` - a
  whisper. Applied to every `Card`.
- `aesthetic.css:61` - `--shadow-raised` (card hover).
- `aesthetic.css:62` - `--shadow-overlay` (menus, dialogs, drawers).
- `aesthetic.css:63` - `--shadow-inset`:
  `inset 0 6px 14px -10px rgba(17,17,34,0.14), inset 0 1px 0 0 rgba(17,17,34,0.03)`
  - the recessed "well" on `<main>`.
- `aesthetic.css:66` - `--shadow-drawer-left` (right-side panels).
- `aesthetic.css:224-227` - `table thead th { background-color:
  var(--table-header); font-weight: var(--fw-bold); }` - product-wide, low
  specificity (0,0,3) so any table with its own header class wins.
- `AppShell.tsx:20-23` - `<main style={{ boxShadow: var(--shadow-inset) }}
  className="... bg-background">`. Parent `div` line 19 also `bg-background`.
- `TopNavbar.tsx:9` - `<header class="h-16 border-b border-border bg-card ...">`.
- `LeftSidebar.tsx:213` - `border-r border-sidebar-border bg-sidebar`.
- `LeftSidebar.tsx:217` - logo strip `h-16 border-b border-sidebar-border`.
- `LeftSidebar.tsx:300` - user footer `border-t border-sidebar-border`.
- `LeftSidebar.tsx:95, 169` - nested nav rails
  `border-l border-sidebar-border ml-4 pl-2` (this is the faint vertical
  line down the left of an expanded nav group).
- `ui/card.tsx:10` - `Card`:
  `bg-card ... rounded-card border shadow-flat hover:shadow-raised
  transition-[box-shadow,border-color] duration-base ...`.
- `ui/table.tsx:26` - `TableHeader`: `bg-table-header [&_tr]:border-b`.
- `ui/table.tsx:60` - `TableRow`: `hover:bg-muted/40 ... border-b`.
- `ui/table.tsx:73` - `TableHead`: `text-foreground h-10 px-3 text-caption
  font-bold`.
- `ui/input.tsx:11` - `Input`: `border-input ... bg-input-background`,
  focus `focus-visible:border-ring focus-visible:ring-ring/50 ring-[3px]`.
- `ui/badge.tsx:8` - base `rounded-pill border px-2 py-0.5 text-overline`;
  `success/warning/critical` variants are `border-transparent bg-*-soft
  text-*` (the pale pastel pills).
- `ui/sidebar.tsx:477` - `sidebarMenuButtonVariants` base: `rounded-md p-2
  text-sm`, active `data-[active=true]:bg-sidebar-accent
  data-[active=true]:font-medium`. (LeftSidebar overrides active to
  `bg-primary/10 text-primary font-semibold`.)

### 1.3 Type system (`aesthetic.css`, lines 11-228)

- Font: `Montserrat` (`--font-sans`, theme.css:5).
- Roles (component classes, lines 166-214): `text-display`, `text-page-title`
  (semibold, `--primary`? no - inherits `text-foreground`), `text-section`
  (semibold), `text-body`, `text-label` (semibold), `text-caption`,
  `text-overline` (uppercase, tracked), `text-metric` (semibold, tabular).
- `PageContainer.tsx:11` - page `<h1 class="text-page-title text-foreground
  mb-6">` - near-black. This is a lever for WS10 (tint to `--primary` or a
  richer ink).

### 1.4 Motion (`aesthetic.css`, lines 230-301)

- `.flow-children > *` - staggered settle-in for direct children of a page
  wrapper (`PageContainer`, some pages). Delays 0..205ms, capped.
- `.route-enter` - `global-erp-fade` on route swap (`AppShell.tsx:24`).
- `prefers-reduced-motion` block at 287 kills all of it.
- Transitions are targeted (theme.css:141-148): only interactive elements
  and `[data-slot]` transition, not `*`. Keep it that way (a universal
  transition was a documented perf problem).

---

## 2. WS1 - Onboarding status: text pills -> icons

**File:** `Frontend/src/app/components/hrms/OnboardingHrms.tsx`
(candidate table, lines ~494-745).

### Current state (observed)

Seven columns: Candidate, Department, Onboarding form, ESI form 1,
EPF form 11, Nomination (form 2), Documents.

Each form column renders a **text pill** then a row of action links:
- Onboarding form (522-550): pill `Saved to Master` (green,
  `bg-good-soft text-good border-good/20`) or `Submitted` (amber,
  `bg-warn-soft text-warn border-warn/20`); links `Review`, `PDF`.
  If no submission: grey pill `Pending Form`.
- ESI / EPF / Nomination (552-706): pill `Checked` (green) or `Submitted`
  (amber); links `Review & PDF`, `Mark Checked`. No form: `Pending Form`.
- Documents (708-735): green pill `Uploaded`; links `Aadhar`, `PAN`,
  `Cancelled Check` (each a `ZstdDocumentLink`).

Pill class in every case:
`inline-flex items-center px-2 py-0.5 rounded-field text-caption
font-medium border max-w-max <colour-pair>`.

So a fully-progressed row shows five pale-green word-pills stacked with the
"Checked / Checked / Checked / Saved to Master / Uploaded" text - visually
noisy, low information density.

### Change

Replace each text pill with **one status icon** (16px, `title` +
`aria-label` carrying the words for hover + screen readers). Keep every
action link exactly as is.

Icon mapping (lucide, already a dependency):

| state | icon | colour |
|---|---|---|
| Saved to Master / Checked / Approved | `CircleCheck` (filled feel: `CheckCircle2`) | `text-good` |
| Submitted / awaiting review | `Clock` | `text-warn` |
| Uploaded (documents present) | `Paperclip` or `FileCheck2` | `text-good` |
| Pending Form / not started | `CircleDashed` | `text-muted-foreground/50` |

Layout: icon sits where the pill was (top of the stacked cell), same
`flex flex-col gap-1.5`. Add a `<span className="sr-only">` with the label
text as a belt-and-braces for a11y beyond `title`.

Optional nicety (do it): a shared tiny component in the file,
`StatusDot({ state }: { state: "done" | "pending" | "none" })`, so the four
form columns use one implementation.

### Verify

- All five form/doc cells now show an icon, hover shows the old wording.
- "Mark Checked" still transitions the icon good on success.
- `tsc -b`, `vite build`, eslint(OnboardingHrms) not regressed (file has
  ~22 pre-existing `any` - do not add more).

---

## 3. WS2 - Onboarding "System role (login)" header strip

**File:** `Frontend/src/app/components/hrms/OnboardingHrms.tsx` lines
~469-493 (the strip), plus state `approveRole` / `approveLoginEmail`
(75-76), the approve call `saveSubmission` (~240-260, uses
`systemRole: approveRole`), and the review modal mount (~772-787).

### What it does (answer to "what does the second image do?")

It is **not dead**. It is the login-creation control for candidate
approval:
- HR picks a "System role (login)" and optionally a "Login email".
- When HR then opens **Review** on a candidate's onboarding form and saves
  it to Master, `approveOnboardingForm(submissionId, empNo, { systemRole,
  loginEmail })` fires. If `systemRole` is set (not "No login"), the backend
  **also creates that person's Global-ERP login** with that role and returns
  temp credentials (shown in the green "Login created" banner, lines
  450-467).

The problem is placement: it is a **global** control sitting as a
table-header strip, but the action it feeds is **per-candidate**. HR sets a
role, forgets, approves a different candidate with the wrong role.

### Change

1. **Move** the "System role (login)" `Select` and "Login email" `Input`
   into the review/approve step itself, so the choice is made per candidate
   at the moment of approval:
   - The review modal is `OnboardingFormModal` (line 773). Check whether it
     exposes a footer/extra-fields slot. If yes, render the two fields
     there. If not, add a small **confirm step**: after "Save to Master"
     succeeds, show an inline panel on that row (or a tiny dialog) - "Create
     a Global-ERP login for this person? Role: [select]  Email: [input]
     [Skip] [Create login]" - calling the same `approveOnboardingForm`
     path. Keep the existing `createdLogin` banner behaviour.
   - Default the role `Select` to "No login" (unchanged default).
2. **Replace** the header strip with a **candidate search box**:
   - `filteredCandidateRows` (line 164) is currently
     `useMemo(() => candidateRows, [candidateRows])` - a passthrough.
   - Add `const [candidateSearch, setCandidateSearch] = useState("")` and
     make `filteredCandidateRows` filter `candidateRows` by name / email /
     department (case-insensitive `includes`).
   - The strip becomes: `<div class="p-4 border-b border-border">` with one
     `<Input placeholder="Search candidates by name, email or department"
     value={candidateSearch} onChange=...>` and a result count
     ("N candidates").
   - Keep the `overflow-x-auto` wrapper below it untouched.
3. Remove `approveRole` / `approveLoginEmail` module-level state only if
   fully relocated; otherwise keep them but drive them from the new
   per-candidate UI.

### Verify

- The header row is now a search field; typing filters the table live.
- Approving a candidate still offers login creation, now per candidate, and
  the "Login created" banner still appears with temp credentials.
- No candidate can be approved with a stale global role by accident.

---

## 4. WS3 - Sidebar restructure (HR Management)

**Files:** `Frontend/src/app/config/navigationConfig.ts`
(`HR_MANAGEMENT_GROUPS`, lines 95-141) and
`Frontend/src/app/components/shell/LeftSidebar.tsx`
(`NestedCollapsibleNavGroup`, lines 110-185).

### Current state (observed)

Inside the "HR Management" collapsible, `NestedCollapsibleNavGroup` renders
each `NavGroup` as: an uppercase muted label
(`text-caption font-semibold text-muted-foreground uppercase tracking-wider
px-2 py-1.5`, line 168) then its items under a
`border-l border-sidebar-border ml-2 pl-2` rail (line 169).

Groups today, in order:
1. **Onboarding**: HR Dashboard, Employee Master, Onboarding, Agreements,
   Offer Letters
2. **Recruitment**: Interview Tracker, Interview Applications, Interview
   Feedback
3. **Employment**: Salary & Payroll ... Policy Configuration
4. **Separation**: Exit Checklist ... Full & Final Settlement

### Target state (from user)

Inside "HR Management":
1. **HR Dashboard** - flat item, no group label, no rail
2. **Employee Master** - flat item, no group label, no rail
3. **Recruitment** group (Interview Tracker, Interview Applications,
   Interview Feedback) - **moved above Onboarding**
4. **Onboarding** group - now just: Onboarding, Agreements, Offer Letters
5. **Employment** group - unchanged
6. **Separation** group - unchanged

### Change

In `navigationConfig.ts`:
- Give `HR_MANAGEMENT_GROUPS` a leading pseudo-group with `label: ""` (or a
  new `flat: true` flag) containing `hr-dashboard` and `hr-employees`.
- Reorder: flat, then `hr-recruitment-group`, then a trimmed
  `hr-onboarding-group` (drop `hr-dashboard` + `hr-employees`), then
  employment, then exit.
- Keep the `visible` predicates as they are (`isHr`,
  `canReadEmployeeMaster`).

In `LeftSidebar.tsx` `NestedCollapsibleNavGroup` (lines 163-179):
- When `group.label` is empty (or `group.flat`), render its items directly
  with **no uppercase label div and no `border-l` rail** - just the
  `NavButton`s at the same indent as a group label would start.
- Everything else (the collapsible "HR Management" parent, active states)
  stays.

### Verify

- HR user sees: HR Dashboard, Employee Master (flat), then RECRUITMENT,
  then ONBOARDING, then EMPLOYMENT, then SEPARATION.
- Non-HR users unaffected (predicates unchanged).
- Collapsed sidebar (`w-16`) still works.

---

## 5. WS4 - Interview Tracker: confirm role-centric flow + widen table

**File:** `Frontend/src/app/components/hrms/RecruitmentTracker.tsx`,
`Frontend/src/app/services/recruitmentApi.ts`,
`rag_backend/src/controllers/recruitmentController.ts`.

### Already built (last session, live on prod)

The role-centric flow the user is asking for **already exists** and is
deployed (`RecruitmentRole` model, migration `20260904180000`, commits
`cf01be3`/`1dbf0a9`). The user has probably not seen it because prod
frontend only just rebuilt. On the branch it will be visible. Confirm it
does what they describe:
- "Roles" tab lists roles (`RolesTable`, lines 338-385). "New role" ->
  `NewRoleDialog` (405-468).
- Click a role -> per-role candidate table (lines 244-308) + stage filter +
  search + "Add candidate" (`AddCandidateDialog`, 862-964, inherits the
  role's title/department).
- Rounds process unchanged (`CandidateDetail` / `RoundCard`, 558-858).

### Gap to close: "all data in the horizontal scrolling table"

The per-role candidate table today has only 5 columns (Candidate,
Department, Stage, Rounds, Updated) and already has `overflow-x-auto`
(line 245) but never overflows. Widen it to a real data grid:

Add columns: Source, Phone, Email (own column, not stacked under name),
Expected CTC, Offered CTC, Application form (status badge),
R1 / R2 / R3 interviewer + scheduled date (or keep the round-dots column
and add a "Next interview" column with the soonest `scheduledAt`),
Feedback received (count of `submissions` with `formType ===
"interview_feedback"` and `submittedAt`).

- Use `min-w-[<n>]` on the `<table>` so it actually scrolls on a normal
  viewport.
- Sticky first column (Candidate) is a nice-to-have: `sticky left-0
  bg-card z-10` on the first `<th>`/`<td>`.
- Keep the row click -> `CandidateDetail` behaviour.

### Verify

- Table scrolls horizontally, first column readable throughout.
- Numbers use `.tabular`.
- No change to round scheduling / outcome logic.

---

## 6. WS5 - Role shown next to candidate name in the HR pipeline

**Files:** `RecruitmentTracker.tsx` (candidate table row ~272-275;
`FormsLog` ~533-536; `CandidateDetail` ~598-604).

### Current state

- Candidate table row: `{c.name}` then muted `{c.positionTitle} - {c.email}`
  - role is present but as low-contrast run-in text.
- `FormsLog`: `{r.candidateName}` + muted ` - {r.positionTitle}` - same.
- `CandidateDetail` header: `{candidate.positionTitle}{department}` muted.

### Change

Make the role a **distinct chip** next to the name everywhere a candidate
is listed:
- `<span class="text-label text-foreground">{c.name}</span>` then a
  `<Badge variant="outline" class="ml-2">{c.positionTitle}</Badge>`.
- Keep email on its own muted line.
- Apply in: the per-role candidate table, `FormsLog`, `CandidateDetail`
  header, and any candidate list in `SubmissionDetailDrawer` if it shows one.

If a cross-role "all candidates" pipeline view is wanted later, the chip is
what makes it readable - note it as a follow-up but do not build it now
unless the user asks.

### Verify

- Every place a candidate name appears, the role is a visible chip.

---

## 7. WS6 - Reconsider a rejected candidate ("give one more chance")

**Files:** `rag_backend/src/controllers/recruitmentController.ts`,
`rag_backend/src/routes/recruitment.routes.ts`,
`Frontend/src/app/services/recruitmentApi.ts`,
`RecruitmentTracker.tsx` (`CandidateDetail`, and optionally `RoundCard`).

### Current state (observed)

- `recruitmentController.ts:355-395` `setRoundOutcome`: outcome "Rejected"
  sets that round `status: "Rejected"` and the candidate `stage:
  "Rejected"` (line 383).
- `RoundCard` (line 820): a round with status "Cleared" or "Rejected"
  renders read-only (interviewer + scheduled time), no way back.
- `EDITABLE` for `updateCandidate` (line 231) already includes `stage`, so
  a raw stage PATCH is possible but leaves the rejected round blocking.
- No schema change needed: `stage` and round `status` are plain string
  columns. **No migration.**

### Change

**Backend** - new endpoint
`POST /api/recruitment/candidates/:id/reconsider`:
- Guard: only when `candidate.stage` is `"Rejected"` or `"Withdrawn"`,
  else 400.
- Action in one `db(req).$transaction`:
  - set candidate `stage: "Screening"` (back to an active early stage);
  - for every round with `status: "Rejected"`, reset to `status:
    "Pending"`, clear `outcome` (null), keep `scheduledAt` (HR can
    re-schedule) - or null it, decide during build; keep interviewer info.
  - append to `candidate.notes`: `"\n[Reconsidered <YYYY-MM-DD> by
    <req.user empno>]"`.
- RLS: `recruitment_candidates` / `recruitment_candidate_rounds` writes are
  already `rls.is_hr()`. No RLS change.
- Return the refreshed candidate (same shape as `getCandidate`).
- Add the route in `recruitment.routes.ts` near the other
  `candidates/:id/...` routes.

**Frontend**:
- `recruitmentApi.reconsiderCandidate(id: string)` ->
  `POST /recruitment/candidates/${id}/reconsider`.
- In `CandidateDetail`, when `candidate.stage === "Rejected" ||
  candidate.stage === "Withdrawn"`, render in the footer action row
  (near line 632) a button:
  `<Button size="xs" variant="secondary" onClick={confirmReconsider}>
  <RotateCcw /> Give another chance</Button>`.
- Confirm via a small `Dialog` ("Move <name> back into the pipeline? Their
  rejected rounds reopen as 'to schedule'.") then call the API, `onPatch`
  the result, `notify.success("Candidate back in the pipeline.")`.
- Optional: in `RoundCard`, when `round.status === "Rejected"`, a small
  "Reopen round" ghost button that calls the same endpoint (or a
  round-scoped variant). Keep scope minimal - candidate-level is enough.

### Verify

- Reject a candidate (all the way to stage Rejected), then "Give another
  chance" -> stage becomes Screening, the rejected round shows "to
  schedule" again, note recorded.
- Non-rejected candidates never show the button.
- `flow-test-hiring.mjs`: add 2-3 assertions (reject -> reconsider ->
  stage check). Run all four flow tests, keep green.

---

## 8. WS7 - Tasks list: full inline editing + fast inline add

**File:** `Frontend/src/app/components/tasks/TaskListView.tsx` (frontend
only - backend already supports every field).

### Current state (observed)

- `GRID` (line 35): `grid grid-cols-[1fr_130px_120px_100px_150px]` -
  Name / Assignee / Due date / Priority / Status.
- Only **Status** is inline-editable (a borderless `Select`, lines
  109-129). Name/Assignee/Due/Priority are display-only; clicking the
  title calls `onOpen(task.id)` to open the drawer.
- Inline add exists but **title only**: `addingIn` / `newTitle` state, one
  `<Input>` per status group (lines 238-249), Enter or blur ->
  `tasksApi.create({ title, status, projectId })`, then exits add mode.

### Backend support (confirmed)

- `PATCH /api/tasks/:id` `EDITABLE_FIELDS` = title, description, status,
  priority, projectId, startDate, dueDate, timeEstimateMinutes, tags,
  orderKey (`rag_backend/src/routes/tasks.routes.ts:159`).
- `PUT /api/tasks/:id/assignees` `{ employeeIds }` (line 206).
- `tasksApi.update(id, Partial<Task>)`, `tasksApi.setAssignees(id,
  employeeIds[])` already exist in `tasksApi.ts`.

### Change - make every cell editable in place

- **Name**: click the title -> swap to a controlled `<input>` (same
  typography), Enter or blur -> `tasksApi.update(id, { title })` then
  `onReload()`; Escape reverts. Keep the status dot, checklist chip,
  subtask count to the right.
- **Assignee**: click the `AssigneeStack` -> a `Popover` with a `Command`
  list of `directory` (search by name), multi-select with checkmarks;
  on close -> `tasksApi.setAssignees(id, selectedIds)` then `onReload()`.
  Reuse the pattern from `ui/combobox.tsx` (Popover + Command) but
  multi-select.
- **Due date**: click -> `Popover` with `ui/date-picker` `DatePicker`;
  choose -> `tasksApi.update(id, { dueDate })`. A "clear" affordance sets
  `null`.
- **Priority**: click the flag -> small borderless `Select` of
  `NONE/LOW/MEDIUM/HIGH/URGENT` (keys of `PRIORITY_META`), same borderless
  treatment as the status `Select`; choose -> `tasksApi.update(id,
  { priority })`.
- **Status**: unchanged (already inline).
- Keep a dedicated **"open detail"** affordance: an expand icon that
  appears on row hover (`opacity-0 group-hover:opacity-100`) calling
  `onOpen(task.id)`. The title click no longer opens the drawer.

### Change - fast inline add

- After a successful inline create, **stay in add mode** with the input
  cleared and focused, so HR/PM can type task after task, Enter after each.
  Escape (or blur with empty input) exits.
- Newly created rows should appear without a jarring full reload if
  feasible: `onReload()` is acceptable for v1; optimise later.
- Optional: `Tab` from the title input moves focus to an inline priority
  quick-pick before submit. Nice-to-have, not required.

### Change - spacing (part of WS8, done here too)

`TaskListView` root is `rounded-card border border-border bg-card
overflow-hidden` (line 207). No change needed inside; the gap is added in
`TasksPage` (WS8).

### Risks

- React Compiler `react-hooks/preserve-manual-memoization`: this file uses
  `useMemo` for `dir` and `groups`. If adding per-cell edit state creates
  new `useCallback`/`useMemo` that the compiler cannot preserve, **remove
  the manual memo** and let the compiler handle it (same fix as
  RecruitmentTracker last session). Baseline: run
  `eslint src/app/components/tasks/TaskListView.tsx` first, record the
  count, do not regress.
- `set-state-in-effect`: do not add effects that call setState on mount for
  this.

### Verify

- Every column edits in place and persists (reload the page, value stuck).
- Inline add lets you add 3 tasks in a row without re-clicking "Add task".
- Drawer still reachable via the hover expand icon.
- `tsc -b`, `vite build`, eslint not regressed.

---

## 9. WS8 - Space between the view tabs and the table header

**File:** `Frontend/src/app/components/tasks/TasksPage.tsx` lines 121-159.

### Current state (observed)

- View tabs row (line 122): `<div class="flex items-center gap-1 border-b
  border-border -mb-px">`. The `-mb-px` pulls the next block up to overlap
  the 1px border.
- Immediately after (line 137+) the view renders (`TaskListView` etc.) with
  no top margin, so the List view's own `border` sits right under the tab
  underline - cramped, as the screenshot shows.

### Change

- Remove `-mb-px` from the tabs row.
- Wrap the view switch (lines 137-159) in a `<div class="mt-5">` (or add
  `mt-5` to each view's container). 20px of air between the tab underline
  and the table card.
- If the page wrapper uses `flow-children`, ensure the new wrapper is a
  direct child so the stagger still reads.

### Verify

- Clear visual gap between "List / Board / Calendar / Gantt" and the table
  header row, matching the spacing rhythm elsewhere.

---

## 10. WS9 - Background inversion + subtle glass (GLOBAL, light mode only)

**Files:** `Frontend/src/styles/theme.css`,
`Frontend/src/styles/aesthetic.css`, `ui/card.tsx`, `AppShell.tsx`
(inset well), spot checks across dashboards.

### User intent

"Reverse the background: the core website background and main area = pearl
white; the card option above it = off-white; with a border shadow in a
glassmorphism effect, very subtle - feelable, not noticeable, for a little
pop."

Today it is the opposite: canvas is off-white `#f8f8f8`, cards are pure
white `#ffffff`.

### Token changes (light only - `theme.css` `:root` AND `.light` block,
lines 3-43 and 184-204)

| token | from | to | note |
|---|---|---|---|
| `--background` | `#f8f8f8` | `#fdfdfd` | pearl white canvas + main area |
| `--card` | `#ffffff` | `#f4f5f7` | off-white raised surface |
| `--popover` | `#ffffff` | `#ffffff` | keep menus/dialogs crisp white so they pop off the off-white |
| `--input-background` | `#ffffff` | `#ffffff` | keep fields white -> reads as "editable" against off-white cards |
| `--secondary` | `#eceef1` | `#e9ebef` | nudge so chips still separate from the new `--card` |
| `--muted` | `#f0f1f4` | `#eceef1` | keep a step between muted and card |
| `--table-header` | `#f1f2f5` | `#eef0f4` | slightly cooler, still reads as a header band on off-white cards |
| `--sidebar` | `#ffffff` | `#fdfdfd` | sidebar = canvas, recedes (one product surface) |
| `--border` | `#e4e6ea` | `#e6e8ec` | a hair lighter now that shadow does more work |

Keep `--foreground`, `--primary`, semantic colours as-is here (WS10 tunes
type colour).

### The `.light * { border-color: !important }` blanket (theme.css:202-204)

This is the blocker for any "glass edge". Options, pick during build:
- **Preferred:** narrow it to only the legacy grey utilities it was meant
  to fix: replace `.light * { border-color: #e4e6ea !important }` with
  targeted rules like
  `html:not(.dark) .border-gray-100, html:not(.dark) .border-gray-200,
  html:not(.dark) .border-gray-300 { border-color: var(--border); }`
  (some already exist at lines 263-266 - extend those, drop the blanket).
- Then components that opt into a tinted/lighter edge actually get it.
- Regression watch: a handful of old screens relied on the blanket to give
  borderless divs a visible edge. QA the dashboards after removing it.

### Glass effect on `Card` (`aesthetic.css` + `ui/card.tsx:10`)

Add a token `--shadow-glass` (light):

```
--shadow-glass:
  0 1px 2px rgba(17, 17, 34, 0.04),
  0 8px 24px -16px rgba(17, 17, 34, 0.10),
  inset 0 1px 0 rgba(255, 255, 255, 0.7),
  0 0 0 1px rgba(17, 17, 34, 0.035);
```

- The `inset 0 1px 0 rgba(255,255,255,0.7)` is the top light-catch that
  reads as "glass". The `0 0 0 1px` is a hairline ring that lets us drop
  the literal `border` on the card (or keep border + ring, test both).
- Register it in the `@theme inline` block (like `--shadow-flat` etc.).
- `ui/card.tsx`: `shadow-flat` -> `shadow-glass`; keep
  `hover:shadow-raised`. Consider `bg-card/80 backdrop-blur-[2px]` ONLY if
  the card sits over content that benefits (dashboards over the canvas) -
  test perf; if any jank, drop the blur and keep the light-edge shadow
  (the "feelable not noticeable" brief is satisfied by the shadow alone).
- Dark `--shadow-glass`: mirror `--shadow-flat` dark plus a
  `inset 0 1px 0 rgba(255,255,255,0.03)`. Keep dark subtle.

### `<main>` inset well (`AppShell.tsx:20-23`)

With a pearl main area the `--shadow-inset` well is now inverted-feeling
(dark inset on light). Re-tune `--shadow-inset` lighter, or remove the
`style={{ boxShadow }}` from `<main>` and let the sidebar/topbar borders
define the frame. Decide by eye on the preview.

### Verify (this is the high-risk workstream)

- Walk every top-level route on the preview: Dashboard, each department
  dashboard, PMG (all 7 tabs), Finance (4), all HRMS pages, Tasks (4
  views), Channels, AI Chat, Admin.
- Check: no white-on-white or grey-on-grey text; inputs still look
  editable; cards still separate from the canvas; tables still read; the
  glass edge is present but you have to look for it.
- `prefers-reduced-motion` and dark mode unaffected.
- No new console errors; `vite build` clean.

---

## 11. WS10 - "Less dull, more fresh" (subtle vibrancy, light mode)

**Files:** `theme.css`, `aesthetic.css`, `PageContainer.tsx`,
`LeftSidebar.tsx`, `ui/table.tsx`, dashboard chart configs.

### Reference images (images 5-12 in the user message)

Images 6-12 are **ClickUp's own UI** shown as a polish/vibrancy reference,
not a feature spec. Do NOT build "Skills", "Meetings", "Inbox", "Assigned
Comments", "Spaces", the nested "My Tasks > Assigned to me > Today &
Overdue" tree, etc. Take from them only: coloured/!mono nav icons, a clear
active-item treatment (left accent bar + filled pill), grouped nav with
counts, generous rounded hit areas, a bit of warmth.

### Levers (all subtle, all reversible via tokens/classes)

1. **Page titles get brand colour.** `PageContainer.tsx:11`
   `text-foreground` -> `text-primary` (or a new `--ink-strong: #0b1220`
   for body headings and `--primary` reserved for the H1). Try
   `text-primary` first - it is the single highest-impact "this feels
   designed" change.
2. **Active nav item.** `LeftSidebar.tsx` `NavButton` active class:
   add a left accent bar - `relative before:absolute before:left-0
   before:top-1 before:bottom-1 before:w-0.5 before:rounded-full
   before:bg-primary` plus the existing `bg-primary/10 text-primary
   font-semibold`. Bump fill to `bg-primary/[0.12]`.
3. **Nav group labels** (`NestedCollapsibleNavGroup` line 168): keep
   uppercase but tint `text-primary/60` instead of `text-muted-foreground`.
4. **Table header band.** `ui/table.tsx` `TableHeader` /
   `aesthetic.css:224` `table thead th`: add a `box-shadow: inset 0 -1px 0
   var(--primary)` on the thead (a 1px brand underline) OR tint
   `--table-header` cooler (already in WS9). Pick one, not both.
5. **Metrics in brand.** `.text-metric` (aesthetic.css:208) - the big
   numbers on dashboards - set `color: var(--primary)` (or leave the class
   and apply `text-primary` on the metric elements in dashboards). These
   are the "happy to look at" moments.
6. **Muted text warmth.** `--muted-foreground` `#52596a` -> `#586074`
   (a touch warmer/bluer, still AA on every surface - verify contrast).
7. **Card hover.** `ui/card.tsx`: on interactive cards add
   `hover:border-primary/20` (now possible once the border blanket is
   gone) and a 1px `translate-y`(`hover:-translate-y-px`) with the existing
   shadow lift. Only where the card is a link/action.
8. **Charts actually use the palette.** Dashboards (`DashboardHome.tsx`
   `leaveChartConfig` uses only `--chart-1`; same pattern in
   `MyDashboardHrms`, `HRDashboard`, department dashboards). Rotate through
   `--chart-1..6` per series. The palette already exists
   (`aesthetic.css:88-93`), it is just unused.
9. **Status pills** (`ui/badge.tsx` success/warning/critical): bump one
   notch of saturation in light - `--good #1b7f5c` -> `#15805a`,
   `--good-soft #e6f4ee` -> `#e2f3ec`, similar for warn/crit. Small.
10. **Micro-motion.** Row hover on tables: `transition-colors` already
    there; add nothing heavy. Buttons: ensure `:active` gives a 1px press
    (`active:translate-y-px`). Keep `flow-children` as is.

### Do NOT

- Change the font (Montserrat stays).
- Add a gradient hero, coloured section backgrounds, or emoji.
- Touch dark mode values.
- Add a universal `* { transition }` (documented perf problem).

### Verify

- Side-by-side (main prod vs preview): the preview reads warmer, more
  "designed", but a stakeholder would not call it a different product.
- Contrast: run the page titles, muted text, and pills through a contrast
  check - all >= AA.

---

## 12. Global QA checklist (before asking the user to review)

- [ ] `cd Frontend && npx tsc -b` clean
- [ ] `cd Frontend && npx vite build` clean
- [ ] `cd Frontend && npx eslint src` - no increase vs the baseline
      captured at the start of the branch (record it in the first commit
      message or here)
- [ ] `cd rag_backend && npx tsc --noEmit` clean (WS6 only)
- [ ] Backend flow tests (scratch DB): `flow-test-hiring.mjs` (+ new
      reconsider assertions), `flow-test-hr-modules.mjs`,
      `flow-test-notifications.mjs`, `flow-test-approval-race.mjs` - all
      green
- [ ] `cd rag_backend && npx vitest run` - `5 failed | 151 passed | 30
      skipped` unchanged (the 5 are pre-existing RLS-infra failures)
- [ ] Manual walk of every route on the CF preview (see WS9 verify list)
- [ ] Dark mode spot check - unchanged
- [ ] Mobile / narrow viewport - sidebar collapse, tables scroll, no
      horizontal body scroll

## 13. Commit / PR plan

Branch: `feat/ux-refresh` off `main`.

Commits (plain messages, no AI trailer):
1. `chore: branch baseline - record eslint counts`
2. `feat(hr): onboarding status icons` (WS1)
3. `feat(hr): per-candidate login role at approval + candidate search` (WS2)
4. `feat(nav): flat HR dashboard/master, recruitment above onboarding` (WS3)
5. `feat(recruitment): wide horizontal candidate table` (WS4)
6. `feat(recruitment): role chip on every candidate listing` (WS5)
7. `feat(recruitment): reconsider a rejected candidate` (WS6, backend+fe+tests)
8. `feat(tasks): inline-edit every cell, fast inline add` (WS7)
9. `fix(tasks): space between view tabs and table` (WS8)
10. `feat(ui): pearl canvas, off-white cards, subtle glass edge` (WS9)
11. `feat(ui): brand-tinted titles, active nav bar, chart palette` (WS10)
12. `docs: ux-refresh notes`

PR into `main`, Cloudflare posts the preview. Do not merge without user
sign-off.
