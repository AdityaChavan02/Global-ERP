# Rollout backlog — Track A (UI), Track B (infra), Track C (Design Dept)

Living checklist so nothing is dropped. Tick items as they land; keep the
"deferred decisions" section current.

Last updated: 2026-09-02. C1-C3 done (local only). Also this session: a
clean/open design pass (--shadow-flat none, airier tables, quiet sidebar
active state, +page gutter) + tables-scroll fix + smaller small-text scale.

### 2026-09-03 (later) — HR modules epic queued ahead of the Phase 3 backlog

User redirected: build the HR feature set first, then the UI-fix batch, then
one merge to `main`. Full plan in [`hr-modules-plan.md`](hr-modules-plan.md),
source forms in [`hr-forms/`](hr-forms/). Order:

- **Phase A** DONE (commit `f13530a`). HR Dashboard at `/hrms/dashboard`
  (HR nav, Onboarding group): stat row + department headcount + employee
  status + employment type + gender charts, all token colours. New endpoint
  `GET /api/employees/stats` (HR only). Removed the two charts from the
  Admin Dashboard Master Employee tab.
- **Phase B** DONE in code (commit `c5624d3`), NOT yet on prod. New tables
  `recruitment_candidates` / `interview_rounds` /
  `recruitment_form_submissions`; RLS = `rls.is_hr()` only; routes
  `/api/recruitment/*` (HR) + `/api/public/recruitment-form/:token`
  (bypass). Migration folder `20260903140000_recruitment_interview_tracker`
  (migration.sql blob sha256 `16f5ca44a03010104b6311791bf8f9e974f718a78404efd8e422bfef6bf75b5a`).
  Verified on the scratch DB. **User to apply to prod per RUNBOOK §5.**
- **Phase C** Recruitment frontend: Interview Tracker (3 gated rounds,
  per-round interviewer + date/time, counts), Interview Application form
  (emailed, logged), Interview Feedback form (emailed to interviewer). Wires
  into the existing offer-letter -> candidate-portal -> employee-approve back
  half.
- **Phase D** Exit forms (Handover, No Dues, Full & Final Settlement) under
  Exit Process via one `ExitCase` umbrella; move IT Asset Issuance to the
  Employment group.
- **Phase E** the UI-fix batch: login always light; no full-UI refresh on
  save (~26 files); animation/jank pass on `theme.css`; remove the black
  input boxes + real placeholders; tables fit width / scroll inside only;
  em-dash sweep (incl. mojibake `â€”`). Then merge to `main`.

Item 1 smoke test result below still stands; calendar events remain blocked
on the prod RLS re-apply (user running it).

### 2026-09-03 (later) — item 1 smoke test: task time-tracking PASS, calendar events BLOCKED

Ran a live-API smoke test against `https://example.invalid`
(personas: `karan.singh.demo` / `sneha.kulkarni.demo` / `mechanical@globalerp.com`).

- **Task time-tracking: PASS.** Timer start/stop, the one-running-timer
  invariant (starting a second timer auto-stops the first with the right
  `durationSeconds`), manual minutes, "stop with nothing running -> 404",
  hard-delete cascade of time entries, and task-level RLS (an unrelated
  junior cannot GET the task or see it in their list) all behaved.
- **Calendar events: BLOCKED (prod DB state, not code).**
  `POST /api/calendar/events` returns 500 with Postgres `42501
  new row violates row-level security policy for table "calendar_events"`
  for **every** persona including `admin@globalerp.com`. The insert policy text
  (`created_by = rls.empno() AND NOT rls.is_hr()`) is identical to
  `tasks_insert`, which works, so the policy is missing/partial on prod:
  `20260903120000_task_time_and_events/RLS_apply.sql` was not fully applied.
  `task_time_entries` policies from the same file DID apply (time-tracking
  works), so it is a partial apply.
  **Fix (user, RUNBOOK §5):** fresh backup, then apply that RLS_apply.sql to
  prod (idempotent: `DROP POLICY IF EXISTS` + `CREATE`), then re-run the
  calendar half of the smoke test. Non-blocking for merge of code, blocks
  the calendar feature in prod.
