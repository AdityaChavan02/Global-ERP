# F31 — Work orders (production jobs)

Key: `erp.production.workorder` · P1 · Depends on: F12, F13, F26, F30, F33, F34
Provenance: first-principles; plan §5 Work Order spec (governs details); Carbon docs (behaviour: job lifecycle Draft/Planned/Ready/In Progress/Paused/Completed/Closed/Cancelled; deadline types ASAP/Hard/Soft/None; operation statuses; make-to-order vs make-to-stock jobs always complete into inventory then ship; recipe copied into job).

## 1. Purpose and 5 whys
The unit of production execution and cost. Why copy the recipe? History must reflect what was built. Why always complete into stock? Shipping from WIP breaks costing and traceability. Why deadline types? A customer's hard date and an internal stock refill are scheduled differently.

## 2. Model
- `erp_work_order` (org, number, item_id, recipe_id, recipe_version, site_id, qty_planned, qty_completed, qty_scrapped, qty_rework, uom, status, priority, deadline_type asap|hard|soft|none, due_date, start_date, release_date, origin so_line|stock|mrp|ecn|rework|project, origin_id, parent_wo_id (sub-assembly), lot_no_out, project_id, cost fields (planned/actual material, labour, machine, overhead, outside, total), notes, config_resolution_id)
- `erp_wo_material` (wo_id, line_no, item_id, qty_required, qty_issued, qty_returned, qty_scrap, issue_policy, pull_location_id, lot constraint, cost_issued, substitute_of)
- `erp_wo_operation` (wo_id, op_no, name, type, work_centre_id, planned_setup_min, planned_run_min, status todo|ready|waiting|in_progress|paused|done|cancelled, qty_in, qty_good, qty_scrap, qty_rework, sched_start, sched_end, actual_start, actual_end, predecessors int[], inspection_id, procedure_instance_id, outside_po_line_id, rate_snapshot jsonb)
- `erp_wo_event` (op_id, kind setup|run|downtime|pause, user_id, start, end, qty, machine_id, reason) — time/qty ledger (append-only).
- Sub-assemblies: WO of child items generated per recipe (multi-level "job tree") with dependency on parent's material line.

## 3. State machine
`draft → planned → ready (released) → in_progress ⇄ paused → completed → closed`; `cancelled` before any consumption (else close short). 
- `ready` requires material availability policy: *all available*, *first op available*, or *none* (setting); inspection of drawing/procedure revision snapshot.
- `completed` when qty_completed ≥ planned (± tolerance) or manual complete with reason; posts output to stock.
- `closed` runs variance sweep (F46), locks edits, freezes record (F34).

## 4. Rules
- V1 creating from sales line sets `deadline_type=hard` (customer) and pegs; from MRP/stock `soft`.
- V2 recipe copied at creation; Recipe changes later do not alter WO; "refresh from recipe" allowed only in draft/planned with log.
- V3 qty change after release limited to ≥ completed; adjusts material requirements proportionally.
- V4 operations start only when predecessors done (or `with_previous`) and prior op has output qty (backward-flow quantity constraint: op N can't consume more than op N−1 produced) unless override.
- V5 material issue modes: backflush at completion/op, manual issue, kit pick (F29). Over-issue allowed with reason (variance); returns to stock supported.
- V6 output: good quantity to stock at *standard or actual cost per setting* in lot/serial; scrap and rework recorded with reason; rework creates routing loop or child rework WO.
- V7 completion with unissued required materials triggers prompt "backflush remaining?" (guard F19).
- V8 outside operations tie to PO (F23): releasing the op creates PO draft/challan; completion on receipt.
- V9 cost: material at issue cost layer; labour = Σ run/setup time × rate valid at event date; machine similarly; overhead per work-centre basis; outside = PO charges; WIP = accumulated − completed value.
- V10 cancellation unwinds reservations; consumed material returned or scrapped before cancel.
- F1 required_qty(line) = qty_planned × qty_per_base × (1 + scrap)/yield.
- F2 completion % = Σ op_done_time_weighted; projected end from F32.

## 5. Actions
`wo.create/from-so/from-planned`, `wo.release`, `wo.issue-material`, `wo.return-material`, `wo.complete-output`, `wo.complete`, `wo.close`, `wo.split`, `wo.reschedule`, `wo.hold/resume`, `wo.cancel`, `wo.print-traveller`.

## 6. UI
Job board (Kanban by status) and list; WO page = timeline of operations with Gantt strip, materials with availability colour, cost vs plan card, traceability tab, "Why late?" using F32 explanation.

## 7. Tests
State transitions matrix; quantity flow constraint; over-issue variance; rate snapshot timing; WIP tie-out to GL; close variance sweep; cancel unwind.
