# Design Department — feature history (git archaeology, Apr–Aug 2026)

Written 2026-09-02 at the user's request: "look at the commits around March
April May June … check for features and give me a description first."

The repo's first commit is **2026-04-30** (nothing exists before that). All
design-department work happened May–August.

---

## Timeline

### 2026-06-16 · `0080640` (contributor) — "Added PMG Dept."
- `PMGDashboard.tsx` (210 lines) — a **vendor-governance** screen only:
  "Project Management and Governance › Vendor Database", a filterable +
  paginated master-vendor table. No drawings, no disciplines.
- `rag_backend/seed-pmg.ts` — creates the `dept-pmg` Department + a PMG user
  (`pmg@example.com` / `123456`).

### 2026-06-19 · `f26c480` (contributor) — the FIRST discipline dashboard
`StructuralDashboard.tsx` (578 lines), fully self-contained, **all demo data,
no backend**. This is the original "design department feature". It had **four
inner tabs**:

| Tab | What it was |
|---|---|
| **Projects** | `StructuralProject[]` — name, location, type, status (Active/On Hold/Completed/Review), % progress bar, lead engineer, budget, priority dot. Row click → project detail. |
| **Drawing Register** | `DrawingRecord[]` — **Drawing No.** (`STR-FDN-001-R3`), Title, Type, **Rev** (R0…R4), **Status** (Approved / Under Review / Superseded / Draft), Uploaded By, Date, "View" action. Search + status filter. |
| **Inspections** | `InspectionLog[]` — QA/QC log: Project, Inspection Type (Concrete Pour, Weld Quality, Pre-stress Check, Reinforcement Check…), **Result** (Pass / Fail / Conditional), Inspector, Date, Notes. |
| **Materials** | `MaterialItem[]` — procurement pipeline: Material, Grade, Quantity, Unit, Supplier, Delivery Date, **Status** (Delivered / In Transit / Ordered / Pending). |

Plus: KPI cards (Active Projects, Approved Drawings of N, Pending Actions =
failed/conditional inspections, Materials in Pipeline), a **Site Activity
Feed** (live event stream), and a **Structural Team** roster.

### 2026-08-11 · `44cf087` (contributor) — "Pmg" — big rewrite + expansion
- Added `ArchitectureDashboard`, `MechanicalDashboard`, `ElectricalDashboard`,
  `PlumbingDashboard` as **siblings** of Structural (~460 lines each,
  near-clones of one template).
- Added the **backend-connected** register: `DepartmentDeliverablesSchedule.tsx`
  (the organization doc-number composer + `/api/pmg/deliverables` CRUD + set-deadline),
  `DepartmentScrumBoard.tsx`, `pmg.routes.ts`, the `PmgDeliverable` /
  `PmgScrumTask` models, `seed-test-drawings.ts`.
- **Restructured every discipline dashboard** to three OUTER tabs:
  **Overview** (analytics charts + a projects table) / **Deliverables &
  Deadlines** / **Weekly Scrum**.

**⚠️ What was lost here.** The June Structural dashboard's **Drawing Register,
Inspections and Materials inner tabs were dropped** from the render. Their
data (`demoDrawings`, `demoInspections`, `demoMaterials`), filters
(`filteredDrawings`…), the `tabs` array and `statusOptions` were left in the
file as **orphaned dead code** — they are the ~15 `no-unused-vars` lint errors
still in `StructuralDashboard.tsx` today. The four new sibling dashboards never
had Inspections/Materials at all. The Site Activity Feed + Team roster survive
only in Structural (as demo data).

### 2026-08-19 – 08-21 · unified shell
- `ed36a5c` "Migrate all 11 legacy department dashboards into unified app
  shell" — stripped each dashboard's own navy header/nav (the shared
  `TopNavbar` + `LeftSidebar` own that now); mounted as routed `AppShell`
  children.
- `4cbbf67` added `DeliveryHeadDashboard.tsx`.

---

## The "good features" and where they stand

| June feature | Status today | Track C |
|---|---|---|
| **Drawing Register with a Rev column** (R0…Rn per drawing, Draft→Under Review→Approved→Superseded lifecycle) | Replaced by `DepartmentDeliverablesSchedule` which has **one flat `deadline`**, no revision history | **Being restored** — `pmg_drawing_revisions` makes each revision (T1/S1/R0…) a first-class row with planned + issued dates; this is the core of C3–C7 |
| **Inspections / QA-QC log** per discipline | **Gone** (orphaned demo data in Structural only) | not in scope — decide: restore now, or separate backlog item |
| **Materials procurement pipeline** per discipline | **Gone** (orphaned demo data in Structural only) | not in scope — decide: restore now, or separate backlog item |
| **Site Activity Feed + Team roster** | Demo-only, Structural only | cosmetic; fold into the C7 dashboard or drop |
| **the organization doc-number composer** (`documentNumberStandard.ts`) | Live in `DepartmentDeliverablesSchedule` | reused as-is in C7 |
| **Backend `pmg_deliverables` + `/api/pmg/deliverables`** | Live | extended in C3–C6 |

**Net:** the register-with-revisions feature the user remembers is exactly
what Track C rebuilds properly (on a real backend + RLS, not demo data).
Inspections and Materials are separate features that were dropped and are not
currently planned — they need a decision.
