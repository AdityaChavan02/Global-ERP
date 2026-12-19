# F18 — Pricing engine

Key: `erp.sales.pricing` · P1 · Depends on: F10, F11
Provenance: first-principles; Carbon docs (behaviour: base price → best matching override by customer > customer-type > everyone, with qty breaks → rules where the single best discount applies, markups compound → floor zero → stored trace).

## 1. Purpose and 5 whys
Same price, every time, explainable. Why a trace? The first thing a customer asks is "why this price" and the first thing an auditor asks is "who changed it". Why one-best discount? Stacking silently destroys margin. Why price lists with validity? Steel and copper move monthly.

## 2. Model
- `erp_price_list` (org, name, currency, kind sales|purchase, customer_type_id null, party_id null, valid_from, valid_to, priority, tax_inclusive bool, active)
- `erp_price_list_line` (list_id, item_id or item_group_id, unit, min_qty, price_paise or margin_over_cost_bp, valid_from, valid_to)
- `erp_price_rule` (org, name, scope sales|purchase, condition jsonb (customer, group, item, group, qty, order value, site, date), effect markup_bp|discount_bp|set_price|surcharge_fixed, stack_mode `best_discount|add_markup|exclusive`, priority, valid_from/to, requires_approval_above_bp)
- Price trace stored on document lines: ordered steps [{step, source, before, after, rule_id}].

## 3. Algorithm (deterministic, pure function `price(item, qty, party, date, site, config)`)
1. **Base**: item base sales price (or cost-plus from F46 if item set to cost-plus) in item currency.
2. **Override**: pick the most specific matching price-list line: party > customer-type > all; then highest min_qty ≤ qty; ties by priority then latest valid_from. If `apply_rules_on_top=false`, stop after this.
3. **Configuration surcharge** (F14) added before rules.
4. **Rules**: of matching `discount` rules apply **only the single largest discount**; `markup` rules stack and compound in priority order; `set_price` rules are exclusive and win by priority.
5. **Floor**: price never below zero; below item floor price → flag `below_floor` (guard F19).
6. **Currency convert** at document fx; **rounding** to 2 decimals (paise integer) half-up.
7. **Tax** separately (F45) — price list tax-inclusive handled by backing out tax with line rate.
Purchase pricing mirrors this with supplier price breaks (F11 `erp_supplier_item`) and purchase rules (volume rebates, freight loadings).

## 4. Rules
- V1 overlapping validity on same (list, item, min_qty) rejected.
- V2 price history is append-only (new row per change); document prices never recomputed after posting/confirmation unless user triggers "reprice" before confirm.
- V3 approval when effective discount > user's authority (F04).
- V4 rule evaluation limited to 200 rules per call; compiled and cached per org per minute-version (perf).
- V5 trace must be reproducible: `price_at(as_of)` re-evaluates with versioned lists and equals stored result (test).
- V6 bulk price update (±% or set by group) is a draft change set that goes live on an effective date after review.

## 5. Actions
`price.calc(lines)`, `pricelist.create/import/copy/bulk-adjust`, `price.explain(line)`, `pricerule.create/test(with sample)`.

## 6. UI
Price lists as spreadsheets with effective dating; "Test a price" panel: pick customer+item+qty → shows trace step by step. Customer page shows "their prices" tab. Simplicity: most users never open rules; a customer discount % is one field on the party.

## 7. Improvements
Cost-plus mode; commodity-linked pricing (price = LME/index × factor + conversion, P2); price-change notices to customers; margin floor guard; price analytics (realised vs list).

## 8. Tests
Specificity ladder; best-discount-only; compounding markups; floor; trace replay equality; overlapping validity.
