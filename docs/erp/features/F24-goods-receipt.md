# F24 — Goods receipt (GRN) and put-away

Key: `erp.purchase.receipt` · P1 · Depends on: F23, F26, F28, F36, F42
Provenance: first-principles (three-way match basis); Carbon docs (behaviour: receipt Draft → Pending → Posted → Voided; debit inventory, credit goods-received-not-invoiced accrual; inspection lots hold stock in quarantine; put-away transfer).

## 1. Purpose and 5 whys
Record what physically arrived, accept only what's good, and make it findable. Why accrue on receipt? Stock exists and liability exists before the bill arrives. Why quarantine first? Rejected goods mixed into stock is the costliest silent error. Why put-away as a step? Goods in the dock are not available stock.

## 2. Model
- `erp_receipt` (org, number, supplier_id, site_id, source_po_ids[], supplier_dc_no, supplier_dc_date, supplier_invoice_no, vehicle_no, received_by, received_at, status draft|pending_inspection|posted|voided, gate_entry_id, notes)
- `erp_receipt_line` (receipt_id, po_line_id, item_id, qty_received, qty_accepted, qty_rejected, uom, lot_no, mfg_date, expiry_date, serial_nos[], supplier_lot, location_id (dock/quarantine), inspection_id, unit_cost_snapshot, landed_cost_alloc, cert_file_ids)
- `erp_gate_entry` (security log: vehicle, party, time in/out, weight in/out, doc refs).
- `erp_putaway_task` (receipt_line_id, from, to_suggested, to_actual, qty, status, done_by).

## 3. Rules
- V1 receipt links to PO line(s); unmatched (no PO) receipt allowed only with permission (flagged "unordered").
- V2 tolerance on PO line; excess beyond tolerance blocked or sent to approval.
- V3 posting writes stock-ledger **receipt** entries (to quarantine if item needs inspection, else to default location); journal: Dr Stock (or WIP for outside processing, expense-on-receipt for non-stock), Cr GR/IR at PO price × received (F42/F46); price variance recognised at bill.
- V4 inspection-required items (F36 plan assigned to receipt) open a lot per line; stock held until disposition; reject moves to rejected location, optionally opens NCR (F37) and a debit/RTV path (F25).
- V5 lot/serial/expiry mandatory per item tracking; supplier lot preserved; expiry < configured minimum remaining life → warning/block.
- V6 supplier test certificates attached per lot (F06) and shown on traceability (F28).
- V7 voiding a posted receipt allowed only if stock still exists untouched at the receipt location and no bill matched; otherwise supplier return (F25).
- V8 landed-cost: freight/duty bills can be allocated onto receipt lines by value/weight/qty after the fact (adjustment journal, F46).
- V9 gate-entry weights vs delivered qty tolerance warning for bulk materials.
- F1 grn_value = accepted_qty × PO unit price (base currency at receipt fx).

## 4. UI
Scan-friendly receive screen: scan/choose PO → grid of expected lines → enter qty/lot/expiry → photo of packing slip → post. Dock board "Awaiting put-away" with suggested bins; mobile-first.

## 5. Tests
Inspection hold; accept/reject partial split; GR/IR amounts; void rules; landed cost allocation sums to total; expiry policy.
