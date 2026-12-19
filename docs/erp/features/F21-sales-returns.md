# F21 — Sales returns, credit notes and warranty returns

Key: `erp.sales.returns` · P2 · Depends on: F17, F20, F43, F44, F36, F37
Provenance: first-principles; GST (Section 34 credit note, time limit 30 Nov following FY or annual return date, whichever earlier); Carbon docs (behaviour: return types return-to-stock / for-service / for-warranty, restock fee, disposition per line, credit memo and replacement order; status derived from lines).

## 1. Purpose and 5 whys
Take goods back and settle money cleanly. Why dispositions? Returned goods may be good stock, rework or scrap — each posts differently. Why a time-limit guard? Credit notes after the statutory date lose GST adjustment. Why link to NCR? Repeat returns reveal quality causes.

## 2. Model
- `erp_return_auth` (org, number, customer_id, source_so_id, source_invoice_id, reason_id, type return_stock|service|warranty|replacement_only, status requested|authorised|received|dispositioned|credited|closed|rejected, restock_fee_bp, requested_by, authorised_by, pickup_required, notes)
- `erp_return_line` (auth_id, invoice_line_id, item_id, qty, lot/serial, reason, disposition pending|restock|rework|scrap|return_to_vendor|use_as_is, inspection_id, credit_amount, replacement_so_line_id)
- Receipt posts through `erp_dispatch` kind `return_in` or `erp_receipt` kind `sales_return` (same posting engine).
- Credit note is an F43 document linked via `erp_return_auth.credit_note_id`.

## 3. Rules
- V1 return qty ≤ invoiced qty − already returned; serials must belong to the invoice.
- V2 received goods go to the **inspection/quarantine** location; disposition moves them: restock (quality pass) → stock at original cost layer value (not selling price); rework → WO (F31) type rework; scrap → F27 scrap with cost-of-quality account (F46); RTV where supplier at fault.
- V3 credit note value = invoice line price − restock fee, with tax at original rates; blocked after statutory date unless approver override (taxable adjustment flagged).
- V4 warranty returns check installed-base warranty (F53); out-of-warranty converts to paid repair estimate.
- V5 replacement order created as sales order at zero/priced value linked to the auth.
- V6 customer balance only reduced when credit note **posts**; auth alone moves nothing.
- V7 e-invoice IRN credit note required where original was e-invoiced (F45).
- V8 opens NCR automatically if reason category = quality (setting), carrying lot and customer.

## 4. UI
Return queue board by status; scan-to-receive; disposition screen with photo capture; "Issue credit note" button prefilled.

## 5. Tests
Over-return blocked; restock at cost; statutory-date guard; serial ownership; credit only on posting; NCR auto-open.
