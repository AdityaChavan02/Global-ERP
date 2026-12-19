# F46 — Costing and inventory valuation

Key: `erp.finance.costing` · P1 · Depends on: F26, F31, F42
Provenance: first-principles; Ind AS 2 / AS 2 (cost formulas FIFO or weighted average; LIFO not permitted; standard cost allowed if close to actual); Carbon docs (behaviour: standard/average/FIFO/LIFO options, WIP via material/time absorption, completion into finished goods, variance sweep at job close, inventory stock account chosen by replenishment type, cost layers independent of accounting cutover). We drop LIFO.

## 1. Purpose and 5 whys
Know what each unit and each job cost, truthfully. Why layers? Backdated and returned goods need original cost. Why variance at close? Standard ≠ actual; the gap must land somewhere visible. Why absorption rates? Overhead is real cost, allocated by a rule not guesswork.

## 2. Model
- Costing method per item (F10): `standard | weighted_avg | fifo`.
- `erp_cost_layer` (item, site, lot, source ledger id, qty_original, qty_remaining, unit_cost, created_at) — FIFO and lot-cost.
- `erp_item_cost` (item, site, method, standard_cost, last_purchase, moving_avg, effective_from) history rows.
- `erp_cost_roll` (run: item, recipe version, material, labour, machine, overhead, outside, total, computed_at, applied bool).
- `erp_wip_ledger` (wo_id, kind material|labour|machine|overhead|outside|scrap_credit|completion, amount, source_event_id, at) — append-only.
- `erp_variance` (wo_id or receipt/bill id, kind purchase_price|usage|efficiency|rate|overhead|scrap|conversion, amount, account, period).
- `erp_recost_job` (trigger backdate|correction|period, scope, status, started/finished, journal_id).
- Overhead: `erp_overhead_rate` (work_centre/dept, basis labour_hr|machine_hr|material_pct|fixed_per_unit, rate, effective).

## 3. Posting maps (data-driven via F42 profiles)
Receipt: Dr stock (raw or FG by replenishment), Cr GR/IR. Bill: Dr GR/IR, Dr/Cr PPV, Cr AP. Issue to WO: Dr WIP, Cr stock. Labour/machine time: Dr WIP, Cr absorption accounts. Completion: Dr finished goods, Cr WIP at standard/actual. Dispatch: Dr COGS, Cr stock. Scrap: Dr scrap/cost of quality, Cr stock/WIP. Adjustment: Dr/Cr inventory adjustment. Customer return: Dr stock, Cr COGS at original layer cost. Landed cost: Dr stock/layers, Cr accrual.

## 4. Rules
- V1 weighted average recomputed on each receipt (new_avg = (value_on_hand + receipt_value)/(qty_on_hand + qty)); issues at current average; precision 6 dp internally, values rounded to paise per entry with residual carried to the next (no drift).
- V2 FIFO consumes oldest layers first, per site/lot; layer exhaustion with negative stock uses last known cost then recost when stock arrives.
- V3 standard cost: receipts at standard; difference to PPV; WO at standard material/rates; at close variances posted (F1).
- V4 job costing: material actual from layers; labour/machine from events at **rate valid on event date**; overhead absorbed by rule; outside processing from PO/bill; at close WIP residual → variance accounts; closed WO is final.
- V5 cost roll-up (F12 F3) previews and then "apply" updates standard costs at period start only (creates revaluation journal for on-hand stock).
- V6 backdated transaction → recost job re-prices affected layers/averages forward, posts adjustment journal; idempotent and bounded by period lock; progress and result visible.
- V7 inventory valuation report by item/site/location/lot with GL tie-out line; difference must be 0.00 else defect.
- V8 co-/by-products share cost by `cost_share_bp`; by-products at NRV if not shared.
- V9 NRV (net realisable value) check at period end: write-down journal where NRV < cost (slow-moving/obsolete provisioning rule by ageing slabs) — Ind AS 2.
- F1 WO variance total = actual cost − standard cost of good output; split material usage/price, efficiency, rate, overhead.
- F2 absorption: overhead_applied = Σ (basis_qty × rate).
- F3 ageing slabs 0–30/31–90/91–180/181–365/365+ by last movement.

## 5. UI
Item cost tab (layers, history); WO cost panel plan vs actual with variances; valuation and ageing reports; "Roll costs" wizard with before/after list and approval.

## 6. Tests
Weighted average with residual carry (no drift over 10k moves); FIFO with returns; rate-by-date lookup; variance split sums; recost idempotency; valuation tie-out invariant; NRV journal.
