# Drawing Register format (from sample-drawing-register.xlsx)

Sample workbook: `docs/reference/sample-drawing-register.xlsx`
(project 1007 – M&M Nagpur, exported 2026-07-01). Two sheets, one per sub-department,
representing the two register **layouts**.

## Layout A — "Architectural" (Architecture sub-department only)

| Sr. No. | Drawing No | Description | TENDER DRAWINGS (T1…Tn) | SCHEMATIC (S1…Sn) | GOOD FOR CONSTRUCTION (R0…Rn) | Status | Total no. of deliverables | Remarks |

- Under `TENDER DRAWINGS`, `SCHEMATIC`, and `GOOD FOR CONSTRUCTION` are dynamic
  revision sub-columns. In the sample, Tender = T1..T5, GFC = R0..R3. Schematic is
  called out by the user ("tender or schematic columns with revisions") — treat it as
  a third revision family with the same shape.
- **Each revision cell holds a date** (the date that revision was issued / is planned).
  e.g. `T1 = 06.05.2026`, `R0 = 25.06.2026`.
- `Total no. of deliverables` = how many revisions are expected for that drawing.
- Footer rollup: Total deliverables / No. submitted / % Completed.

## Layout B — "GFC-only" (Structural, Mechanical, Electrical, Plumbing, Fire Fighting)

| Sr. No. | Drawing No | Description | GOOD FOR CONSTRUCTION (R0…Rn) | Status | Remarks |

- Only the GFC revision family (sample: R0..R5). No Tender, no Schematic.
- Each GFC cell holds a date.

## Section grouping (both layouts)

Drawing rows are grouped under **section headers** that span the full row:
`SITE PLAN`, `INFRA WORK`, `CHCE BUILDING`, `TRACTOR PDI SHED`, `GENERAL DRAWINGS`,
`SITE & INFRA WORK`. These are building / zone / package groupings within one project's
register. A drawing belongs to exactly one section.

## Mechanical sub-disciplines

Mechanical's register is further banded by sub-discipline —
`Fire Fighting`, `ELV`, `Instrumentation`, `Utility` — shown as horizontal row-groups
(another grouping level below the section header). Only Mechanical has this.
NOTE: "Fire Fighting" also appears in the user's top-level sub-department list; confirm
with the user whether FF is its own sub-department, a Mechanical sub-discipline, or both.

## Drawing-number format

Drawing numbers follow the organization's standard already implemented in
`Frontend/src/app/constants/documentNumberStandard.ts` (`composeDocNumber`,
ORG/AREA/DISCIPLINE/DOC_TYPE/REVISION code tables). Sample: `1007-CLT-00-AR-001`
= `<projectId>-<org>-<area>-<discipline>-<seq>`. The "add a sheet to the register"
UI (dropdowns + form) is the modal in
`Frontend/src/app/components/DepartmentDeliverablesSchedule.tsx`.
