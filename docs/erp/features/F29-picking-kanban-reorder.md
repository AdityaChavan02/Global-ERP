# F29 — Picking lists, kanban and reorder policies

Key: `erp.inventory.replenish` · P2 · Depends on: F26, F30, F23, F31
Provenance: first-principles (pull systems, min/max); Carbon docs (behaviour: picking lists stage job material to lineside bins as transfers; kanban = printed pull signal creating PO/job/transfer when scanned; reorder policies manual/demand-based/fixed/max).

## 1. Purpose and 5 whys
Feed the line without hunting and refill without a planner. Why picking lists? Material for a work order should be staged once, not fetched per operation. Why kanban beside MRP? Cheap, high-volume items (fasteners) are cheaper to pull than to plan.

## 2. Picking
`erp_pick_list` (number, site, source work_order|sales_order|transfer, wanted_by, status draft|released|in_progress|done|short, assignee) + lines (item, from_location, to_location (lineside bin), qty_required, qty_picked, lot/serial, short_reason). Release creates transfer entries on **confirm**; a short pick needs acknowledgement by supervisor (creates purchase/transfer suggestion). Strict backflush mode: component drawn only from the recipe's pull location; otherwise flagged.

## 3. Kanban
`erp_kanban` (org, item, site, location, bin, qty_per_card, replenish_mode buy|make|transfer, supplier/source location, lead_days, active, last_signal_at, cards_in_loop, state full|empty|ordered|in_transit)
- Scanning a card (QR/URL, no login via signed token F08-style) marks empty and **immediately creates** a draft PO line/work order/transfer (setting: auto-confirm or buyer review).
- Throttle: ignore repeat scans within N minutes; one open signal per card.
- Loop sizing helper: cards = ceil(demand_per_day × (lead_days + safety_days) / qty_per_card).

## 4. Reorder policies
`erp_reorder_policy` (item, site, mode manual|min_max|fixed_qty|demand_based, min, max, fixed_qty, safety_days, review_period, order_multiple, supplier_id)
- Daily job computes suggestions into requisitions (F22) as drafts with reason text ("on hand 40 < min 100; demand 12/day; lead 5 days").
- Demand-based uses trailing demand average × (lead + safety) with outlier trimming.

## 5. Rules
- V1 one policy per (item, site); kanban and policy on the same item/site warns of double replenishment.
- V2 suggestions never auto-confirm orders above value threshold.
- V3 pick list quantities capped by available (non-reserved) stock.
- V4 all moves via posting engine.

## 6. Tests
Short-pick flow; kanban throttle; policy math cases; double-replenishment warning.
