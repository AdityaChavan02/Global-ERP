# F34 — Production record, scrap, rework and yield

Key: `erp.production.record` · P1 · Depends on: F31, F33, F28, F46
Provenance: first-principles (batch/device history record concept; ISO/IATF evidence); Carbon docs (behaviour: per-job history of materials with lots, steps, scrap, output, material purchases; Review → Confirm → Superseded versions with correction reasons; printable PDF/CSV/JSON).

## 1. Purpose and 5 whys
A frozen, signed history of how each lot/unit was made. Why? Customers, auditors and recalls ask. Why versioned corrections? Records must never be silently overwritten; fixing a typo creates a superseding version with a reason. Why machine-readable export? Large customers demand data packs.

## 2. Model
- `erp_prod_record` (org, wo_id, version int, status review|confirmed|superseded, generated_at, confirmed_by, confirmed_at, supersedes_id, correction_reason, snapshot jsonb (materials, lots, operations, steps, measurements, scrap, rework, people, gauges, durations, deviations, NCR links, certificates), file_id (PDF), checksum)
- `erp_scrap_entry` (wo_id, op_id, item_id, qty, reason_id, cause_code, cost, evidence_file_ids, ncr_id) — financial posting via F27/F46.
- `erp_rework_entry` (wo_id, op_id, qty, reason, rework_wo_id | loop_back_op_no, result).
- `erp_yield_stat` (item, work_centre, period, qty_in, qty_good, qty_scrap, yield_pct) — derived nightly.

## 3. Rules
- V1 record generated at WO completion in `review`; QA confirms (signature) → `confirmed`; edits create `v+1` with reason and mark old `superseded` (never deleted).
- V2 snapshot content derived only from ledgers/events (not user-typed summary) so it can be regenerated and compared (diff on correction).
- V3 export forms: PDF with company template (F06), CSV bundle, JSON (stable schema versioned) for customer portals.
- V4 scrap reasons controlled list with cause hierarchy (material, machine, method, man, measurement, environment) to feed Pareto.
- V5 rework: allowed only with defined routing loop or rework WO; rework consumption/time cost to the rework (cost of poor quality account).
- V6 yield: F1 yield% = good/(good+scrap+rework) per op/work centre; trend and control-limit flags (±3σ rolling).
- V7 retention ≥ 10 years for regulated customers (config); legal hold.

## 4. UI
WO → Record tab: summary, lots-in/lots-out table, step data, photos, signatures; "Compare with previous version"; Pareto of scrap causes dashboard; yield by work centre.

## 5. Tests
Regenerate equals confirmed snapshot unless data changed; supersede chain; export schema validation; scrap cost posting; yield math.
