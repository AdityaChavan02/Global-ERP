# F32 — Finite-capacity scheduling

Key: `erp.production.scheduling` · P2 · Depends on: F13, F31, F40
Provenance: first-principles (forward finite loading, priority dispatch rules); Carbon docs (behaviour: forward placement on capacity from a ladder, qualified-person availability, deadline-class ordering, projected vs due dates, pinned targets, Gantt with explanation notes, conflict vs cannot-schedule, debounced replans, late notifications).

## 1. Purpose and 5 whys
Turn due dates into believable start/end times per machine and tell which orders will be late and why. Why finite? Infinite capacity promises dates plants cannot meet. Why explanations? Planners need to fix causes, not stare at red bars. Why debounce? Every shop-floor event would otherwise thrash the plan.

## 2. Model
- `erp_schedule_run` (org, site_id, trigger event|manual|nightly, started_at, finished_at, ops_scheduled, ops_late, ops_unschedulable, params)
- `erp_schedule_slot` (op_id, work_centre_id, start, end, setup_part, run_part, source auto|pinned, run_id, explanation jsonb) — current plan; history per run in `erp_schedule_history`.
- `erp_schedule_issue` (op_id, kind conflict|unschedulable|late|material_wait|no_skill|no_calendar, detail, severity)
- `erp_pin` (op_id, kind start|end|work_centre, value, reason, by).

## 3. Algorithm
1. Order ready/open operations by dispatch priority: deadline class (hard > soft > asap > none), then due date, then slack ratio, then priority field.
2. For each op in priority order, forward-place at earliest time ≥ max(predecessor ends, material-ready date, release date, now) where the work centre has capacity (F13 available minutes ladder, minus downtime, minus already-loaded slots) and a **qualified person** exists if skill enforcement is `block` (F40 availability incl. leave from HRMS link).
3. Operations may split across shifts/days; overlap_pct lets next op start early.
4. Compute projected completion of each WO = last op end; compare to due: *late* if projected > due.
5. Pinned ops are fixed first; others plan around them; infeasible pins raise `conflict`.
6. Unschedulable (no work centre capable / no calendar / skill missing) are listed separately — not silently dropped.
7. Replan triggers (events from F33/F13/F31) are **debounced** (e.g. 30–120 s window, coalesced per site), run incrementally from the earliest affected time; full nightly rebuild.
8. Late-job notifications only when status *changes* to late or lateness grows by a threshold.
Explanation per op: "Waited 2 h 10 m for Lathe-2 (busy with WO-1021), then 45 m for operator with MIG skill" — built from decisions logged during placement.

## 4. Rules
- V1 schedule never changes quantities, dates on documents, or releases — it **projects**; promised dates are changed by humans (F17).
- V2 manual drag on Gantt creates a pin with reason; unpin restores auto.
- V3 forward only by default; backward (latest-start) calc available for what-if "when must we start to hit due" (slack).
- V4 horizon default 30 days, 200 work centres × 5,000 ops < 30 s.
- V5 changeover/setup groupings (P3): sequence-dependent setup matrix.
- F1 slack = due − projected_end; F2 load% = loaded/available per day.

## 5. UI
Gantt by work centre with swimlanes, zoom, colour by order/customer/lateness; side panel "why" per bar; "conflicts" and "can't schedule" tabs; what-if toggle (add shift, mark machine down) shows delta without saving.

## 6. Tests
Priority ordering; capacity ladder; qualified-person constraint; pin conflict; debounce coalescing; explanation determinism; performance benchmark.
