# Design Department module — spec / ADR

Status: **DRAFT — awaiting sign-off before any prod migration**
Date: 2026-09-02
Related: `design-department-register-format.md`, `sample-drawing-register.xlsx`,
`project_design_department_module` memory, the project-centric RBAC rollout
(`rag_backend/prisma/rls/`).

---

## 1. Audit — what already exists (STEP 0)

| Piece | Where | What it does today |
|---|---|---|
| `PmgDeliverable` (`pmg_deliverables`) | `schema.prisma:1367` | one row per drawing: `drawingNo`, `description`, `department` (`Architecture`\|`Structural`\|`Mechanical`\|`Electrical`\|`PHE&FF`), `projectId` (FK→`pmg_projects.projectId`), `deadline` (single string date), `deadlineSetBy`, `status`, `srNo`. |
| `/api/pmg/deliverables` (+ `/30-day`, `/90-day`, `/weekly`, `/deliverables/:id`, `/:id/deadline`) | `pmg.routes.ts:684+` | list / create / patch / set-deadline. All on `req.db` (RLS-bound) except the scrum housekeeping job. 30/90/weekly views **filter `pmg_deliverables` by `deadline` within N days** — nothing is entered PMG-side. |
| `DepartmentDeliverablesSchedule.tsx` | Frontend | the dept-dashboard "Deliverables" tab. Already has the **the organization doc-number composer** modal (`composeDocNumber`, ORG/AREA/DISCIPLINE/DOC_TYPE/REVISION) — "contributor's feature". Adds/edits/deletes a `pmg_deliverables` row, sets one `deadline`, and PATCHes the project's per-department count. |
| `DepartmentScrumBoard.tsx`, `PmgScrumTask`, `PmgHodWeeklyUpdate` | Frontend + schema | weekly scrum matrix; auto-tasks from deliverables whose deadline is in the current week. |
| `hod/HodAccessToggle.tsx`, `DeliveryHeadDashboard.tsx` | Frontend | HOD toggles `pmg_project_access.is_active` for their reports; delivery head sees all + writes `pmg_delivery_head_remarks`. |
| RLS | `prisma/rls/config.ts` + `generated/*.sql` | `pmg_deliverables` is `category: PROJECT`, `write: PROJECT_EDIT` — **project-scoped only** (visible if you hold an active `pmg_project_access` grant, or you're PMG/ADMIN). No department or sub-discipline predicate yet. |
| Departments | `seed.ts` | `dept-architecture` / `dept-structural` / `dept-mechanical` / `dept-electrical` / `dept-plumbing` ids + `HOD_ARCH`… users already exist on `User.department_id`. (`Department` master rows are only partially seeded — needs a top-up.) |

**Conclusion:** the drawing register is *already* `pmg_deliverables`. The gap is
(a) revisions-with-dates instead of one `deadline` string, (b) section /
sub-discipline grouping, (c) department + sub-discipline RLS scoping, (d) the
two-layout register UI.

---

## 2. Decision — EXTEND `pmg_deliverables`, do NOT add 6 tables

Per your 2026-09-02 sign-off ("check how we can extend the existing department
rather than replacing … no duplicates … view is only for the PMG, source of
truth lies with the head department and the employees"):

- **One drawing table** (`pmg_deliverables`), extended with grouping columns.
- **One new child table** `pmg_drawing_revisions` — revisions as their own rows,
  each carrying a planned date and (once issued) an actual date.
- **PMG stays read-only** over a **Postgres VIEW** that normalises the register
  to the shape `/api/pmg/deliverables` already returns, deriving the single
  `deadline` PMG's 30/90/weekly filters need from the revision dates.
- The 6 sub-departments and Mechanical's 5 sub-disciplines are **config**
  (`design-department` constants + `Department` master rows), not tables.

Rejected: 6 tables (`arch_drawings`, `struct_drawings`, …) + a UNION view. That
duplicates structure, multiplies RLS policies and migrations, and forks
`DepartmentDeliverablesSchedule`. "Extend, don't replace" rules it out.

---

## 3. Schema changes

### 3a. `pmg_deliverables` — add columns (all nullable / defaulted, back-compat)

```prisma
model PmgDeliverable {
  // … existing fields unchanged …
  sectionGroup     String?  @map("section_group")   // "CHCE BUILDING", "SITE PLAN", … (spans the row)
  subDiscipline    String?  @map("sub_discipline")  // Mechanical only: General|ELV|FireFighting|Instrumentation|Utility
  registerLayout   String   @default("GFC") @map("register_layout") // "ARCH" (Tender+Schematic+GFC) | "GFC"
  totalDeliverables Int?    @map("total_deliverables") // expected revision count for the row
  createdBy        String?  @map("created_by")
  revisions        PmgDrawingRevision[]
}
```

`registerLayout` is derived on insert: `"ARCH"` when `department = 'Architecture'`,
else `"GFC"`. Stored (not computed) so the view is trivial.

### 3b. `pmg_drawing_revisions` — NEW

```prisma
model PmgDrawingRevision {
  id           String   @id @default(uuid())
  drawingId    String   @map("drawing_id")
  drawing      PmgDeliverable @relation(fields: [drawingId], references: [id], onDelete: Cascade)
  family       String   // "TENDER" | "SCHEMATIC" | "GFC"
  code         String   // "T1" | "S2" | "R0" | "R6" …  (dynamic — no fixed set)
  plannedDate  String?  @map("planned_date")  // target date the HOD sets
  issuedDate   String?  @map("issued_date")   // filled when that revision is actually issued
  isActual     Boolean  @default(false) @map("is_actual") // issuedDate present & confirmed
  createdBy    String?  @map("created_by")
  createdAt    DateTime @default(now()) @map("created_at")
  updatedAt    DateTime @updatedAt @map("updated_at")

  @@unique([drawingId, family, code])
  @@index([drawingId])
  @@map("pmg_drawing_revisions")
}
```

- **Adding a revision** = insert a row with `plannedDate` set, `issuedDate` null.
- **Filling / marking issued** = set `issuedDate` + `isActual = true`.
- Sub-columns are dynamic: add `R6`, `T6` by inserting another row.

### 3c. `Department` master top-up + a sub-discipline constant

- Migration inserts the missing `Department` rows (`dept-architecture`,
  `dept-mechanical`, `dept-electrical`, `dept-plumbing`; `dept-structural`
  exists). `dept-firefighting` is **NOT** created — FF is a Mechanical
  sub-discipline, not a department.
- `Frontend/src/app/constants/designDepartment.ts` (new): the 5 top-level design
  sub-departments + `MECHANICAL_SUB_DISCIPLINES = ["General","ELV","FireFighting","Instrumentation","Utility"]`.
- An employee's Mechanical sub-discipline: **new nullable column
  `Employee.designSubDiscipline`** (or a small `pmg_project_assignments.subDiscipline`
  — see open question 5b).

---

## 4. RLS

`pmg_deliverables` keeps its existing project predicate and gains a department /
sub-discipline layer. New `config.ts` `raw` block:

```
select:  rls.project_visible(project_id)                      -- unchanged base
         AND (
           rls.is_pmg() OR rls.is_admin()
           OR rls.is_design_member(department, sub_discipline) -- new helper
         )
write:   rls.project_editable(project_id)
         AND ( rls.is_pmg() OR rls.is_admin()
               OR rls.is_design_hod(department)
               OR rls.is_design_member(department, sub_discipline) )
```

New helpers in `00_helpers.sql` (regenerated from `config.ts`):

```sql
-- department_id 'dept-mechanical' ⇢ 'Mechanical', etc.
rls.design_dept_name()  -- maps rls.dept() to the pmg_deliverables.department string
rls.is_design_hod(dep text)      -- caller's dept matches AND caller is the HOD (reportingManager of members / role check)
rls.is_design_member(dep text, sub text)
   -- caller.department_id maps to `dep`
   -- AND ( sub IS NULL  OR  dep <> 'Mechanical'
   --       OR caller has no sub-discipline (HOD / whole-dept)
   --       OR caller.designSubDiscipline = sub )
```

Net effect: a Utility employee sees only Mechanical rows with
`sub_discipline = 'Utility'` (plus section headers); the Mechanical HOD and PMG
see every Mechanical row. `pmg_drawing_revisions` inherits visibility from its
parent via the generator's `parent:` mechanism (already supported).

`pmg_deliverables` + `pmg_drawing_revisions` get added to `config.ts` `RULES`
and `TAXONOMY.md`; `generate.ts` re-run; new `01_project.sql` reviewed and
applied.

---

## 5. PMG read-only view

```sql
CREATE OR REPLACE VIEW pmg_deliverables_pmg AS
SELECT d.id, d.sr_no, d.drawing_no, d.description, d.department,
       d.project_id, d.project_name, d.status,
       d.section_group, d.sub_discipline,
       -- the single "deadline" PMG's 30/90/weekly filters expect:
       COALESCE(
         MIN(r.planned_date) FILTER (WHERE r.issued_date IS NULL),  -- next unmet target
         MAX(r.issued_date)                                          -- else last issued
       ) AS deadline,
       d.deadline_set_by,
       count(r.*)                                   AS revision_count,
       count(r.*) FILTER (WHERE r.issued_date IS NOT NULL) AS revisions_issued
FROM pmg_deliverables d
LEFT JOIN pmg_drawing_revisions r ON r.drawing_id = d.id
GROUP BY d.id;
```

`/api/pmg/deliverables`, `/30-day`, `/90-day`, `/deliverables/weekly` switch
their `req.db!.pmgDeliverable.findMany` to `req.db!.$queryRaw` against this view
(or a Prisma view model). PMGDashboard's Overview counts, 30/90-day and Weekly
Scrum matrix then reflect every register edit **the instant it lands** — no PMG
data entry, no sync job. The view is `security_invoker` so RLS still applies to
the PMG caller.

The design-side write endpoints stay on `pmg_deliverables` / `pmg_drawing_revisions`
directly — that is the source of truth.

---

## 6. New / changed endpoints (all on `req.db`, extend `pmg.routes.ts`)

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/pmg/design/my-register?projectId=&department=` | rows for the caller's sub-dept on a project, grouped by `sectionGroup` (+ `subDiscipline` for Mechanical), each with its `revisions[]`. RLS already filters to what the caller may see. |
| GET | `/api/pmg/design/projects` | projects the caller's sub-department is on (reuse `pmg_project_assignments` + `department`). |
| POST | `/api/pmg/deliverables` | **unchanged** — now also accepts `sectionGroup`, `subDiscipline`, `totalDeliverables`; sets `registerLayout` from `department`. |
| POST | `/api/pmg/deliverables/:id/revisions` | add a revision `{family, code, plannedDate}`. |
| PATCH | `/api/pmg/deliverables/:id/revisions/:revId` | fill/issue a revision `{issuedDate, isActual}` or edit `plannedDate`. |
| PATCH | `/api/pmg/deliverables/:id` | **unchanged** + "mark complete" = set `status='Approved'` (one click). |

Existing `/deliverables/:id/deadline` kept for back-compat; internally it can
upsert a GFC `R0` revision.

---

## 7. Frontend

1. `ui/date-picker.tsx` — Popover + `ui/calendar` + Button trigger showing the
   formatted date. Every date in the register uses it (no `<input type="date">`).
   Then adopt it across PMG + the rest of the app.
2. `constants/designDepartment.ts` — sub-dept list + Mechanical sub-disciplines +
   nav config.
3. Sub-department shell: reuse the PMG shell (sidebar / chat / dashboard /
   login-logout unchanged); add a "Projects" sidebar item → project cards →
   click → **Drawing Register**.
4. `DrawingRegisterTable.tsx` — both layouts (ARCH vs GFC-only), dynamic
   revision sub-columns, section-header rows, Mechanical sub-discipline bands,
   "add a sheet" via the **reused the organization composer modal** from
   `DepartmentDeliverablesSchedule`, one-click "mark complete".
5. Sub-department dashboard: analytics + "items pending" (overdue / unissued
   revisions, next deadlines) — all derived from `pmg_drawing_revisions`.

`DepartmentDeliverablesSchedule` / `DepartmentScrumBoard` / `DeliveryHeadDashboard`
keep working unchanged (they read/write `pmg_deliverables` which is a superset).

---

## 8. Migration plan (same discipline as the RBAC migrations)

1. Local test DB (`:55432`): `prisma db push` the schema additions, seed a
   Mechanical project with all 5 sub-disciplines + revisions, run the smoke.
2. Prod: hand-write a guarded DDL migration (`ADD COLUMN … IF NOT EXISTS`,
   `CREATE TABLE IF NOT EXISTS`, view `CREATE OR REPLACE`, `Department` upserts),
   `prisma migrate resolve --applied`, then apply. No data loss — every new
   column is nullable/defaulted, no drops, no type changes.
3. RLS: add the two tables to `config.ts` + `TAXONOMY.md`, regenerate, review
   the diff, apply `01_project.sql` + the new helpers.
4. End-to-end smoke as (a) a Utility-only employee, (b) Mechanical HOD, (c) a PMG
   user — verify row visibility + that PMG tabs update live.

---

## 9. Open sub-decisions for you

- **5a.** `pmg_deliverables_pmg` as a raw SQL view queried with `$queryRaw`, or a
  Prisma `view` model (needs `previewFeatures = ["views"]`)? — proposing raw
  `$queryRaw` to avoid the preview flag.
- **5b.** Where does an employee's Mechanical sub-discipline live —
  `Employee.designSubDiscipline` (one per person, simplest) or
  `pmg_project_assignments.subDiscipline` (per person *per project*, more
  flexible)? — proposing `Employee.designSubDiscipline`.
- **5c.** "Section groups" (CHCE BUILDING, SITE PLAN…) — free-text on each
  drawing row (proposed), or a `pmg_project_sections` lookup per project?
- **5d.** Confirm the 5 top-level design sub-departments are exactly
  **Architecture, Structural, Mechanical, Electrical, Plumbing** (Plumbing =
  today's "PHE & FF" dashboard) — i.e. NOT a separate top-level "Fire Fighting".
