# F17 — Sales orders

Key: `erp.sales.order` · P1 · Depends on: F10, F11, F16, F18, F19, F26, F30, F04
Provenance: first-principles; Carbon docs (behaviour: ordered/shipped/invoiced quantities tracked independently per line; status derived; Draft / Needs Approval / To Ship and Invoice / To Ship / To Invoice / Completed / Closed / Cancelled; requested vs promised dates; delivery-date check at none/lead time/stock/capacity levels).

## 1. Purpose and 5 whys
The promise we must keep. Why three quantities per line? Ship ≠ invoice ≠ order (partial shipments, advance billing, returns). Why derived status? A manual status lies. Why promised date separate from requested? Customers ask for dates we can't meet; we must record both and show the gap.

## 2. Model
- `erp_sales_order` (org, number, customer_id, customer_po_no, customer_po_date, quote_id, site_id, bill_to, ship_to, place_of_supply_state, currency, fx_rate, payment_terms, incoterm, order_date, requested_date, promised_date, status, approval_state, owner, project_id null, dropship bool, notes, totals, tax_summary, credit_check_result jsonb, closed_at, close_reason)
- `erp_sales_order_line` (order_id, line_no, kind, item_id, description, qty_ordered, uom, qty_shipped, qty_invoiced, qty_returned, qty_cancelled, unit_price, discount_bp, tax_code_id, hsn, requested_date, promised_date, supply_method make_to_order|from_stock|buy_to_order, work_order_id, reservation state, config_resolution_id, price_trace, line_status, revision)
- `erp_so_schedule` (line_id, due_date, qty) — optional delivery schedule / blanket call-offs.
- Blanket order variant: `order_kind = blanket` with release schedules, validity, total commitment (P2).

## 3. State machine (header; derived from lines except draft/approval/cancel)
`draft → needs_approval → open`; open derives: `to_ship_and_invoice | to_ship | to_invoice | completed`; `closed` (manual, with reason: short-closed); `cancelled` (only if nothing shipped/invoiced and no dependent WO started).
Line status: open / shipped / invoiced / completed / cancelled / short_closed.

## 4. Rules
- V1 confirm requires: customer active, credit check pass or override (F11 V5), guard rules (F19), prices from F18 with trace, valid tax setup (F45), approval if rules fire.
- V2 qty_ordered can be amended after confirm only through **amendment** (version history, customer-visible diff), never below max(qty_shipped, qty_invoiced) (V2b); price amendments re-run tax.
- V3 shipped/invoiced/returned quantities are written only by posting engine from dispatch (F20), invoice (F43), return (F21).
- V4 `supply_method=make_to_order` creates a demand pegged to this line; `from_stock` reserves (soft) stock at site; `buy_to_order` creates a requisition proposal (F22). Reservation priority by promised date then order date.
- V5 line cancel/short-close needs reason; reduces demand and frees reservations, notifies planner.
- V6 **delivery feasibility** at confirm (config level per org): `none`; `lead_time` (today + item lead time); `stock` (available now/ATP incl. incoming POs by date); `capacity` (F32 finite-load check). Result stored; infeasible requested date → promised date auto-proposed, user must accept or override with reason.
- V7 order currency vs invoice currency same; fx for invoices uses invoice-date rate unless contract fixed.
- V8 closing with open quantity requires reason; remaining demand removed.
- V9 customer PO number unique per customer unless override (duplicate PO warning).
- F1 qty_to_ship = ordered − shipped − cancelled; qty_to_invoice = shipped − invoiced (or ordered − invoiced when advance-invoice mode).
- F2 order value pending = Σ qty_to_invoice × price (feeds credit exposure).

## 5. Actions
`so.create/confirm/amend/cancel/close`, `so.line.short-close`, `so.reserve`, `so.promise-date(propose)`, `so.create-dispatch`, `so.create-invoice(advance|on-ship)`, `so.to-work-orders`.

## 6. UI
Order page: header strip with status chips and a **timeline** (confirmed → in production → ready → shipped → invoiced → paid), lines with per-line progress bars, "Why late?" popover (pegging: which WO/PO is the bottleneck). List filters: Late, Needs approval, Ready to ship, Ready to invoice.

## 7. India
PO number mandatory for govt/PSU customers (flag), place of supply and GST computed live, TCS flag, export order: LUT/bond and shipping bill fields, advance payment link for GST on advances (F45).

## 8. Tests
Derived status matrix; amend floor; reservation priority; feasibility modes; short-close frees demand; duplicate PO warning.
