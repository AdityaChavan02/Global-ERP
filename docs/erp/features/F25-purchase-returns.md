# F25 — Supplier returns, debit notes and replacements

Key: `erp.purchase.returns` · P2 · Depends on: F23, F24, F43, F44, F37
Provenance: first-principles; GST Section 34 (debit note by supplier / credit note by recipient mechanics); Carbon docs (behaviour: return authorisation, shipment, debit memo, replacement PO).

## 1. Purpose and 5 whys
Send bad goods back and recover money or replacement. Why an authorisation first? Suppliers refuse unannounced returns. Why track to financial closure? A return without a debit note leaves the supplier's account wrong and the ITC claimed.

## 2. Model
- `erp_supplier_return` (org, number, supplier_id, source_po_id, source_receipt_id, source_bill_id, reason_id, status requested|authorised|shipped|acknowledged|debited|replaced|closed, supplier_rma_no, resolution credit|replace|repair, debit_note_id, replacement_po_id, ncr_id)
- `erp_supplier_return_line` (return_id, receipt_line_id, item_id, qty, lot/serial, from_location, unit_cost, reason_detail)
- Goods leave through dispatch kind `return_to_supplier` (F20 engine; challan + e-way when applicable).

## 3. Rules
- V1 qty ≤ received − already returned; lot-level.
- V2 stock leaves at **original cost layer** value (not current price); Cr Stock, Dr GR/IR if not yet billed, else Dr Supplier (AP) via debit note.
- V3 debit note carries original tax rates; GST adjusted in the same month filing (F45 tracks ITC reversal automatically).
- V4 replacement creates PO draft zero-priced or at original price per resolution; links to return.
- V5 supplier scorecard inputs (reject rate, on-time, returns) derived from these records and F36/F37 (no separate score table; computed view).
- V6 return linked to NCR when quality reason; closing NCR requires disposition consistent with return.

## 4. Tests
Over-return blocked; cost-layer valuation; ITC reversal on debit note; replacement link; scorecard figures reproducible from raw rows.
