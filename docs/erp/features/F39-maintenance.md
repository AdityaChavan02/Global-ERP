# F39 — Maintenance (preventive, breakdown, spares)

Key: `erp.maintenance.core` · P2 · Depends on: F13, F26, F33, F48, F40
Provenance: first-principles (TPM/PM schedules, MTBF/MTTR are standard measures); Carbon docs (behaviour: dispatches against a work centre, reactive and generated from preventive schedules, executed on the floor app, downtime subtracts capacity).

## 1. Purpose and 5 whys
Keep machines running and prove it. Why link to work centres? Downtime changes capacity and schedule instantly. Why spares consumption in the same stock ledger? Cost and availability in one place.

## 2. Model
- `erp_asset_equipment` (id, org, work_centre_id, fixed_asset_id, code, name, make, model, serial, installed_on, criticality A|B|C, status running|down|maintenance|retired, meter_kind hours|cycles|none)
- `erp_pm_schedule` (equipment_id, name, trigger calendar|meter|both, every_days, every_meter, checklist procedure_id, estimated_min, skill_id, lead_days, active, last_done_at, last_meter)
- `erp_meter_reading` (equipment_id, at, value, source manual|machine_signal)
- `erp_maint_dispatch` (number, equipment_id, kind preventive|breakdown|inspection|calibration|improvement, priority, status open|assigned|in_progress|waiting_parts|done|cancelled|closed, reported_by, reported_at, problem, root_cause, assignee, started_at, finished_at, downtime_start/end, labour_min, parts jsonb [{item, qty, cost}], cost_paise, ncr_id, follow_up_dispatch_id)
- `erp_maint_part_use` (dispatch_id, item_id, qty, ledger_id) — issues from stores.

## 3. Rules
- V1 PM generation job creates dispatches `lead_days` before due (calendar) or when meter ≥ threshold; no duplicate open dispatch for same schedule.
- V2 breakdown dispatch from floor sets work-centre `down`, creates `erp_downtime_window` (F13), triggers F32 replan; closing ends downtime.
- V3 completion requires checklist done, downtime end, parts recorded; root cause required for breakdowns >30 min (list + free text).
- V4 spares issue via stock transfer to maintenance cost centre; expense posting to maintenance account with equipment dimension (F42).
- V5 KPIs (F1): MTBF = operating time / failures; MTTR = Σ repair time / failures; PM compliance = done on time / due; OEE inputs = availability (from downtime) × performance × quality (P2 using F34 and F33).
- V6 repeat failure (same equipment+cause 3× in 90 days) flags for review.
- V7 safety lock-out/tag-out checklist step mandatory for equipment flagged hazardous.

## 4. UI
Equipment page: status, schedule, history, cost, KPIs. Floor app: "Machine down" one-tap with reason; technician dispatch inbox. PM calendar view.

## 5. Tests
Meter trigger; duplicate guard; downtime→capacity; KPI formulae; LOTO enforcement.
