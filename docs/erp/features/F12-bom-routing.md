# F12 — Bill of materials and routing ("recipe")

Key: `erp.master.recipe` · P1 · Depends on: F10, F13
Provenance: first-principles (BOM and routing are universal manufacturing concepts); Carbon docs (behaviour: Draft/Active/Archived versions, only Draft editable; "get recipe" copies into a job; kit vs sub-assembly; operations typed Process/Assembly/Inspection/Outside processing; sequencing "after previous / with previous" and explicit dependencies).

## 1. Purpose and 5 whys
Say exactly what goes in and what steps make it. Why versions? Planning uses Active; engineering edits Draft safely. Why copy into the job? A running job must not change when the master changes. Why operation-level dependencies? Real routings branch (weld A and B in parallel, then paint).

## 2. Model
- `erp_recipe` (org, item_id, version int, status draft|active|archived, base_qty, yield_pct, effective_from, effective_to, change_notice_id null, note)
- `erp_recipe_line` (recipe_id, line_no, kind item|phantom|service|co_product|by_product, component_item_id, qty_per_base (numeric 18,6), unit, scrap_bp, issue_policy backflush|manual|kit, pull_location_id, substitute_group, optional bool, operation_no link, cost_share_bp for co-products, notes, custom)
- `erp_routing_op` (recipe_id, op_no, name, type process|assembly|inspection|outside, work_centre_id, process_id, setup_min, run_min_per_unit, run_basis per_unit|per_batch, labour_min, overlap_pct, supplier_id/service_item for outside, inspection_plan_id, procedure_id (F35), tools[], required_skills[], sequence_mode after_previous|with_previous|explicit, predecessors int[])
- `erp_recipe_param` (for configurator F14).

## 3. State machine
`draft → active → archived`; activating archives the previous Active of the same item whose effectivity overlaps (unless effectivity-dated); archived can be re-activated as a **new draft copy** (never edited). Exactly one Active per (item, effective date).

## 4. Rules
- V1 no cycles (recursive check on activate); depth ≤ 12.
- V2 component must be active and not obsolete at activation; warns on obsolete in drafts.
- V3 phantom items explode inline (no stock, no work order); co-products' cost_share_bp must sum to 10000 with the main item.
- V4 qty with scrap: planned qty = qty_per_base × (1 + scrap_bp/10000) / (yield_pct/100).
- V5 operations: at least one op for `make` items on activation; every `with_previous` has a predecessor; DAG check; outside ops need a supplier-able service item.
- V6 an operation's work centre must be able to run its process (F13) else error.
- V7 recipe cannot be deleted if used by any work order/quote; archive instead.
- V8 changes to Active only via new version or a change notice (F15); no in-place edits.
- F1 explode(item, qty) = Σ lines recursively, multiplying qty_per_base × (1+scrap) with phantom flattening; returns flat requirement list with levels and operations list with times.
- F2 operation time = setup + run_min × qty (per_unit) or run_min × ceil(qty/batch) (per_batch); machine vs labour split by work-centre rate model.
- F3 rolled-up standard cost = Σ material (at cost) + Σ op time × (labour+machine+overhead rate) + outside-process price (F46).

## 5. Actions
`recipe.create/copy/activate/archive`, `recipe.explode(item, qty, date)`, `recipe.where-used(item)`, `recipe.compare(v1,v2)` (diff), `recipe.cost-rollup`, `recipe.import`.

## 6. UI
Two panes: Materials (tree grid with inline qty/scrap edits, substitutes) and Operations (ordered list + small flow diagram of predecessors). Cost roll-up panel on the right, updates live. "Compare with previous version" button.

## 7. India
Job-work (subcontracting) operations: outside op generates challan flow (F23, Form GST ITC-04 data) — tracks material sent and returned.

## 8. Improvements
Alternate routings (primary/secondary) with auto-choice by load (P2); effectivity dates (not only versions); bulk where-used replace via change notice; time standards history (actual vs standard feeds back suggestions from F34).

## 9. Tests
Cycle rejection; phantom flattening; co-product costs sum; two actives same date rejected; explode golden cases (3-level, scrap, yield); DAG validations.
