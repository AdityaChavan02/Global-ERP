# F54 — Service contracts and recurring billing

Key: `erp.extended.contracts` · P3 · Depends on: F43, F42, F45
Provenance: first-principles; Ind AS 115 (revenue recognition over time/point in time); Carbon docs (behaviour: contract lines with one-time and recurring charges, invoices drafted on schedule, monthly revenue recognised from deferred balance).

## 1. Purpose and 5 whys
Subscription-like income (AMC, support, rentals) billed and recognised on time. Why drafts not auto-post? Humans confirm before tax documents leave. Why deferred revenue? Cash and revenue timing differ.

## 2. Model
`erp_contract` (number, customer_id, start, end, auto_renew, renewal_notice_days, status draft|active|suspended|ended|cancelled, billing_day, payment_terms, price_escalation_bp/schedule) · `erp_contract_line` (kind one_time|recurring, item/service, qty, price, period monthly|quarterly|annual, in_advance bool, start/end, revenue_account, deferred_account) · `erp_contract_schedule` (line_id, due_date, amount, invoice_id, recognised_amount) · `erp_revenue_run` (period, status draft|posted, lines).

## 3. Rules
V1 daily job drafts invoices for schedule rows due (never posts); V2 posting an in-advance invoice credits deferred revenue; monthly revenue run moves to revenue by days elapsed; V3 early termination credits remaining deferred via credit note; V4 escalations applied on anniversaries; V5 renewal reminders; V6 GST on advances/point of supply per F45 rules; V7 run must be posted before close (F47 warning).

## 4. Tests
Proration; deferred release; renewal; credit on termination.