- **Note (not a bug):** the test-login `User` rows on prod still carry
  `role = EMPLOYEE`, so `rls.is_head()` is false for `mechanical@globalerp.com`
  and other "HOD" logins. Six-role visibility (head sees all tasks/events)
  is untestable on prod until real roles are assigned to those users.
- **Fixed in code (commit `f8f3f1c`):** `POST /api/tasks/:id/time` manual
  minutes guard was dead code (`Math.max(1, ...)` before the `if (!minutes)`
  check); 0 / negative / non-numeric / missing all created a silent 1-minute
  entry. Now 400s on anything below 1.

### 2026-09-03 — official documentation set

Committed `16bd470` on `feat/project-centric-rbac`: `docs/official/` — the
full end-to-end blueprint (00-AUTHORING-GUIDE, SRS, FRS, PRD, ARCHITECTURE,
SECURITY-RLS, API-REFERENCE, RUNBOOK, TEST-PLAN, GLOSSARY, README), modelled
on the organization's reference SRS. v1.0 draft, covers the system through Phase 2.
When a module changes, update its SRS §9 flow + FRS FR-* + TEST-PLAN
traceability row together.

Still open (unchanged by this): the Phase 3 items below — dashboard redesign
+ charts, onboarding System Role field, Finance dashboard shows PMG projects,
Travel Claims analytics strip, PMG sidebar IA restructure, global modal ->
ResizableDrawer, invoice OCR, Track A UI leftovers.

### 2026-09-02 (later) — bug fixes, redesign, PMG dept-scope

Shipped to main:
- Supabase pooler `26000 / prepared statement "sNN"` fixed at both
  sources: RLS claims injection now `$executeRawUnsafe` + forced
  `pgbouncer=true` (09f85c1); vendor escalation-contact sync moved off
  raw SQL onto Prisma model methods (0cd2db3).
- Clean-aesthetic redesign (look/feel only, no layout change): Login
  (bebb04f), Finance (bac27bd), PMG War Room (5a0ef98), Export
  (76e9e97), Vendor Management (dba695e — also its first colour
  codemod), Admin dashboard (8b23e3c — ditto), HRMS screens (27b8940 —
  Onboarding/Payslip/Grievance/CompanyPolicies/etc, ditto). Method:
  strip decorative chrome — accent-bar cards / boxed
  uppercase font-black titles / navy bg-primary header bars -> bg-card
  header + plain text-section/text-label headings, filled-pill tabs +
  badge chips -> underline tabs, font-bold/text-primary on every cell
  -> one medium column + muted rest, drop shadow-sm, de-jargon copy.
  The redesign rollout is DONE across every high-traffic screen. What's
  left is the deep statutory-form modals (CreateInquiryModal /
  ViewSubmissionModal internals, the *Form.tsx product screens) and the
  Track A cleanup items (theme.css !important block, recipe components).
- ExportDashboard: colour+radius token pass (864ff01); DataTable/
  ReviewTable -> `<Table>`, shared Modal -> `<Dialog>` (4f92276). STILL
  deferred: 27 native `<select>`, the 4 standalone inline modals.

PMG project department-scope — SHIPPED + VERIFIED IN PROD (2026-09-02).
- `pmg_project_department_scope` table + backfill (all existing projects
  fully in scope). `rls.project_dept_in_scope(project_id, department)`
  AND-ed onto the 6 design-table policies; checks the CALLER's own
  Mechanical band via `rls.design_sub()` (v2 — v1 checked the row's
  sub_discipline and leaked unbanded rows). Backend: POST /pmg/projects
  `{ scope }`, GET/PATCH `/pmg/projects/:id/scope`. Frontend: create-
  dialog checkboxes (Mechanical -> 5 bands), Scope editor per War Room
  card, greyed out-of-scope columns. (commits 4dc70a1, e42170e, 6c9332a)
- Deploy incident: the migration wedged Render's deploy loop (migrate
  deploy hung on lock contention with the still-serving old instance).
  Fixed: migration + RLS applied to prod by hand and recorded in
  _prisma_migrations; Docker CMD now wraps `migrate deploy` in
  `timeout 210` and no longer blocks server start on its failure
  (commit 9ae3947). backup: globalerp_public_20260902_182231.dump.
