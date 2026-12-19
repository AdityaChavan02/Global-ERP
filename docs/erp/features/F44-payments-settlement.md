# F44 — Payments, receipts, credit/debit notes and settlement

Key: `erp.finance.payments` · P1 · Depends on: F43, F42, F49, F45
Provenance: first-principles; Carbon docs (behaviour: payment as cash document vs memo as non-cash adjustment, both settling open items through one "settlement" primitive; staged while draft and live on post; overpayment becomes on-account credit; zero-cash credit application; discount and write-off per application; realised FX per application; customer deposits to a prepayment account; status Draft/Posted/Voided).

## 1. Purpose and 5 whys
Match money to invoices precisely. Why one settlement primitive? Cash, credit notes and advances all do the same thing: reduce open items. Why per-application FX? Gains/losses arise per invoice, not per payment. Why staged while draft? A half-built payment must not alter balances.

## 2. Model
- `erp_payment` (org, legal_entity_id, number, kind receipt|disbursement, party_id (exactly one), bank_account_id, date, mode neft|rtgs|upi|cheque|cash|card|dd, instrument_no, instrument_date, currency, fx_rate, amount_paise (≥0), status draft|posted|voided, deposit_for (so_id/rental), reference, narration, tds_amount, tcs_amount, bank_charges, reconciled_at, batch_id)
- `erp_note` (credit/debit note: org, number (gapless), kind credit|debit, party_id, direction, original_invoice_id, reason_id, net_amount, tax_lines, gross, status draft|posted|voided, e-invoice fields, gstr_period)
- `erp_settlement` (org, source_payment_id | source_note_id, via_prior_payment_id null, target_invoice_id | target_bill_id | target_note_id, source_amount (source currency), applied_amount (base), discount_amount, writeoff_amount, tds_amount, fx_gain_loss, applied_date, status staged|live|voided)
- `erp_bank_account` (org, entity, account_id, bank, branch, ifsc, account_no_enc, type current|cc|od|savings, currency, signatories, limit)
- `erp_bank_statement_line` (bank_account_id, date, narration, ref, debit, credit, balance, matched_payment_id, match_state) — import/reconciliation.
- `erp_payment_batch` (bulk payment file generation, approval, bank format NEFT/RTGS CSV).

## 3. Rules
- V1 receipt ⇒ customer (or supplier refund); disbursement ⇒ supplier (or customer refund); exactly one party; party side must match invoice side.
- V2 an application cannot exceed invoice's open balance (cash + memos counted); overpayment cash stays as **on-account credit**; payment may be zero-cash (pure credit application).
- V3 application consuming more than cash draws on party's unapplied credit of same direction only.
- V4 posting: Dr/Cr bank vs control (AR/AP) per application; discount → discount account; write-off → write-off account (needs permission/limit); realised FX per application = carrying value released − principal relieved, rounding tolerance → rounding account.
- V5 TDS on supplier payments computed at payment (or bill) per F45; creates TDS payable journal and challan record; **customer-deducted TDS** (receipt shortfall) recorded as TDS receivable with certificate tracking (Form 16A).
- V6 customer deposit for a sales order posts to customer-advance account and appears for later adjustment; advance GST point-of-supply tracked (F45).
- V7 void creates reversing journal; settlements voided; invoices revert derived status; not allowed if bank-reconciled (needs unreconcile).
- V8 bank charges inline; cheque register (issued, presented, bounced, stale at 3 months); bounce reverses settlement and logs bounce charge.
- V9 payment batch: select due bills (MSME first by statutory due date) → maker/checker → generate bank file → mark sent; on statement import match by reference/amount.
- V10 approval limits by amount (F04); first-time bank account second approver.
- V11 same-day duplicate payment guard (supplier+amount).

## 4. Bank reconciliation
Import statement (CSV/MT940/bank-specific mapping) → auto-match by UTR/cheque no./amount+date → suggested matches for rest → create missing entries (charges, interest) → reconciled balance equals ledger ± reconciling items. Report: BRS statement.

## 5. UI
Receive payment: pick customer → open invoices list with auto-allocate (oldest first/ specific) → amounts editable → Post. Pay supplier similar with due-date ordering and MSME badge. Collections view (aging, promise-to-pay notes, reminder sends via F05).

## 6. Tests
Overpayment credit; zero-cash application; FX per application golden cases; TDS arithmetic; void reverts status; bounce; duplicate guard; statement matching accuracy on sample files.
