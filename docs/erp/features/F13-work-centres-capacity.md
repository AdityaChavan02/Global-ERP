# F13 — Work centres, processes, shifts and capacity

Key: `erp.master.workcentres` · P1 · Depends on: F01, F10 (units), F40 (skills)
Provenance: first-principles (capacity = time available × efficiency); Carbon docs (behaviour: work centres with labour/machine/overhead rates, shifts, processes inside/outside, required abilities warn-or-block, maintenance downtime reduces capacity; work centre distinct from fixed asset).

## 1. Purpose and 5 whys
Know where work can happen, at what cost and how many hours exist. Why separate from fixed assets? Finance depreciates an asset; planners schedule a capability that may span machines. Why rates snapshot onto estimates but live on actuals? Quotes must be stable; costing must be true.

## 2. Model
- `erp_process` (org, code, name, kind inside|outside|both, batchable bool, max_batch_qty, requires_inspection bool)
- `erp_work_centre` (org, site_id, code, name, dept dimension, labour_rate_hr_paise, machine_rate_hr_paise, overhead_rate_hr_paise, overhead_basis labour|machine|fixed, efficiency_pct default 85, utilisation_target_pct, always_on bool, calendar_id, fixed_asset_id null, parallel_capacity int (machines/stations), status active|down|retired)
- `erp_work_centre_process` (work_centre_id, process_id, speed_factor)
- `erp_work_centre_skill` (work_centre_id, skill_id, min_level, enforcement warn|block)
- `erp_calendar` (org, site_id, name) + `erp_calendar_shift` (calendar_id, weekday, start, end, break_min) + `erp_calendar_exception` (date range, kind holiday|extra|shutdown, note)
- `erp_downtime_window` (work_centre_id, start, end, reason, source maintenance|breakdown|manual, maintenance_dispatch_id) — **subtracts capacity**.
- `erp_capacity_snapshot` (work_centre_id, day, available_min, loaded_min, planned_min) — derived nightly + on change, for load charts.

## 3. Rules
- V1 capacity ladder for a day: `always_on` → work centre calendar → site calendar → default Mon–Sat 8 h (configurable). First defined wins; exceptions overlay.
- F1 available_min(day) = Σ shifts − breaks − downtime overlap, × parallel_capacity × efficiency_pct/100.
- V2 rates are paise/hour; rate change creates a dated history row; estimates snapshot rate at quote/WO creation, actuals use rate valid on the production date (F46).
- V3 skill enforcement: `block` prevents starting an operation by someone below min level (F33), `warn` records an override.
- V4 retiring a work centre with open operations is blocked; reassign first.
- V5 a process flagged outside has no machine rate; planning uses supplier lead time (F23).
- V6 batchable processes allow F35 batching.
- V7 downtime overlaps trigger replan of affected scheduled operations (F32) with notification.

## 4. Actions
`wc.create/update/retire`, `wc.set-rates(effective_date)`, `calendar.create/add-exception`, `wc.load(range)` (loaded vs available), `wc.what-if-downtime`.

## 5. UI
Work-centre list as capacity heat-strip (next 4 weeks, red where load >100%); detail: rates, processes, skills, calendar, downtime; simple "mark down for 2 h" button feeding maintenance.

## 6. India
Shift patterns per Factories Act limits (warn if scheduled hours > 9/day or 48/week); holiday calendars by state; overtime flag flows to HRMS attendance link (optional).

## 7. Tests
Ladder precedence; downtime subtraction; efficiency; rate-history lookup; skill block; Factories Act warn.
