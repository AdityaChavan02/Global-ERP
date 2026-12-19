# F42 — Chart of accounts, journals and the posting engine

Key: `erp.finance.core` · P1 · Depends on: F01–F03, F07
Provenance: first-principles (double entry; Companies Act Schedule III presentation; Ind AS/AS); Carbon docs (behaviour: every posting is a balanced journal with source type; journals Draft/Provisional/Posted/Reversed; reversal creates mirror entry; company-level default accounts; cutover date; closed periods blocked by a database trigger).

## 1. Purpose and 5 whys
One place decides debits and credits and guarantees balance. Why default-accounts + posting profiles instead of code? Customers' charts differ; code must not. Why reverse, never edit? Audit and law. Why a cutover? Customers start mid-year with opening balances; before it we keep non-counting provisional journals for rehearsal.

## 2. Model
- `erp_account` (org, legal_entity_id, code, name, class asset|liability|equity|income|expense, group_id/parent, is_group, normal_side dr|cr, statement bs|pl, schedule_iii_line, tax_flags, control_for ar|ap|stock|null, bank_account bool, currency, allow_manual_posting, active, tally_ledger_ref)
- `erp_journal` (org, legal_entity_id, number (series), date, posting_date, period_id, status draft|provisional|posted|reversed|before_cutover, source_type, source_id, source_version, reverses_id, narrative, currency, fx_rate, total_dr, total_cr, posted_by, posted_at, batch_key unique)
- `erp_journal_line` (journal_id, line_no, account_id, dr_paise, cr_paise, party_id null, doc_ref, dims dim1..dim6, tax_code_id, quantity, narrative, cost_centre)
- `erp_posting_profile` (org, kind (e.g. purchase_receipt, sales_invoice), conditions jsonb (item class, party group, site), lines jsonb [{role, account_role, side, expr}]) and `erp_default_account` (org, legal_entity, role → account_id): roles include inventory_raw, inventory_fg, wip, cogs, ar, ap, sales, shipping_revenue, grir, tax_output_cgst/sgst/igst/cess, tax_input_*, rcm_*, tds_payable, tcs_payable, scrap_cost_of_quality, inventory_adjustment, variance_purchase_price, variance_wip, rounding, fx_gain_loss, bank_charges, advance_to_supplier, advance_from_customer.
- `erp_period` (org, legal_entity_id, fy, month, start, end, status open|locked|closed, locked_by/at, closed_by/at, snapshot jsonb).
- `erp_cutover` (legal_entity_id, date, opening_journal_id, set_by, at).

## 3. Posting engine contract
`post(document_type, document_id, version, postingDate, actor)`:
1. Idempotency check on `(source_type, source_id, source_version)` → return existing journal if present.
2. Period check (open for operational, locked allows adjustment journals only) — service **and** DB trigger on `erp_journal`/`erp_journal_line`.
3. Build lines from profile + document data; round per rules; add round-off line; must balance exactly.
4. Allocate journal number (gapless series for statutory ones).
5. Insert journal + lines + stock ledger rows + tax ledger rows + sub-ledger rows (AR/AP open items) **in one transaction** with outbox events.
6. Update derived statuses and caches.
Reversal: `reverse(journal_id, date, reason)` writes mirror lines (dims copied), marks original `reversed`; constraints: date ≥ original posting date, not in closed period.
Corrections of a posted invoice line's account: a transfer journal on the original posting date (period must be open) — no void needed.

## 4. Rules
- V1 journal balanced to the paisa; line sides exclusive (a line is dr or cr).
- V2 system accounts (control, tax, grir) not allowed for manual journals except by `full` finance role with reason.
- V3 control accounts (AR/AP/stock) only moved by sub-ledger documents; manual postings blocked (keeps sub-ledgers tied).
- V4 provisional journals before cutover don't count; setting cutover creates an opening-balance journal and marks earlier provisional as `before_cutover` (immutable).
- V5 manual journals: draft → approval (F04) → post; copy/reverse helpers; recurring journals (templates + schedule); import CSV.
- V6 dimensions required per account rules (F03).
- V7 multi-entity: journals belong to one legal entity; inter-entity lines use due-to/due-from (F50).
- V8 no deletion of posted journals; drafts deletable.
- F1 trial balance zero check; F2 sub-ledger = control account (AR, AP, stock, fixed assets) tie-out reports nightly.

## 5. India defaults
Seeded chart aligned to Schedule III headings and Tally's default groups so export/import to Tally (F51) maps cleanly; GST ledgers (Input/Output CGST/SGST/IGST/Cess, RCM, ITC reversal, TDS payable by section, TCS), Round-off, Professional-tax etc. Financial year 1 April.

## 6. UI
Chart tree with balances; journal entry grid (keyboard-first, Tally-like voucher entry as an option for accountants, with F-key shortcuts); journal list with status chips; "Why this entry" link from any journal to source document and the profile row that produced each line.

## 7. Tests
Balance invariant fuzz (random documents → always balanced); idempotent post; period trigger blocks direct SQL insert; reversal mirrors dims; tie-outs.
