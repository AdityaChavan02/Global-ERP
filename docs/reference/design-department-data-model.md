# Design Department — comprehensive data model & cross-department connections

Status: **DRAFT for sign-off — expands `design-department-module-spec.md`.**
Written 2026-09-02 at the user's request: "what about the other tables, for
the same sub departments? … do a comprehensive check first about what all data
we need to maintain and record, and also its connection to pmg and all other
departments that need to be connected."

The Design Department = 5 register sub-departments (Architecture, Structural,
Mechanical, Electrical, Plumbing/PHE&FF). Mechanical is banded into 5
sub-disciplines (General, ELV, Fire Fighting, Instrumentation, Utility).

---

## 1. Everything a design sub-department records

| # | Data domain | What it is | Where it lives | State |
|---|---|---|---|---|
| 1 | **Sub-department registry** | the 5 sub-departments + their layout + Mechanical's 5 bands | `Department` rows (`dept-architecture`…) + a new `design_sub_departments` config table (§3.1) | `Department` rows partial; config table **NEW** |
| 2 | **Who works where** | employee ↔ sub-department (via `User.department_id`) and ↔ Mechanical band | `User.department_id` (exists) + `Employee.designSubDiscipline` | ✅ done (C3) |
| 3 | **Projects** | the 4-digit projects a sub-department is on | `pmg_projects` (PMG-owned, shared) + `pmg_project_assignments` (staffing) + `pmg_project_access` (visibility grants) | exists |
| 4 | **Drawing Register** | one row per drawing: no., description, section, sub-discipline, status | `pmg_deliverables` (extended) | ✅ done (C3) |
| 5 | **Revisions** | the dynamic T1…/S1…/R0… sub-columns, each a planned + issued date | `pmg_drawing_revisions` | ✅ done (C3) |
| 6 | **Deadlines / targets** | the "next target date" PMG's 30/90-day views filter on | `pmg_deliverables.deadline` (denormalised cache of §5) | ✅ done (C6) |
| 7 | **Weekly status update** | HOD's "current status" + "upcoming plan" per project/week | `pmg_hod_weekly_updates` (exists; `[projectId, department, weekIdentifier]`) | exists — reuse |
| 8 | **Scrum board tasks** | weekly task matrix; auto-created from deliverable deadlines within the week | `pmg_scrum_tasks` (exists; `department` column, `source`, `deliverableId`) | exists — reuse |
| 9 | **Inspections / QA-QC** | concrete pour, weld quality, reinforcement, shop-drawing review… result Pass/Fail/Conditional | **NEW** `pmg_design_inspections` (§3.2) | **NEW — C14** |
| 10 | **Materials / procurement pipeline** | TMT bars, structural steel, RMC…; grade, qty, supplier, delivery date, status | **NEW** `pmg_design_materials` (§3.3) — links to Procurement `vendors` | **NEW — C15** |
| 11 | **Design-package definitions** | the section groups (CHCE BUILDING, SITE PLAN…) as a per-project lookup instead of free text | *optional* `pmg_project_sections` (§3.4) | **NEW — optional (was §9.5c: free-text)** |
| 12 | **Activity feed** | "Concrete pour completed…", "Drawing X approved…" — a live event stream per sub-department | derive from `audit_logs` (module + department filter) — **no new table** | derive |
| 13 | **Team roster + lead** | who's on the sub-department's projects; the named discipline lead | derive from `pmg_project_assignments` + `Employee`; lead = `pmg_projects.leadArchitecture` / `leadStructural` / … (exists) | derive |
| 14 | **Deliverable ↔ drawing files** | the actual PDF/DWG for a drawing revision (R2 storage) | *optional* `PmgDrawingRevision.fileUrl` column (§3.5) | **NEW — optional** |

Not design-owned but connected: billing/collections (§2 Finance), delivery-head
remarks (§2 Delivery), premortems / WWW items (PMG risk log — cross-cutting).

---

## 2. Connection map — PMG and every other department

