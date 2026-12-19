# F22 — Purchase requisitions and RFQ / supplier quotes

Key: `erp.purchase.rfq` · P1 requisition, P2 RFQ · Depends on: F10, F11, F30, F04, F08
Provenance: first-principles; Carbon docs (behaviour: RFQ with one supplier quote per supplier, price breaks, base-currency columns from exchange rate, supplier link portal, convert to PO updating supplier-part prices).

## 1. Purpose and 5 whys
Decide what to buy, from whom, at what price, with a paper trail. Why a requisition? Requesters ≠ buyers; need approval and consolidation. Why RFQ? Price discovery and audit defence (three quotes). Why compare by landed cost? Cheapest ex-works is often dearest delivered.

## 2. Model
- `erp_requisition` (org, number, site_id, requested_by, needed_by, source manual|mrp|reorder|work_order|maintenance, status draft|submitted|approved|rejected|converted|cancelled, cost_centre dim, justification)
- `erp_requisition_line` (req_id, item_id, description, qty, uom, needed_by, suggested_supplier_id, est_price, source_ref, converted_po_line_id)
- `erp_rfq` (org, number, site_id, issued_by, issue_date, response_due, status draft|sent|collecting|evaluated|awarded|cancelled, terms)
- `erp_rfq_line` (rfq_id, item_id, description, qty_options[], uom, required_date, spec_files)
- `erp_rfq_supplier` (rfq_id, supplier_id, link_id (F08), sent_at, viewed_at, status invited|responded|declined|no_response)
- `erp_supplier_quote` (rfq_id, supplier_id, currency, fx_rate, valid_until, payment_terms, incoterm, freight_paise, status received|accepted|rejected, notes) + `erp_supplier_quote_line` (quote_id, rfq_line_id, price_breaks jsonb, lead_days, moq, alt_offer_text, base_amount derived)

## 3. Rules
- V1 requisitions from MRP (F30) arrive as drafts grouped by suggested supplier; approval per F04 by value/cost centre.
- V2 approved requisitions convert to PO(s) grouped by supplier; one requisition line can split across suppliers.
- V3 RFQ to ≥ configured minimum suppliers for value above threshold (policy); exceptions need reason.
- V4 supplier response via link creates/updates supplier_quote; buyer can enter on behalf (source recorded).
- V5 **comparison** = landed cost: price + freight + duties/taxes non-recoverable + inspection/rejection allowance + payment-term financing cost (days × rate); recoverable GST excluded. Shows best by line and best basket.
- V6 award splits by line; awarding creates PO drafts with price breaks; rejects send polite decline.
- V7 awarding updates supplier-item price breaks and validity (F11) (optional toggle).
- V8 expired quotes can't be awarded.
- F1 landed_unit_cost = (price × qty + freight_alloc + non_recoverable_tax + duty) / qty × (1 + rejection_allowance_bp/10000) + financing_cost, financing = amount × annual_rate × (credit_days/365).

## 4. UI
Requisition: simple cart from reorder list. RFQ: side-by-side comparison matrix (suppliers across, lines down) with highlight cheapest/fastest, "award" check per cell.

## 5. Tests
Landed-cost golden cases; threshold policy; award updates prices; split award; expiry block.
