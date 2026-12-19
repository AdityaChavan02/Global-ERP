# F15 — Engineering change notice (ECN)

Key: `erp.master.ecn` · P2 · Depends on: F10, F12, F04, F37
Provenance: first-principles (ISO 9001 §8.5.6 change control; IATF 16949); Carbon docs (behaviour: grouped part changes staged in hidden drafts, released together; stages; implementation lock; impact view; supersession phase-over).

## 1. Purpose and 5 whys
Change drawings/recipes without breaking running work. Why stage drafts? Live planning must not see half-finished edits. Why one notice for many parts? A design change touches an assembly and its children together. Why an impact view? Engineers must see open orders affected before they commit. Why lock at implementation? Content reviewed must equal content released.

## 2. Model
- `erp_ecn` (org, number, title, reason, description, category_id, priority, source_type manual|ncr|customer|supplier, source_id, assignee, due_date, stage, created_by, released_at)
- `erp_ecn_item` (ecn_id, item_id, change_type `recipe_version|new_revision|replacement|new_item`, draft_recipe_id, new_item_id, cutover_mode `immediate|run_out_stock|on_date|after_order`, cutover_date, discontinue_date, successor_effective_date, notes)
- `erp_ecn_task` (ecn_id, template_id, title, assignee, status pending|in_progress|done|skipped, due, order)
- `erp_ecn_impact` (cached where-used: entity, id, qty/open status, computed_at)
- `erp_supersession` (org, old_item_id, new_item_id, mode, from_date, ratio, created_by_ecn_id) consulted by F30 and F12 explode.
Drafts are real `erp_recipe` rows with `ecn_id` set and status `draft`, **invisible** to selectors, planning, jobs and costing until release (V3).

## 3. State machine
`draft → started → engineering_complete → implementation → done`; `cancelled` from any open stage; `reopen`: implementation→engineering_complete; cancelled→draft. `done` is permanent (new ECN for further change).

## 4. Rules
- V1 notifications on started/implementation/done to assignee and task assignees (not the actor).
- V2 at `implementation` engineering fields are read-only (server-enforced); workflow fields (tasks, assignee, due) remain editable.
- V3 release in one transaction: activate drafts (archiving priors per F12), create/reveal new items, write supersessions, stamp `released_at`; all-or-nothing.
- V4 release requires: all required tasks done or skipped-with-reason, approval per F04 if rule exists, no failing validations (cycles, obsolete components).
- V5 impact panel is informational but release writes an **impact acknowledgement** record (who saw how many open orders).
- V6 cutover `run_out_stock`: old revision stays plannable until stock ≤0, then supersession flips; `on_date` flips by date; open work orders keep their recipe copy unless user re-explodes with a reason.
- V7 NCR (F37) can spawn an ECN carrying the NCR as source and linking back on release.
- V8 delete of ECN discards drafts and new items it minted (only before implementation).

## 5. UI
List with expandable rows (items touched, old → new); ECN page: Changes (diff of materials/operations/properties per item), Impact, Tasks, Approvals. Release dialog repeats the diff once more.

## 6. Tests
Draft invisible to MRP; atomic release; lock enforced via stale tab; supersession flips on date; impact count equals where-used query.