- Verified with the design test logins against the live backend: a
  project scoped to Mechanical=[ELV], Structural OFF -> structural@ and
  karan (Utility) cannot see it; arch@ / mech HOD / sneha (ELV) /
  electrical@ / pmg@ can. Direct register reads: karan 0 rows, sneha 3.
  1007 restored to full scope.

---

## Working order (chosen for "won't cause problems later")

1. **Track C foundation — additive & reversible first, prod migration last.**
   New files and local-only DB work can't break anything shipped; the one
   risky step (prod DDL) comes only after every piece is proven locally.
2. Track A giants + Track B `pca_model` decision resume after Track C is
   functionally complete on the local test DB.

---

## Track C — Design Department module  (spec: `design-department-module-spec.md`)

### Existing foundation to BUILD ON (do not rebuild)
Commit **`44cf087` "Pmg" — contributor (contributor), 2026-08-11** is the design-
department base: the 5 dept dashboards, `DepartmentDeliverablesSchedule.tsx`
(drawing register + the organization doc-number composer + add/edit/delete + set-deadline),
`DepartmentScrumBoard.tsx`, `pmg.routes.ts`, `pmg_deliverables`,
`constants/documentNumberStandard.ts`, `rag_backend/seed-test-drawings.ts`.
Verified 2026-09-02: **nothing has been lost** — all of it is live, only
token-migrated this session (commits 262943d / cb028a2 / the 5 dashboards).
Track C = enhance `DepartmentDeliverablesSchedule` in place (revision sub-rows,
section bands, both layouts) + extend its backend, NOT a new component.

- [x] **C1** ✅ `Frontend/src/app/constants/designDepartment.ts` — 5 sub-depts
      (Architecture, Structural, Mechanical, Electrical, Plumbing) +
      `MECHANICAL_SUB_DISCIPLINES = [General, ELV, FireFighting, Instrumentation, Utility]`
      + nav config. *(new file, zero risk)*
- [x] **C2** ✅ `Frontend/src/app/components/ui/date-picker.tsx` — Popover + Calendar +
      Button trigger showing the formatted date. *(new component, zero risk)*
- [x] **C3** ✅ (local test DB) Schema additions in `schema.prisma`: `PmgDeliverable` +6 cols
      (`sectionGroup`, `subDiscipline`, `registerLayout`, `totalDeliverables`,
      `createdBy`, `revisions[]`); new `PmgDrawingRevision`; new
      `Employee.designSubDiscipline`. Apply to LOCAL test DB (`:55432`,
      `prisma db push`) only.
- [x] **C4** ✅ (generated + local-applied + smoke-verified) RLS: add `pmg_deliverables` dept/sub-discipline predicate +
      `pmg_drawing_revisions` (parent-inherit) to `prisma/rls/config.ts` +
      `TAXONOMY.md`; new helpers `rls.design_dept_name()`, `rls.is_design_hod()`,
      `rls.is_design_member()`; regenerate; **review the SQL diff** (not applied).
- [x] **C5** ✅ (routes added, backend tsc clean) Backend routes (extend `pmg.routes.ts`, all on `req.db`):
      `GET /design/my-register`, `GET /design/projects`,
      `POST /deliverables/:id/revisions`, `PATCH /deliverables/:id/revisions/:revId`,
      extend `POST /deliverables` + `PATCH /deliverables/:id` (mark-complete).
- [x] **C6** ✅ DECISION CHANGED: no view. Each drawing's `deadline` column is
      kept as a denormalised cache (earliest planned-unissued revision, else
      latest issued) by `syncDrawingDeadline()` in the revision routes. PMG's
      existing `/deliverables` + 30/90/weekly endpoints read it unchanged —
      simpler and lower-risk than a security_invoker view + `$queryRaw` rewrite.
      (5a is therefore moot.)
