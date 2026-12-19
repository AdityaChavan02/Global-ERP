# F10 — Item master (parts, materials, tools, consumables, services)

Key: `erp.master.items` · P1 · Depends on: F01–F03, units
Provenance: first-principles; plan §5A Item Master (our own, governs); Carbon docs (behaviour: item types, replenishment Buy/Make/Both, default supply method, tracking modes, revisions as separate records, material taxonomy of substance/form/dimension/finish/grade, units of measure).

## 1. Purpose and 5 whys
One truth for "what is this thing". Why? Every document line points at it. Why revisions as new records? Drawings change; old orders must keep old meaning.
Why a material taxonomy? Steel plant buys "MS plate 10mm IS2062 E250" — structured attributes allow search, substitution and automatic naming.
Why tracking mode on the item? Decides if stock is counted, lot-tracked or serial-tracked; changing it later corrupts history.

## 2. Item kinds
`part` (made or bought finished/semi), `material` (raw: has taxonomy), `tool`, `consumable`, `service` (non-stock), `fixture`, `asset-linked` (capex item, F48).

## 3. Core fields (`erp_item`)
code (unique per org, numbering F02 optional), name, description, kind, base_unit, **stock_unit**, purchase_unit, sales_unit, `uom_conversions` (item-specific table), replenishment (`buy|make|both`), default_supply (`make_to_order|from_stock|buy_to_order`), tracking (`none|lot|serial`), stock_kind (`stocked|non_stocked|service`), costing_method (`standard|weighted_avg|fifo`), standard_cost_paise, lead_time_days (buy, make), batch_size, scrap_bp (basis points), min/max/reorder_qty per site (in `erp_item_site`), item_group_id, hsn_sac, gst_rate_id override, taxable boolean, country_of_origin, weight, dimensions, shelf_life_days, inspection_plan assignments (F36), preferred_supplier, revision (text), revision_of_item_id, status (`draft|active|obsolete`), attributes jsonb (taxonomy), custom jsonb, image/file links.
Tables: `erp_item`, `erp_item_site` (per-site planning params), `erp_item_uom`, `erp_item_group`, `erp_item_alias` (customer/supplier part numbers), `erp_material_taxonomy` (substance, form, dimension, finish, grade, type tables with scope), `erp_unit` (code, name, dimension class, decimals).

## 4. Rules
- V1 `tracking` and `base_unit` immutable once any ledger row exists; stock_kind cannot change to non-stocked with on-hand ≠ 0.
- V2 unit conversions must be consistent (A→B and B→A inverse within rounding); only same-dimension class converts (kg↔g yes, kg↔nos no unless item-specific factor given).
- V3 revision copy carries planning params and supplier parts, **not** costs or stock; old revision becomes `obsolete` on activation of new only through F15 or explicit action; both may coexist.
- V4 costing method change allowed only at period boundary with revaluation journal (F46).
- V5 HSN required for goods sold in India above turnover threshold (4 digits ≤₹5 cr, 6 digits above, config); SAC for services.
- V6 code never reused after delete; delete only if never referenced (else obsolete).
- V7 materials: name auto-built from taxonomy (`MS Plate 10mm IS2062 E250`), editable only through taxonomy changes to avoid drift; duplicates detected by attribute tuple.
- V8 negative/zero conversion factors rejected; scrap_bp 0–10000.

## 5. Formulae
F1 stock_qty = doc_qty × factor(doc_unit→stock_unit). F2 reorder point = avg daily demand × (lead time + safety days) (suggested, user overrides).

## 6. Actions
`item.create/update/revise/obsolete`, `item.copy`, `item.bulk-update(fields)`, `item.where-used`, `item.merge(duplicate→keep)` (repoints documents; ledger rows keep original id via alias; audited), `taxonomy.add`.

## 7. UI
List with saved views; item page with tabs: Overview, Planning (per site), Purchasing (supplier parts, price breaks), Sales (price lists), Manufacturing (BOM/routing links), Quality (plans), Stock (balances, ledger), Where used, History. New-item wizard asks only kind, name, unit; everything else defaults from item group. Simplicity: group defaults give GST rate, costing, tracking.

## 8. India
HSN/SAC with GST-rate suggestion, composition of rates by date (rate history table), RCM flag, e-way exemption flag, country of origin for export, BIS/ISI mark field (custom).

## 9. Improvements
Duplicate-merge tool; item group defaults; supplier/customer aliases printed on documents; taxonomy-driven auto-naming; barcode (EAN/QR) per unit; alternative/substitute items with ratio (feeds F30 and F12).

## 10. Tests
Immutable fields; unit conversion round-trip; revision copy matrix; merge preserves ledger totals; HSN rule by turnover.
