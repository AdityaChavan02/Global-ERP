# F20 — Dispatch (shipments), delivery challans and e-way bill

Key: `erp.sales.dispatch` · P1 · Depends on: F17, F26, F28, F45, F43
Provenance: first-principles; GST rules (Rule 55 delivery challan; Rule 138 e-way bill); Carbon docs (behaviour: shipment Draft → Pending → Posted → Voided; posting relieves stock and advances source; does not invoice; serial/lot picked per line).

## 1. Purpose and 5 whys
Hand goods over legally and traceably. Why separate from invoice? Goods leave before/after billing; GST requires a document in transit. Why lot/serial at dispatch? Recalls and warranty trace here. Why e-way inside the flow? Transporter cannot move >₹50,000 goods without it; manual re-entry is the top source of errors.

## 2. Model
- `erp_dispatch` (org, number (gapless series), kind sales|branch_transfer|job_work_out|return_to_supplier|sample|free_supply, source_type/id, party_id, ship_to, site_id, transport_mode, transporter_id, vehicle_no, lr_no, lr_date, distance_km, packages, gross_weight, status draft|picked|packed|posted|voided, posted_at, eway_bill_no, eway_valid_until, eway_status, challan_only bool, pod_file_id, delivered_at, received_by)
- `erp_dispatch_line` (dispatch_id, source_line_id, item_id, qty, uom, lot_id, serial_ids[], from_location_id, package_no, price_snapshot (for tax value), hsn)
- `erp_package` (dispatch_id, no, type, gross/net weight, dims, barcode).

## 3. State machine
`draft → picked → packed → posted → (voided)`; `posted` triggers stock ledger issue, source qty_shipped, COGS posting (F46), e-way bill generation job; `voided` reverses everything with linked reversing entries and cancels e-way within 24 h window.

## 4. Rules
- V1 can ship only available stock (not quarantined, not reserved for others unless override); lot/serial required for tracked items; FEFO/FIFO suggestion by item policy; shelf-life minimum (customer-specific days left).
- V2 over-shipment limited to configured tolerance % of order qty; under-shipment leaves line open.
- V3 e-way bill needed when consignment value > ₹50,000 (config threshold, state variations table) and goods not exempt; data from dispatch + invoice/challan; Part-B updates (vehicle change) action; auto-extension reminders; failure → dispatch stays posted but flagged "e-way pending" with retry.
- V4 for non-sale movements (job work, branch transfer, samples) a **delivery challan** prints with GST-required content; value taken from cost or declared.
- V5 transporter master with GSTIN/transporter ID; vehicle number format check.
- V6 voiding after invoice posted requires credit note path (F21), not plain void.
- V7 dispatch posting runs guard rules (F19) and period check; backdating limited by setting.
- V8 serial numbers shipped create **installed-base records** (F53) with warranty dates.
- V9 POD: delivery confirmation via link/photo (F08) sets delivered_at and starts payment-due counters when terms are "from delivery".

## 5. Actions
`dispatch.create(from SO)`, `dispatch.pick`, `dispatch.pack`, `dispatch.post`, `dispatch.void`, `eway.generate/extend/update-vehicle/cancel`, `dispatch.print-challan`, `dispatch.upload-pod`.

## 6. UI
Warehouse "to ship" board by promised date; pick screen on phone (scan location→item→lot, tick, done); pack step prints labels; one **Post & generate** button; e-way status chip with retry.

## 7. Tests
Tolerance; lot/FEFO; e-way threshold by state; void after invoice blocked; serial → installed base; idempotent posting; e-way failure retry.
