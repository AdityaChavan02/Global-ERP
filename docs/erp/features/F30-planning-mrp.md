# F30 — Planning (MRP) with pegging

Key: `erp.production.planning` · P1 simple net, P2 full · Depends on: F10, F12, F17, F23, F26, F31, F32
Provenance: first-principles (MRP II netting: gross → net → lot size → offset by lead time); Carbon docs (behaviour: demand incl. sales orders, job materials, forecasts; supply incl. on-hand, open jobs/POs; suggest-only never auto-orders; actions Order/Expedite/Defer/Increase/Decrease/Cancel/Overdue/Transfer; Planned/Firm/Converted; time fence; forecast consumption window).

## 1. Purpose and 5 whys
Tell the planner what to make/buy, how much, by when — and **why**. Why suggest-only? Buying/making is a commitment; the planner owns it. Why pegging? "Why am I told to buy this?" must answer with the order that caused it. Why action messages? Most planning is adjusting existing orders, not creating new.

## 2. Model
- `erp_plan_run` (org, site_scope, mode full|net_change, horizon_days, started_at, finished_at, status, stats, parameters jsonb)
- `erp_demand` (derived per run) (run_id, item_id, site_id, due_date, qty, source_type so_line|wo_component|forecast|reorder|transfer|project|safety, source_id, priority)
- `erp_supply` (derived) (run_id, item_id, site_id, avail_date, qty, source_type on_hand|po_line|wo_output|transfer_in|planned_order)
- `erp_planned_order` (id, run_id, item_id, site_id, kind make|buy|transfer, qty, start_date, due_date, status planned|firm|converted|dismissed, supplier_id, converted_doc_id, pegging jsonb [{demand_id, qty}], note)
- `erp_plan_action` (run_id, kind order|expedite|defer|increase|decrease|cancel|overdue|transfer, target_type po_line|wo|planned_order, target_id, current_date/qty, suggested_date/qty, reason text, priority, state open|assigned|done|dismissed, assignee)
- `erp_forecast` (org, item, site, bucket_date (week), qty, kind statistical|manual|customer_schedule, consumed_qty)
- `erp_plan_param` (item/site: lot_size_rule lot_for_lot|fixed|min_max_multiple|period_days, safety_stock, safety_days, lead_time_days (buy/make), planning_fence_days, scrap_bp, yield).

## 3. Algorithm (per run, per item low-level-code order)
1. **Low-level code** each item (max BOM depth where used) so parents planned before children.
2. **Gross requirements** by date from demand sources; forecast consumed by actual orders inside the consumption window (look-back/ahead days) to avoid double count.
3. **Net**: projected on-hand starts at nettable on-hand − hard reservations; add scheduled supply by date; subtract demand; when projected < safety_stock, create **planned order** sized by lot rule, due at the shortage date.
4. **Offset**: start = due − lead time on the working calendar (F13 calendars; buy lead from supplier item).
5. **Explode** make planned orders via F12 to child demand (scrap/yield), with phantom flattening.
6. **Action messages** against existing supply: expedite (supply later than need), defer (earlier than need beyond tolerance), increase/decrease (qty mismatch), cancel (no demand), overdue (due date past), transfer (surplus at another site).
7. **Time fence**: inside the planning fence only action messages, no new planned orders (stability); firm planned orders are never altered, only flagged.
8. **Pegging** stored per planned order/action; can be traced to the earliest demand and customer order.
Complexity: item-level bucket arrays of daily buckets for 90 days; target 50k items × 90 days < 2 minutes; net-change mode re-plans only items touched since last run (outbox events).

## 4. Rules
- V1 planner can **firm**, **dismiss** (with reason, stays dismissed for the same cause), **convert** (creates PO draft / WO draft / transfer / requisition) or **assign** actions.
- V2 conversion respects approvals and guard rules; MRP never posts or confirms.
- V3 runs: scheduled (e.g. every 3 h), on demand, and event-debounced for critical items; one run per site-scope at a time (advisory lock).
- V4 suggestions identical to previous run keep identity (stable ids, no flicker); changed ones show "what changed".
- V5 supersession (F15) and substitutes (F10) honoured when exploding/netting.
- V6 forecast types: manual weekly grid, statistical (moving average/seasonal, P2), customer schedules (blanket releases).
- V7 every planned/suggested quantity shows its **explain** string in plain language.
- V8 safety: lead times from F13/F23 actuals vs master drift report (suggests updates).
- F1 projected_on_hand[t] = on_hand + Σ supply(≤t) − Σ demand(≤t).  F2 planned_qty = lot_rule(max(0, safety_stock − projected_on_hand[t])).

## 5. Actions
`plan.run`, `plan.explain(item)`, `plan.convert(planned_order)`, `plan.firm`, `plan.dismiss`, `plan.shortage-board`, `forecast.upload`.

## 6. UI
Planner workbench: **exceptions first** (late, shortage, expedite) not item lists; each row has a one-click action and a "why" popover with pegging tree; item drill: time-phased grid (demand/supply/projected) for 12 weeks.

## 7. Tests
Golden MRP cases (lot-for-lot, fixed lot, safety, phantom, scrap, two-level, time fence); forecast consumption; action-message classification table; pegging total equals demand; stable ids across identical runs; performance benchmark.
