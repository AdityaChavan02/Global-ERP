# F49 — Multi-currency and foreign exchange

Key: `erp.finance.fx` · P2 · Depends on: F42, F43, F44
Provenance: first-principles; Ind AS 21 / AS 11 (transactions at spot rate, monetary items revalued at closing rate), RBI FEMA norms for export realisation tracking; Carbon docs (behaviour: document currency + base currency columns derived from exchange rate; realised FX per application).

## 1. Purpose and 5 whys
Trade in USD/EUR and keep rupee books right. Why store both amounts? Settlement and revaluation need the original. Why period-end revaluation? Open foreign balances change rupee value.

## 2. Model
- `erp_currency` (code, name, decimals, symbol), `erp_fx_rate` (org, from, to, date, rate decimal(18,8), kind spot|buying|selling|rbi_reference|custom, source manual|feed, entered_by).
- Document fields: `currency`, `fx_rate`, base amounts on every money column.
- `erp_fx_reval_run` (period, closing_rate_set, status, journal_id) + lines per open item.
- `erp_export_realisation` (invoice_id, shipping_bill_no, date, amount_fc, realised_fc, due_by (FEMA 9/15 months), status, bank_ref, brc_file).

## 3. Rules
- V1 rate lookup: rate on document date, else latest earlier date (limit N days) else error asking for a rate.
- V2 realised gain/loss at each settlement application (F44); unrealised at period end on monetary items (AR, AP, bank, advances) by revaluation run, **auto-reversed next period**.
- V3 stock and non-monetary items stay at historical rate.
- V4 rate feeds optional (RBI reference JSON import) behind a switch; manual always allowed with audit.
- V5 export realisation alerts and BRC/FIRC tracking; forward contracts register (P3).
- V6 rates cannot be edited for dates in closed periods.
- F1 base_amount = round(fc_amount × rate) per line with residual to largest line.

## 4. Tests
Rate fallback; reval + auto-reverse; realised FX with partial settlements; closed-period rate lock; rounding residual.