- [x] **C7** ✅ — nav + DesignProjects (now with an "items pending" panel:
      overdue revisions / drawings with no plan / next deadlines, from
      GET /api/pmg/design/pending) + DrawingRegister — nav + DesignProjects + DrawingRegister (both layouts,
      revision sub-cols, section/sub-discipline bands, the organization add-sheet,
      mark-complete, inline remarks) DONE. Still: sub-dept dashboard "items
      pending" panel, and 'add revision column' UX polish. Frontend: sub-department shell wiring + nav config + Projects cards +
      `DrawingRegisterTable.tsx` (both layouts, dynamic revision sub-cols,
      section-header rows, Mechanical sub-discipline bands, reused the organization composer
      modal, one-click mark-complete) + sub-dept dashboard (analytics + items
      pending).
- [x] **C8** ✅ APPLIED TO PROD 2026-09-02 (`c8_prod_seed.sql`). Project 1007
      (M&M Nagpur): Architecture 7 rows (Tender+GFC), Structural 5, Mechanical 9
      banded across all 5 sub-disciplines (General/ELV/FireFighting/
      Instrumentation/Utility), Electrical 3, PHE&FF 3 — 27 drawings, 40
      revisions, deadline cache recomputed. Sub-discipline test logins:
      `karan.singh.demo@example.test` = Mechanical/Utility, `sneha.kulkarni.demo@example.test`
      = Mechanical/ELV (password 123456); `mechanical@globalerp.com` (EMP_MECH_01)
      = Mechanical HOD, sees all bands. RLS_apply_v2_ownership.sql also applied
      to prod same day, helpers + Utility band-scoping verified.
- [x] **C9** ✅ RLS e2e on local test DB: Utility employee sees only Utility
      band; Mechanical HOD (no sub-discipline) sees all bands; PMG sees all
      bands + revisions. project_visible + design_dept_name + design_sub all
      resolve correctly through the table policy. End-to-end smoke on local: (a) Utility-only employee sees only
      Utility rows, (b) Mechanical HOD sees the whole register, (c) PMG user's
      Overview / 30-90-day / Weekly Scrum update live from register edits.
