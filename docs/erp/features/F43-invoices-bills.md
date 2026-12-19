# F43 — Sales invoices and purchase bills

Key: `erp.finance.invoices` · P1 · Depends on: F17, F20, F23, F24, F42, F45
Provenance: first-principles; GST Section 31 & Rule 46 (tax invoice contents), Rule 36 (ITC documents), Section 34 (notes); Carbon docs (behaviour: sales invoice from order or shipment, purchase bill from PO reconciling on PO line; statuses Draft/Pending/Submitted(Open)/Partially Paid/Paid/Voided/Credit-note-issued/Overdue where paid/overdue are derived; invoice settlement as separate rows; shipping revenue separate from sales; G/L account lines on bills).

## 1. Purpose and 5 whys
Bill correctly, legally, once; record what we owe with matching controls. Why derived paid status? Settlements are separate documents; the invoice can't be trusted to say. Why three-way match? Pay only for what we ordered and received.

## 2. Sales invoice
- `erp_sales_invoice` (org, legal_entity_id, number (gapless), date, due_date, customer_id, bill_to, ship_to, place_of_supply, supply_type b2b|b2c|export|sez|deemed|nil, reverse_charge, currency, fx_rate, payment_terms, source_so_ids, dispatch_ids, status draft|pending|posted|voided, derived: paid_amount, balance, pay_status (derived view), irn, ack_no, ack_date, qr, eway_ref, tcs, tds_expected, totals, round_off, notes, narration)
- `erp_sales_invoice_line` (invoice_id, line_no, kind item|service|freight|advance_adjust|comment|asset|rental, item_id, description, hsn_sac, qty, uom, rate, discount_bp, taxable_value, tax_lines jsonb [{head, rate_bp, amount}], account_id override, so_line_id, dispatch_line_id, project/dims)
Modes: invoice-on-dispatch (default), advance/proforma, invoice-on-order, milestone (F52), recurring (F54), and **bill what shipped** from posted dispatch.
Posting: Dr AR (net), Cr Sales/service revenue (per line account or profile), Cr Output tax heads, Cr Shipping revenue (freight), Dr/Cr TCS, round-off; COGS posts from dispatch (F46), not here, unless direct stock invoice (then both).
Rules: V1 e-invoice (F45) required for turnover over threshold → IRN generated at post; posting blocked if IRN fails unless "post and retry" allowed; V2 sequence gapless; V3 date cannot be earlier than last invoice date in series (setting) nor in closed period; V4 invoice date vs dispatch date warning; V5 cancel within 24 h allowed with IRN cancel; after that credit note path; V6 line discount applies to qty×price only; V7 customer GSTIN state vs place of supply decides IGST vs CGST+SGST; V8 advance receipts adjusted line.

## 3. Purchase bill
- `erp_purchase_bill` (org, legal_entity_id, number (internal), supplier_id, supplier_invoice_no, supplier_invoice_date, received_date, posting_date, due_date, currency, fx_rate, place_of_supply, rcm bool, itc_eligibility (full|partial|ineligible|reverse), status draft|matching|posted|voided|on_hold, derived paid/balance, tds fields, tcs, totals, round_off, gstr2b_match_status)
- `erp_purchase_bill_line` (bill_id, line_no, kind item|service|gl_account|asset|lease|freight|comment, item_id, description, hsn_sac, qty, rate, discount, taxable_value, tax_lines, po_line_id, receipt_line_ids[], account_id, project/dims, itc_flag)
Match: **three-way** on PO line (price/qty tolerances) with receipt quantity; mismatches route to approval or hold; price variance goes to purchase-price-variance account; clears GR/IR for stock lines; non-stock lines expense directly; recoverable tax to Input heads (eligible ITC) and non-recoverable added to cost.
Rules: V9 duplicate bill check (supplier+invoice no+date+amount); V10 supplier invoice number format sanity; V11 posting date vs invoice date (period effect) with explicit field; V12 "Change posting date" posts transfer journals; V13 RCM bills generate self-invoice/payment-voucher output & input entries; V14 MSME due date computed (F11); V15 TDS deducted at **bill posting** or payment per section (F45) creating TDS payable; V16 ITC check against GSTR-2B (P2) before claiming.

## 4. Derived status
paid_amount = Σ posted settlements (F44) on the invoice; balance = total − paid − credit notes; status: Open/PartiallyPaid/Paid/Overdue(due_date<today and balance>0)/Voided/CreditNoteIssued.

## 5. Actions
`invoice.create(from SO/dispatch)`, `.post`, `.void/cancel`, `.send`, `.credit-note`, `bill.capture` (OCR P2), `bill.match`, `bill.post`, `bill.hold`, `bill.change-posting-date`, `bill.change-gl-account(line)`.

## 6. UI
Invoice: single-screen with "ready to post" checklist (GSTIN ok, HSN ok, IRN available, period open); one Post button; Tally-style keyboard mode. Bill: drag in a PDF → system pre-fills (P2); match panel showing PO/receipt side by side with variance colours.

## 7. Tests
Gapless numbering under concurrency; GST split correctness (intra/inter); three-way tolerance; duplicate bill; IRN failure behaviour; status derivation; posting date transfer journals.