```
                         ┌─────────────────────────────────────────────┐
                         │              pmg_projects  (PMG)            │  ← the hub. every row below
                         │  projectId, leadArchitecture/Structural/…   │    FKs to projectId
                         └───────────────┬─────────────────────────────┘
                                         │
        ┌────────────────────────────────┼──────────────────────────────────────────┐
        │                                │                                          │
  DESIGN sub-department            PMG (read-only view)                        DELIVERY HEAD
  ─────────────────────            ──────────────────────                      ────────────────
  pmg_deliverables  ─────────────► Overview counts, 30/90-day,          ◄───── reads all deliverables
   + pmg_drawing_revisions          Weekly Scrum matrix                        writes pmg_delivery_head_remarks
  pmg_hod_weekly_updates ─────────► War Room weekly status matrix       ◄───── reads weekly updates
  pmg_scrum_tasks (auto from ─────► War Room scrum board
    deliverable deadlines)
  pmg_design_inspections  (NEW)    (PMG may surface "QA blockers")
  pmg_design_materials    (NEW) ──────────────────────────────────────► PROCUREMENT
                                                                        vendors / export_vendors
                                                                        (material.vendorId FK, optional)
        │
        ▼
  FINANCE                              HR                               ADMIN / ODC
  ────────                             ────                             ───────────
  pmg_billing_collection_entries       Employee (leads, designSub-       audit_logs (activity feed
   — project-scoped, manual today.     Discipline), pmg_project_          source), Department master
   FUTURE: a derived "% design         assignments, hr_notifications
   complete" per project could feed    (deadline-miss alerts to HOD)
   billing milestones (§2.1)
```

### 2.1 PMG ⇄ Design (the core one — already built in C4–C6)
- **Read:** PMG's `/api/pmg/deliverables`, `/30-day`, `/90-day`,
  `/deliverables/weekly` read `pmg_deliverables` (RLS lets PMG see all
  departments). `deadline` is the denormalised "next target" from
  `pmg_drawing_revisions` (`syncDrawingDeadline`). **Nothing entered PMG-side.**
- **Read:** PMG War Room weekly matrix reads `pmg_hod_weekly_updates` (already
  filtered by `department`).
- **Read:** the scrum board auto-generates `pmg_scrum_tasks` from any
  `pmg_deliverables` deadline landing in the current week.
- **Write:** PMG/ADMIN may edit any deliverable (RLS `is_pmg()`).

### 2.2 Delivery Head ⇄ Design
- `DeliveryHeadDashboard` reads every project's deliverables + weekly updates
  and writes `pmg_delivery_head_remarks` (per project/week). Design HODs see
  those remarks. No schema change — already project-scoped.

### 2.3 Finance ⇄ Design  (NOT connected today — proposal)
- Finance billing (`pmg_billing_collection_entries`) is manual per project.
- **Proposal (later phase, not C10):** a read-only derived metric
  `design_progress(projectId)` = issued revisions / expected, surfaced to
  Finance so billing milestones ("30% design complete → invoice") can
  reference real data. Pure view over `pmg_drawing_revisions`; no new table.

### 2.4 Procurement ⇄ Design  (via Materials — C15)
- `pmg_design_materials.supplier` is free text today (June demo). **Proposal:**
  optional `vendorId` FK → `vendors.id` so a design material request resolves
  to an approved vendor, and Procurement can see demand originating from
  design. Procurement's `vendors` table stays owned by `dept-procurement`;
  design only references it.

### 2.5 HR ⇄ Design
- `Employee.designSubDiscipline` (done) — set by HR / the Mechanical HOD.
- **Proposal:** on a `pmg_drawing_revisions.plannedDate` passing with
  `issuedDate` still null, write an `hr_notifications` row to the drawing's
  `createdBy` + the HOD (reuse the existing notification table + a small cron
  or on-read check). Later phase.

### 2.6 Admin / audit
- Every design write already goes through `audit.service.ts` → `audit_logs`.
  The sub-department "Activity Feed" (item 12) is a filtered read of that —
  no new table.

---

## 3. Proposed NEW tables (beyond C3's two)

### 3.1 `design_sub_departments` — registry (replaces the frontend constant)
```prisma
model DesignSubDepartment {
  id            String  @id                 // "architecture" | "structural" | …
  label         String
  departmentId  String  @map("department_id") // FK -> Department.id ("dept-architecture")
  department    Department @relation(fields: [departmentId], references: [id])
  registerLayout String @default("GFC") @map("register_layout") // "ARCH" | "GFC"
  sortOrder     Int     @default(0) @map("sort_order")
  isActive      Boolean @default(true) @map("is_active")
  @@map("design_sub_departments")
}
```
Mechanical's 5 bands stay a constant (they never change) OR a tiny
`design_sub_disciplines` table if PMG wants to configure them. **Recommend:
constant for bands, table for the 5 sub-departments** so PMG can toggle/rename.
RLS: `readAllAuth`, write ADMIN/PMG.

### 3.2 `pmg_design_inspections` — QA/QC log  (C14)
```prisma
model PmgDesignInspection {
  id             String   @id @default(uuid())
  projectId      String   @map("project_id")     // FK -> pmg_projects.projectId
  department     String                           // 'Architecture' | … | 'PHE&FF'
  subDiscipline  String?  @map("sub_discipline")  // Mechanical band
  drawingId      String?  @map("drawing_id")      // optional FK -> pmg_deliverables.id
  inspectionType String   @map("inspection_type") // "Concrete Pour", "Weld Quality", …
  result         String                           // "Pass" | "Fail" | "Conditional"
  inspector      String
  inspectedOn    String   @map("inspected_on")    // ISO date
  notes          String?
  createdBy      String?  @map("created_by")
  createdAt      DateTime @default(now()) @map("created_at")
  updatedAt      DateTime @updatedAt @map("updated_at")
  @@index([projectId])
  @@index([department, subDiscipline])
  @@map("pmg_design_inspections")
}
```
RLS: same predicate as `pmg_deliverables` (project + design dept/band).

