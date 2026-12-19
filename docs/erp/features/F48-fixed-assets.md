# F48 — Fixed assets and depreciation

Key: `erp.finance.assets` · P2 · Depends on: F42, F43, F39
Provenance: first-principles; Companies Act Schedule II (useful lives, SLM/WDV), Income-tax Act block-of-assets depreciation (rates by block, half-rate if used <180 days); Carbon docs (behaviour: asset classes, lifecycle Draft→Active→…, depreciation runs, disposal; asset distinct from work centre).

## 1. Purpose and 5 whys
Track capital equipment, depreciate it by two rule sets (books vs income tax), and dispose cleanly. Why two? Companies Act and tax laws differ; deferred tax needs both. Why separate from work centre? Capability vs capitalised cost.

## 2. Model
- `erp_asset_class` (org, name, books_method slm|wdv, useful_life_years, residual_pct, books_rate_bp, tax_block, tax_rate_bp, accounts: asset, accumulated_dep, dep_expense, gain_loss)
- `erp_fixed_asset` (org, entity, tag, name, class_id, site, location, supplier_id, purchase_bill_line_id, capitalised_on, put_to_use_date, cost_paise, residual_paise, status draft|cwip|active|fully_depreciated|disposed|scrapped, equipment_id, serial, insured_until, amc_vendor, custodian)
- `erp_asset_event` (asset_id, kind capitalise|improve|revalue|transfer|dispose|impair, date, amount, journal_id, note)
- `erp_depreciation_run` (period, books|tax, status draft|posted, total, lines) and `erp_depreciation_line` (run_id, asset_id, opening_wdv, dep_amount, closing_wdv).
- CWIP: `erp_cwip` accumulations from bills until capitalised.

## 3. Rules
- V1 bill line of kind `asset` creates draft asset (or adds cost to CWIP); capitalise on put-to-use date.
- V2 depreciation per asset per month: SLM = (cost − residual)/life/12 pro-rata by days; WDV = opening WDV × rate/12; tax block depreciation computed at block level yearly with half-year rule.
- V3 run is previewable then posted (Dr depreciation expense, Cr accumulated); part of close checklist (F47); re-run idempotent per period.
- V4 disposal: sale (invoice line kind asset) or scrap; computes gain/loss = proceeds − WDV; GST on sale of asset per rules; tax block adjustments.
- V5 impairment and revaluation (Ind AS 36/16) optional journals with approval.
- V6 deferred tax workings (P3): difference between books and tax WDV.
- V7 asset register report and physical verification checklist (annual) with tag scan.
- F1 SLM monthly = (cost − residual)/(life_years × 12). F2 gain/loss = net proceeds − (cost − accumulated dep).

## 4. Tests
SLM/WDV golden tables; mid-month capitalisation; disposal gain/loss; two-run parity (books vs tax); run idempotency.
