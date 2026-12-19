# F35 — Work procedures, operation batching and assembly instructions

Key: `erp.production.procedures` · P2 (procedures, batching), P3 (3D assembly) · Depends on: F12, F31, F33, F38
Provenance: first-principles; Carbon docs (behaviour: versioned procedures with typed steps copied onto operations; batching groups unstarted ops from several jobs on a batchable process with shared setup and proportional time allocation; 3D assembly step guidance from CAD — we defer CAD-to-3D to P3 and build photo/PDF instructions first).

## 1. Purpose and 5 whys
Make every operator do the job the same way and capture the data. Why versioned? Controlled documents (ISO 9001 §7.5). Why typed steps? Capture measurements, not just ticks. Why batching? Furnace, plating, laser-nesting runs serve several jobs at once; time and cost must still be allocated fairly per job.

## 2. Procedures
- `erp_procedure` (org, name, version, status draft|active|archived, kind work_instruction|setup|inspection|safety, body rich text, tags, approval_state) — **one Active version per name** (activating archives the previous; DB constraint).
- `erp_procedure_step` (procedure_id, order, name, description, type task|value|measurement|checkbox|timestamp|person|list|file|photo|inspection|signoff, unit_id, min_value, max_value, target, list_options, file_types, required, safety_critical)
- On a recipe operation the procedure version is **referenced**; at WO creation the procedure is **copied** into `erp_wo_step` (so history is stable) with captured results (value, by, at, out_of_tolerance flag).
Rules: measurement steps require unit; list steps require options; out-of-range measurement flags NCR prompt (F37); safety-critical steps require sign-off by a skilled person (F40).
Approval before Active via F04. New version = copy of current into draft.

## 3. Batching
- `erp_op_batch` (org, number, process_id, work_centre_id, status planned|released|running|done|cancelled, setup_actual_min, run_actual_min, load_qty_total, capacity_max, notes)
- `erp_op_batch_member` (batch_id, wo_op_id, qty, share_basis qty|weight|area|time)
Flow: planner selects unstarted ops of same process/work centre → system checks capacity (process max_batch_qty) → release; one shared setup and timer; at completion actual time is **allocated to members proportionally** (F1) and costs, quality outcomes and traceability recorded per member WO.
- V1 members only from same site, same process, same work centre, status ready.
- V2 failure of a batch member's quality does not fail others unless the process says whole-batch (furnace cycle) — flag on process.
- F1 member_time = batch_time × member_weight / Σ weights.

## 4. Assembly instructions (staged)
Stage 1 (P2): per-operation instruction pages: ordered steps with photos/PDF/video, part callouts, torque values, tools needed — authored in the same procedure editor. Stage 2 (P3): import STEP/GLB model, auto-suggest explode order and show 3D walk-through (converter service, external to the app; no third-party code of red licence).

## 5. Tests
One-active constraint; copy-on-WO stability after new version; measurement OOT prompt; proportional allocation sums exactly (largest-remainder rounding); batch capacity rule.
