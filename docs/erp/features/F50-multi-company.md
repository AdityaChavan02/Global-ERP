# F50 — Multi-entity, intercompany and consolidation

Key: `erp.finance.group` · P3 · Depends on: F42, F43, F49
Provenance: first-principles; Ind AS 110 / AS 21 consolidation (eliminate intra-group balances and unrealised profit); Carbon docs (behaviour: company group with shared chart/dimensions, paired intercompany transactions matched and eliminated, consolidated view with translation toggle).

## 1. Purpose and 5 whys
Run several GSTINs/legal entities (and plants) under one owner with clean group reporting. Why separate legal entities? GST and companies law apply per entity. Why intercompany pairing? Eliminations must match to the paisa.

## 2. Model
- `erp_legal_entity` (org, name, pan, gstins[], base_currency, fy_start_month, group_id) ; `erp_entity_group`.
- Shared: chart template, dimensions, item master (optional), parties tagged `group_company`.
- `erp_ic_transaction` (group_id, seller_entity, buyer_entity, source_invoice_id, mirror_bill_id, amount, currency, status unmatched|matched|eliminated|disputed, matched_at, difference).
- `erp_consolidation_run` (group, period, method full|proportionate|equity, translation_rates, status, journal set, eliminations jsonb).

## 3. Rules
- V1 posting an invoice to a group-company customer auto-creates the mirror draft purchase bill in the buyer entity (draft, human confirms) and an IC transaction.
- V2 matching tolerance in paise; unmatched blocks close warning (F47).
- V3 consolidation: sum entity TBs (after translation of foreign-currency entities: assets/liabilities at closing, P&L at average, difference to translation reserve), eliminate matched IC balances and unrealised profit in stock (flagged IC stock), minority interest for partly-owned.
- V4 each user's access is per entity (F01); group users see all.
- V5 inter-site branch transfers within one GSTIN need no tax; across GSTINs are taxable supplies (stock-transfer invoices).

## 4. Tests
Mirror creation; match tolerance; elimination equals zero; translation reserve arithmetic.
