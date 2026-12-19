# F23 — Purchase orders, outside processing and job work

Key: `erp.purchase.order` · P1 · Depends on: F10, F11, F22, F04, F45
Provenance: first-principles; GST job-work rules (Section 143: principal sends goods, ITC-04 return, 1 year inputs / 3 years capital goods); Carbon docs (behaviour: PO types purchase / return / outside processing, status computed from lines, three dates with locking, optional promised-date requirement, approval tiers).

## 1. Purpose and 5 whys
Commit spend with terms. Why computed status? Receipts and bills drive truth. Why job-work as a PO type? Indian plants outsource plating, heat-treat, machining daily; material leaves our books but not our ownership; GST needs tracking within 1/3 years.

## 2. Model
- `erp_purchase_order` (org, number, supplier_id, kind `standard|outside_processing|return|blanket`, site_id, deliver_to_site, currency, fx_rate, payment_terms, incoterm, order_date, requested_date, promised_date, status, approval_state, buyer, supplier_ref, total fields, tax_summary, place_of_supply, rcm bool, advance_terms jsonb, notes, closed_reason)
- `erp_po_line` (po_id, line_no, kind item|service|asset|expense|comment, item_id, description, qty_ordered, uom, qty_received, qty_billed, qty_returned, unit_price, discount_bp, tax_code_id, hsn, requested_date, promised_date, receipt_tolerance_bp, source_requisition_line, wo_operation_id (outside processing), project/dimensions, account_id (expense lines), status)
- `erp_job_work_challan` (org, direction out|in, po_id, supplier_id, challan_no, date, lines [{item, qty, value, lot}], expected_return_by, status open|partial|closed|lapsed) — **material sent and received back** ledger (`erp_jobwork_stock`).
- `erp_po_amendment` (po_id, version, diff jsonb, by, at, reason).

## 3. State machine
`draft → needs_approval → open`; open derives `to_receive | to_receive_and_bill | to_bill | completed`; `closed` / `short_closed`; `cancelled` if no receipt/bill. Re-approval if amendment raises value over tier or changes supplier/terms.

## 4. Rules
- V1 supplier active; item allowed for that supplier if "approved vendor list" policy on; blocked/rejected suppliers unselectable.
- V2 dates: requested (our need), promised (supplier commit), and per line; promised mandatory to finalise if org setting on; locking: after receipt starts, date edits are logged amendments.
- V3 over-receipt tolerance per line; under-receipt leaves open; closing short needs reason.
- V4 amendments versioned; supplier sees changes through link (F08) and acknowledges.
- V5 expense/asset lines require account/dimensions or asset class; GR/IR not used for non-stock lines (booked on bill).
- V6 **Outside processing**: PO line tied to a work-order operation (F31); issuing the **material out** posts a job-work dispatch (stock moves to supplier-held location, still ours, valued); receipt of processed item posts to WIP/finished with supplier's charge as operation cost; loss/scrap at supplier recorded with allowed tolerance; challan lapse alerts at 11 and 35 months (inputs) before limit.
- V7 tax: place of supply from supplier state vs site; RCM when unregistered supplier above exemption / specified services; TDS applicability set at bill (F45).
- V8 advance: advance payment request from PO (F44), later adjusted against bill.
- V9 duplicate warning on same supplier + same item + qty within 7 days.
- F1 PO value = Σ lines after discount + tax; open commitment = Σ qty_to_receive × price (feeds budget checks).

## 5. Actions
`po.create(from requisition/rfq/mrp)`, `po.submit/approve`, `po.send(email/link/whatsapp)`, `po.amend`, `po.receive` (→ F24), `po.close/short-close`, `po.cancel`, `jobwork.send-material`, `jobwork.receive-back`, `po.print`.

## 6. UI
PO page with progress per line (received/billed), supplier acknowledgement chip, job-work tab showing material-at-supplier balance and challan aging; buyer board "Overdue promised dates", "Awaiting approval", "Unacknowledged".

## 7. Tests
Derived status; tolerance; amendment re-approval; job-work balance equation (sent − received − accepted loss = at-supplier); lapse alerts; RCM flag logic.
