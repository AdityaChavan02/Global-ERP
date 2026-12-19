# F45 — India tax engine: GST, e-invoice, e-way bill, TDS/TCS, returns support

Key: `erp.finance.tax_in` · P1 core, P2 returns reconciliation · Depends on: F10, F11, F42, F43, F44
Provenance: statute and published government specs only — CGST/IGST Acts and Rules, GSTN e-invoice schema (published JSON schema), NIC e-way bill API docs, Income-tax Act sections 194x/206C and TRACES forms. **Not derived from Carbon** (its tax model is US-style components; we use the behavioural idea of effective-dated components, recoverable share and a tax ledger). Statutory rates and thresholds are **data, not code** (effective-dated tables), reviewed by a CA before release (compliance register).

## 1. Purpose and 5 whys
Make every invoice, bill and payment tax-correct without the user knowing the rules. Why data-driven? Rates, thresholds and sections change by notification. Why a tax ledger? Returns (GSTR-1/3B/9, 26Q/27EQ) are reports on it; the ledger must equal the books.

## 2. Model
- `erp_tax_rate` (head cgst|sgst|ugst|igst|cess|tcs|tds, code, rate_bp, effective_from/to, section/hsn range, notification_ref)
- `erp_hsn` (code, description, default_rate_set, uqc unit, kind goods|service, active) with historic rate rows.
- `erp_tax_code` (org, name, calc normal|reverse_charge|exempt|nil|non_gst, components [{head, rate_ref}], itc_recoverable_pct, itc_block_reason (Sec 17(5)), taxes_freight bool, invoice_message) — **effective-dated components**; a component used by posted tax is immutable (expire + add).
- `erp_tax_ledger` (append-only) (org, entity, period, doc_type/id, line_id, party_id, gstin, pos_state, head, rate_bp, taxable_value, tax_amount, direction output|input, itc_eligible_amount, itc_reversal, rcm bool, return_period, gstr1_table, gstr3b_cell, status)
- `erp_tds_section` (section 194C/194J/194Q/194H/194I/194A/195…, rate_bp, threshold_single, threshold_annual, effective dates, applies_to nature)
- `erp_tds_deduction` (party_id, section, bill/payment ref, base_amount, rate_bp, amount, certificate (lower deduction) ref, deducted_on, deposit_challan_id, quarter, status)
- `erp_tds_challan` (BSR code, serial, date, amount, interest, penalty) and `erp_tcs_collection` similar.
- `erp_einvoice` (doc ref, irn, ack_no, ack_date, signed_qr, status generated|cancelled|failed, payload hash, response jsonb, retries) / `erp_eway_bill` (doc ref, ewb_no, valid_from/to, vehicle history, status).
- `erp_gstr2b_line` (imported inward supplies from GSTN JSON/Excel with match state against bills).

## 3. Core logic
- **Place of supply** (goods: where movement ends/delivery state; services: general rule = recipient location, with exceptions table): outputs `intra | inter | export | sez | outside` → heads (CGST+SGST/UTGST | IGST | zero-rated with/without LUT).
- **Rate resolution**: line override → item GST rate set by HSN (effective on supply date) → document default; **composite/mixed supply** flags; cess where applicable; exemption/nil/non-GST flagged for return tables.
- **Line tax then sum** (per-line rounding to paise), invoice total rounded to rupee with round-off line.
- **ITC**: eligibility by tax code and Sec 17(5) blocked list (motor vehicles, food, etc. configurable data); reversal rules: Rule 42/43 proportionate for exempt supplies, 180-day non-payment reversal (Rule 37) with re-claim, credit-note-driven reversals; ITC ledger by head with utilisation order (IGST→CGST→SGST sequence per law) in a **simulation** view for GSTR-3B (user files on portal; we do not file in P1/P2).
- **RCM** self-invoice and payment voucher; liability shows in 3B table 3.1(d); ITC claim next.
- **Advances**: tax on advance receipts (as per law currently for services/goods per notifications — configurable flag), adjusted against final invoice.
- **E-invoice**: threshold by aggregate turnover (configurable data); generate JSON per published schema from invoice; call IRP through GSP adapter; store IRN/QR; print on PDF; cancel within 24 h; credit notes e-invoiced; 30-day reporting limit for large taxpayers warning; failure queue with retry/backoff; **payload and response stored verbatim** for audit.
- **E-way bill**: part of F20 using same adapter layer; threshold ₹50,000 (configurable, intrastate rules by state table), validity by distance, extension reminder.
- **TDS (payments to us and by us)**: section chosen by supplier nature/item/service category; rate = default, or PAN-missing 20%, or lower-deduction certificate; thresholds tracked per FY per party (single and aggregate); deduct at earlier of credit/payment per law; produce **26Q-ready** data (CSV for RPU) and challan tracking; certificate (Form 16A) generation data; 194Q (purchase of goods > ₹50 lakh) and 206C(1H) status data-driven by current law (flagged for CA review because these provisions change).
- **TCS** on sales (206C) similarly.
- **GSTR support (P2)**: GSTR-1 JSON export (B2B, B2CL, B2CS, CDNR, HSN summary, doc series); GSTR-2B reconciliation (import → match on GSTIN+invoice no+date+value tolerance → mismatches list, ITC-at-risk); 3B workings; 9/9C data pack. No automatic portal filing without a GSP and explicit approval.
- **Audit**: every tax computation stored with inputs (rate row id, POS decision) for explain.

## 4. Rules
- V1 GSTIN valid and state matches; missing GSTIN → B2C or block per policy.
- V2 an HSN without active rate → document cannot be confirmed.
- V3 tax code components overlapping in time with same head rejected.
- V4 rate/threshold tables edited only by role `tax_admin` with effective date and notification ref; changes versioned and audited; bulk update preview.
- V5 return period locks after filing marker (user marks "filed"): documents dated in that period get adjustments only via amendment/credit notes in current period.
- V6 e-invoice: invoice cannot be edited after IRN; cancel path only.
- V7 failure of IRP/EWB does not corrupt books: document posted, status `pending_irp`, dashboard widget.
- V8 sandbox/production mode per org; credentials in secret store; per-org GSP selection.

## 5. UI
Setup wizard: legal entity → GSTIN(s) → turnover bracket → e-invoice/e-way toggles → TDS registration; tax code and rate tables hidden for normal users. Tax dashboard: "ready to file" checklist (unmatched ITC, missing HSN, pending IRN, TDS due dates, challans due). Every invoice shows computed tax with the "why" breakdown.

## 6. Tests
Golden GST scenarios (intra/inter/export/SEZ/RCM/composite/nil/cess/ITC block/credit notes); schema validation of e-invoice JSON against published schema; TDS threshold crossing mid-year with catch-up; rate change on supply date boundary; 2B match tolerances; 180-day reversal timing.

## 7. Compliance guard
Release gate: a chartered accountant signs the rule tables before each financial-year change; unit tests are data-driven from a CA-approved scenario sheet.