### 3.3 `pmg_design_materials` — procurement pipeline  (C15)
```prisma
model PmgDesignMaterial {
  id            String   @id @default(uuid())
  projectId     String   @map("project_id")     // FK -> pmg_projects.projectId
  department    String
  subDiscipline String?  @map("sub_discipline")
  materialName  String   @map("material_name")
  grade         String?
  quantity      String?                          // free text ("120") to keep June parity
  unit          String?                          // "MT", "cum", "Nos"
  supplier      String?                          // free text today
  vendorId      String?  @map("vendor_id")        // optional FK -> vendors.id (Procurement)
  deliveryDate  String?  @map("delivery_date")   // ISO date
  status        String   @default("Pending")     // Delivered | In Transit | Ordered | Pending
  createdBy     String?  @map("created_by")
  createdAt     DateTime @default(now()) @map("created_at")
  updatedAt     DateTime @updatedAt @map("updated_at")
  @@index([projectId])
  @@map("pmg_design_materials")
}
```
RLS: same design predicate. `vendorId` is nullable and read-only cross-ref.

### 3.4 `pmg_project_sections` — section-group lookup  (optional, replaces free text)
```prisma
model PmgProjectSection {
  id        String @id @default(uuid())
  projectId String @map("project_id")
  department String                        // sections can differ per discipline
  name      String                          // "CHCE BUILDING", "SITE PLAN"
  sortOrder Int    @default(0) @map("sort_order")
  @@unique([projectId, department, name])
  @@map("pmg_project_sections")
}
```
**Recommend deferring** — free-text `pmg_deliverables.section_group` (already
shipped in C3) is fine for v1; promote to this table only if sections need
ordering / reuse across drawings proves painful.

### 3.5 `PmgDrawingRevision.fileUrl`  (optional)
One column: `fileUrl String? @map("file_url")` — R2 link to the actual drawing
PDF for that revision. Ties into the existing `r2Storage` util. **Recommend
adding now** (nullable, free) so "View" works when files are uploaded later.

---

## 4. Revised scope for the PROD migration (C10)

**Additive only. No drops, no type changes, every new column nullable/defaulted.**

Tier 1 — the register (verified on local, ready):
- `pmg_deliverables`: `section_group`, `sub_discipline`, `register_layout`
  (default 'GFC'), `total_deliverables`, `remarks`, `created_by`
- `pmg_drawing_revisions` (new table) + optional `file_url`
- `Employee.design_sub_discipline`
- `Department` upserts: `dept-architecture`, `dept-mechanical`,
  `dept-electrical`, `dept-plumbing` (`dept-structural` exists)
- RLS: the 4 new helpers + updated `pmg_deliverables` / `pmg_drawing_revisions`
  policies

Tier 2 — decide whether to include NOW or in a follow-up migration:
- `design_sub_departments` (§3.1)
- `pmg_design_inspections` (§3.2)
- `pmg_design_materials` (§3.3)

Because Tier 2 is still additive and guarded, folding it into one migration is
low-risk and saves a second prod touch. **Recommendation: one migration with
Tier 1 + Tier 2 table shells** (routes/UI for Inspections/Materials land later
as C14/C15, but the tables exist so we never migrate prod again for them).

Tier 3 — defer:
- `pmg_project_sections` (§3.4) — free text is fine
- Finance `design_progress` view (§2.3), HR deadline-miss notifications (§2.5)

---

## 5. Open questions for sign-off

- **5a.** One migration (Tier 1 + Tier 2 shells) or two (Tier 1 now, Tier 2
  when C14/C15 are built)? — recommend **one**.
- **5b.** `design_sub_departments` as a table, or keep the 5 as a constant +
  `Department` rows? — recommend **table** (PMG-configurable).
- **5c.** Add `PmgDrawingRevision.file_url` now? — recommend **yes** (free).
- **5d.** Materials `vendorId` FK to Procurement's `vendors` now, or leave
  supplier as free text until Procurement integration is scoped? — recommend
  **nullable column now, wire later**.
- **5e.** Confirm nothing else per sub-department is recorded that this misses —
  e.g. RFIs, submittals, transmittals, NCRs, model/BIM files? (The June
  Architecture dashboard had a BIM/LOD concept; Structural had none of these.)