- [x] **C10** ✅ APPLIED TO PROD 2026-09-02. migration.sql auto-ran via
      Render's `prisma migrate deploy` on the push of 4bd3419 (finished 09:44
      UTC, no errors). Fresh prod backup taken first
      (globalerp-backups/globalerp_public_20260902_152030.dump +
      schema + rls-schema, restore-verified: 75 tables).

  ~~SQL WRITTEN~~ — prisma/migrations/20260902120000_design_department/
      migration.sql (guarded, idempotent, tested on local) + RLS.md. Also adds
      the C14/C15 table shells (pmg_design_inspections/materials) +
      pmg_design_bim_models/specs + design_sub_departments registry. NOT run on
      prod — awaiting user 'run it'. ⚠️ **PROD MIGRATION** — hand-written guarded DDL (`ADD COLUMN IF
      NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, `CREATE OR REPLACE VIEW`,
      `Department` upserts for dept-architecture/mechanical/electrical/plumbing),
      `prisma migrate resolve --applied`, apply. **Re-confirm with user before
      running.** No drops, no type changes, every new column nullable/defaulted.
- [x] **C11** ✅ RLS applied to prod via RLS_apply.sql (helpers + the 6 design
      tables + design_sub_departments) in one transaction. All 7 tables RLS-on,
      4 policies each; 4 design helpers created; pmg_deliverables select policy
      now design-scoped. Apply RLS `01_project.sql` + new helpers to prod after C10.
- [x] **C12** ✅ prod smoke (helper resolution — can't SET ROLE erp_app from
      the Supabase connection): EMP_MECH_01 -> design_dept_name=Mechanical,
      member(Mechanical)=t member(Architecture)=f; EMP_PMG_01 -> is_pmg=t.
      Policy expressions byte-identical to the locally SET-ROLE-verified ones. Prod smoke as the 3 personas.
- [x] **C7b** (2026-09-02) Drawing Register rebuilt as an editable spreadsheet
      (commit f5ebd33): matches sample-drawing-register.xlsx — Architecture =
      Tender+Schematic+GFC, others GFC only; inline-editable Drawing No /
      Description / Remarks / Total / Status / revision dates; full-width
      renameable section headers with per-section "Add drawing"; "New section"
      from the footer; "+" on a family header adds an empty revision column;
      footer rollup. Add-sheet modal removed. Every write surfaces rejections.
- [x] **C7c RLS ownership fix** (commit c97c77f) — the drawing register is now
      OWNED by the design department: a design HOD/member reads+writes their own
      department's rows on EVERY project with no pmg_project_access grant
      (Mechanical still banded by design_sub_discipline). PMG keeps its
      project-access gate and full visibility; design depts still can't see
      PMG-only data. Was the cause of "add sheet did nothing" (RLS blocked the
      insert, frontend ignored the response). Verified on local test DB.
      ✅ APPLIED TO PROD 2026-09-02 (`RLS_apply_v2_ownership.sql`, one txn).
      Fresh backup taken first: `globalerp-backups/globalerp_public_20260902_163619.dump`
      (+ schema + rls-schema). Prod helper resolution + Utility band-scoping verified.
- [x] **PMG Overview redesign** (commit 2865b3e) — War Room Overview tab is now
      a delivery board: KPI row + "Needs PMG attention" panel + per-project
      progress bars (planned vs issued, live from the register). Derived-only,
      no logic change.
- [x] **PMG tab consolidation** (commit after 2865b3e) — 90-day + 30-day + weekly
      matrix merged into one "Delivery Plan" tab with a Horizon selector; weekly
      matrix removed from the Weekly Scrum tab (kanban only). 8 tabs -> 6.
- [~] **C13** DatePicker adopted in the PMG/Finance/Design cluster:
      DepartmentDeliverablesSchedule, DepartmentScrumBoard, PMGFinancialTracker,
      AddBillingRecordModal, FinanceDashboard, FinanceTravelClaims,
      FinanceTravelAnalytics. Remaining <input type=date> (AssetManagementForm,
      OnboardingFormModal, NominationandDeclarationForm, ESIForm1, ExportDashboard,
      VendorManagementDashboard, chat, hrms/*, EmployeeEditPage) get it bundled
      with each file's Track A primitive migration.

### Track C deferred decisions (defaults chosen — change any time)
- 5a: PMG view = **raw `$queryRaw`** (no Prisma `views` preview flag).
- 5b: sub-discipline lives on **`Employee.designSubDiscipline`** (one per person).
- 5c: section groups = **free-text `sectionGroup`** on each drawing row (no lookup table).
- 5d: **5 top-level sub-departments** (Plumbing = today's "PHE & FF"); NO separate
      top-level "Fire Fighting".

---

## Track A — UI design-system rollout  (remaining)

All remaining files already pass `no-restricted-syntax` (token codemod done);
what's left is `<table>`/`<select>`/`fixed inset-0` → primitive + role/token
polish. **Never touch logic / fetches / handlers / effects / RBAC / routing.**

### Done this session
FinanceDashboard, FinanceTravelClaims, Electrical/Mechanical/Plumbing/Structural/
Architecture dashboards, RelievingForm, RelievingOutput, CandidateDocumentsModal,
CTCCalculatorDisplay, hrms/OfferLettersHrms, hrms/MyPayslips,
hrms/ReimbursementHrms, OfferLetterForm, OfferLetterOutput, MasterVendorsTable,
AuditLogsViewer.

### Done 2026-09-02 (fast items)
hrms/ExitFormHrms (896aad1), hrms/ReimbursementHrms (4c7e87f),
hrms/EmployeeEditPage (6128dbb), hrms/EmployeeMasterList (11b1ffe),
hrms/EmployeeSalaryDetail (5b1dd76), EmployeeProfile (this batch).
Pattern for these: raw <label>/<input> -> <Label>/<Input>, native date -> <DatePicker>,
custom green/amber/red badge classes -> semantic Badge variants
(success/warning/critical/secondary), rounded-lg/md -> rounded-card/field,
text-xs/sm -> text-caption / text-label / text-overline roles. Govt-form
FACSIMILE output (ESI/EPF/Nomination PDFs) is OUT OF SCOPE - product UI only.

### Fast list remaining
Fast list is DONE. hrms/AttendanceHrms (5b709f8: PENALTY_STYLES -> variant
map, 2 date inputs -> DatePicker, green/red pills -> variants, row tint ->
bg-crit-soft/40, popover + stat boxes -> rounded-field). hrms/LeaveHrms
(278caf5: LEAVE_STATUS_STYLES + COMP_OFF_STATUS_STYLES -> variant maps,
3 date inputs -> DatePicker, success banners -> good-soft, rounded-lg ->
rounded-field; the 3 selects were already <Select>).
Next: the giants + statutory-form product screens (NOT the PDF facsimiles).

### Remaining — giants (each a focused pass)
- [~] `ExportDashboard.tsx` (3018 L) — colour + radius token pass DONE (864ff01:
      shared consts retuned, all raw ramps -> semantic tokens, recharts hsl ->
      var(--chart-N), rounded -> field/card). STILL TO DO (structural, own pass):
      27 native `<select>` -> `<Select>`; six `<table>` blocks (DataTable/
      ReviewTable helpers + 4 inline inquiry-form tables) -> `<Table>`; the
      fixed inset-0 modal shells (Modal helper + CreateInquiryModal +
      ViewSubmissionModal + delete-confirm + CompareQuotationsModal) -> `<Dialog>`.
- [ ] `VendorManagementDashboard.tsx` (3659 L)
- [ ] `chat.tsx` (3125 L)
- [ ] `AdminDashboard.tsx` (1676 L)

### Remaining — big forms / PDFs
- [ ] `OnboardingFormModal.tsx` (928)  — 3 select, 6 table, 1 modal
- [ ] `hrms/OnboardingHrms.tsx` (822)  — 1 table
- [ ] `hrms/PayslipGenerationHrms.tsx` (886)  — 1 select, 2 table
- [ ] `AssetManagementForm.tsx` (745)  — 1 modal
- [ ] `EmployeeProfile.tsx` (552)  — inputs/textareas only
- [ ] `hrms/EmployeeMasterList.tsx` (173), `hrms/EmployeeEditPage.tsx` (177),
      `hrms/EmployeeSalaryDetail.tsx` — check
- [ ] `VendorRegistrationForm.tsx` (1256)  — 5 table/select
- [ ] `ExportVendorRegistrationForm.tsx` (1035), `ExportVendorRegistrationPdf.tsx`
      (476, mostly doc-layout tables — verify before touching)
- [ ] `AirFreightInquiryForm.tsx` (903), `OceanFreightInquiryForm.tsx` (818),
      `PackingLabellingWarehouseRFQForm.tsx` (903)
- [ ] `ESIForm1.tsx` (655), `EPFDeclarationForm.tsx` (1113),
      `NominationandDeclarationForm.tsx` (638)
- [ ] `ExportInquiryResponsePdf.tsx` (428, doc-layout — verify)
- [ ] `TableExportMenu.tsx` (427)
- [ ] procurement inquiry forms (check `components/procurement/`)
- [ ] `Login.tsx`

### Remaining — cleanup / primitives
- [ ] Delete the ~60-line `!important` dark-mode block from
      `Frontend/src/styles/theme.css` (do LAST, once components fully use tokens
      — risky, verify dark mode after).
- [ ] Polish primitives: `input` / `select` / `table` / `tabs` / `tooltip` for
      token consistency.
- [ ] Recipe components still pending: StatTile / DataTable / FormRow / SectionCard.

---

## Track B — infra

- [x] Removed `eng.traineddata`, stray `sample_test.pdf`, stray `Frontend/rag_backend/`
      (~5.4 MB). Committed `e1c4ae9`.
- [ ] **DECISION NEEDED:** `rag_backend/models/pca_model.json` (33.8 MB). Loaded
      via `PCA_MODEL_PATH`, in the Docker image via `COPY . .`. `git rm` it only
      if prod provides it another way (volume / deploy download). Otherwise keep.
- [ ] **RECOMMENDED (not blocking):** recompress `Frontend/src/imports/image-19.png`
      (6.8 MB PPTX cover) — it's used, so optimise don't delete.
- [ ] Platform (user): Cloudflare Pages — prune old preview deployments; Render —
      Clear build cache + check log retention.

### History bloat (needs `git filter-repo` / BFG — separate, destructive, do only if asked)
`rag_backend/temp_*.pdf` (6.9 MB), `report_*.html` (~2 MB), `old_pmg.tsx` (296 KB)
are gone from HEAD but still in history.


### Restored-feature phases (user sign-off 2026-09-02, Track C later)
- [ ] **C14** Inspections / QA-QC log per sub-department — real backend table
      (project + sub-dept scoped, RLS), dashboard tab. Was in the Jun-19
      StructuralDashboard, dropped Aug 11. See design-department-feature-history.md.
- [ ] **C15** Materials procurement pipeline per sub-department — same treatment.
- [ ] **C16** clean up the orphaned demo code (demoDrawings / demoInspections /
      demoMaterials / tabs / statusOptions) in StructuralDashboard once C14/C15
      land (or sooner if dropping them).

---

## Track D - PMG portal follow-ups + platform-wide (queued 2026-09-04)

Branch `feat/pmg-portal` shipped the PMG Portal / Projects / project-drawer
restructure. Follow-ups deliberately deferred so that branch stayed
PMG-scoped and did not collide with `feat/ux-refresh` (a second agent's
active branch):

### PMG
- [ ] Per-project drawer: replicate the full set of PMG Portal tabs at
      project scope (Delivery Plan matrix, Weekly Scrum board, Billing and
      Collection, Vendor list filtered to the project). The drawer today
      does Overview + Drawing register/deliverables + WWW + Backlog risks,
      and links out for Scrum / Billing.
- [ ] Fold the old Master Deliverable List expansion (per-project
      deliverable tree with progress) into the Projects card / drawer. The
      drawer currently shows a flat register table; the expandable grouped
      view from `MasterDeliverablesList.tsx` is not carried over.
      `MasterDeliverablesList.tsx` is now unreferenced - delete it once the
      grouped view is reproduced.
- [ ] PMG "Activity" table currently derives from task `updated_at`. Wire it
      to a real audit feed: `GET /api/audit/?module=PMG` (already
      department-scoped server-side) merged with deliverable / premortem /
      www change events. Columns Owner / Activity update / Time.
- [ ] The rich "Create project" modal (auto ID preview + scope checklist)
      still lives in `PMGDashboard.tsx` but is no longer reachable from the
      portal (button moved to the Projects page, which uses a simpler
      dialog). Either wire the Projects page to open the rich modal
      (`/pmg-dashboard?new=1` auto-open) or port the scope checklist into
      `PmgProjectsView`'s `NewProjectDialog`, then delete the dead modal.
- [ ] Delivery board (planned-vs-issued bars) was removed from the portal
      landing and its data now feeds the Projects cards. If PMG still wants
      the single-glance stacked-bar board, add it as a view on the Projects
      page.

### Platform-wide
- [ ] Resizable drag-borders on every left/right panel. `dialog.tsx`
      already supports `resizable` for right drawers (used by the new PMG
      project drawer, NotificationBell, TaskDrawer). Extend to: the left
      nav sidebar (`LeftSidebar.tsx`, persist to `global-erp.sidebar.width`),
      the Copilot panel, and any other drawer not yet passing `resizable`.
- [ ] App-wide clickable entities. Wherever an entity with a detail view is
      only text (not a link), make it open that view. Audit list, not
      exhaustive:
      - tasks referenced in dashboards, channel messages, notifications,
        MyWork, activity feeds should open the task drawer, not just the
        task list row
      - projects referenced outside PMG (Finance billing, Design register,
        Delivery Head) should open the PMG project drawer
      - employees referenced anywhere should open the employee profile
        drawer (the `feat/ux-refresh` branch adds `EmployeeProfileDrawer.tsx`
        for the assignee-pill case; reuse it)
      - deliverables / drawings referenced in scrum / WWW should open the
        deliverable detail
- [ ] Channels and chat permissions (coordinate with the other agent's
      `ChannelsPage` work first, then layer this on):
      - channel creation gated to role Manager and above
      - any employee can start a direct chat with any other employee
      - starting a chat adds the person to the chat roster with their
        circle avatar and name on the right
- [ ] End-to-end encrypted chat: see
      `docs/reference/e2e-chat-encryption-plan.md`. Standalone security
      workstream, not a quick add. Needs a product decision on scope
      (at-rest vs DM-only E2E vs full E2E) before any build.
