# F11 — Parties: customers, suppliers, contacts, addresses

Key: `erp.master.parties` · P1 · Depends on: F01, F45 (tax)
Provenance: first-principles; Carbon docs (behaviour: suppliers with status Active/Inactive/Pending/Rejected, supplier parts with MOQ and price per supplier currency; customers with tax-exempt flag and types). India-specific design is ours.

## 1. Purpose and 5 whys
Who we trade with, on what terms, taxed how. Why one party table? A company can be both customer and supplier; GST/TDS and ledger control accounts hang on the party, not role. Why approval for new suppliers? Fake vendors are the classic fraud. Why validate GSTIN? Wrong GSTIN = lost ITC and notices.

## 2. Model
- `erp_party` (org, code, legal_name, trade_name, kinds `customer|supplier|both|group_company|transporter|other`, pan, gstin_primary, tax_regime registered|composition|unregistered|sez|overseas, msme_udyam, msme_class, currency, payment_terms_id, credit_limit_paise, credit_days, price_list_id, customer_type_id, supplier_status `pending|active|inactive|rejected`, tds_section_default, tds_lower_cert_id, tcs_applicable, tax_exempt bool, group_company_id (for F50), status, risk_tier, notes)
- `erp_party_gstin` (party_id, gstin, state_code, legal_name_from_gstn, status_from_gstn, last_verified_at)
- `erp_party_address` (party_id, kind bill|ship|work|registered, lines, city, state_code, pin, country, gstin_id, geo, default flags)
- `erp_party_contact` (party_id, name, role, phone, email, whatsapp opt-in, is_primary) — personal data class
- `erp_party_bank` (party_id, account_name, account_no_enc, ifsc, bank, verified_at, change_requires_approval) — encrypted at rest
- `erp_supplier_item` (supplier_id, item_id, supplier_part_no, moq, order_multiple, lead_days, price_breaks jsonb [{from_qty, price_paise}], currency, valid_from/to, preferred)
- `erp_customer_item` (customer_id, item_id, customer_part_no, drawing_rev, price override link)
- `erp_party_document` via F06 links (MSME cert, agreement, NDA, 197 certificate).

## 3. Rules
- V1 GSTIN format + checksum; state code must equal first two digits; PAN embedded in GSTIN must equal party PAN. P2: live verify via GSP and store status (cancelled/suspended → warn, block on e-invoice).
- V2 new supplier starts `pending`; activating needs approval (F04) and, by rule, PAN + bank + cancelled-cheque file. Rejected suppliers stay for audit, can't be selected.
- V3 changing a bank account re-enters `pending` verification and notifies finance (penny-drop optional P2); first payment to a new bank needs second approver.
- V4 duplicate detection on PAN, GSTIN, normalized name, bank account; merge tool keeps ledger integrity (F10-style aliasing).
- V5 credit control: order confirmation checks `credit_limit − exposure` (open AR + open orders not yet invoiced + cheques in hand); override needs approval.
- V6 tax_exempt (SEZ with LUT, deemed export) needs certificate on file and expiry.
- V7 MSME suppliers: payment due ≤45 days from acceptance (MSMED Act §15) → bill due-date logic and interest-exposure report (F44); flagged on supplier.
- V8 address state drives place of supply (F45).
- V9 right-to-erasure: contacts erased/tombstoned on request; ledger keeps party id and legal name.

## 4. Formulae
F1 exposure = open receivables + confirmed-not-invoiced + post-dated receipts held. F2 MSME overdue interest = 3× RBI bank rate, compounded monthly on amount past statutory due date (report only).

## 5. Actions
`party.create/update/merge`, `party.verify-gstin`, `party.activate(supplier)`, `party.bank.change`, `party.statement(date range)`, `party.import`.

## 6. UI
Party page: Overview, Addresses/GSTINs, Contacts, Terms & credit, Items (supplier/customer parts), Orders & invoices, Ledger, Documents. Quick-create from any document with GSTIN lookup that auto-fills legal name, address and state — one field entry.

## 7. Tests
GSTIN checksum vectors; duplicate detection; bank-change gate; credit block/override; MSME due-date calc; erasure keeps ledger.
