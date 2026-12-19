# F03 — Custom fields and dimensions

Key: `erp.platform.custom` · P1 · Depends on: F01
Provenance: first-principles; Carbon docs (behaviour: typed custom fields per table; reporting dimensions on ledger lines).

## 1. Purpose and 5 whys
Every plant has one thing we didn't model (heat number, die number, drawing class). Why not code each? Never ends.
Why typed? Untyped fields rot reports. Why dimensions separate? Reports slice ledgers by cost centre/department/project and
need indexed columns, not JSON.

## 2. Custom fields
`erp_custom_field` (org, entity ('item','sales_order','supplier',…), key, label, type, options jsonb, required, default, show_on_print, active, sort)
Types: text, long text, number, money, date, bool, single-select, multi-select, user, party, item, file, url. **Type is immutable once data exists** (to change: new field + migration tool).
Values live in the owning row's `custom jsonb` keyed by `key` (validated server-side against definition).
- V1 key unique per entity, snake_case, ≤40 chars, not reserved.
- V2 required fields enforced at save and at posting.
- V3 select options can be added and retired, never deleted while used (retired shows grey).
- V4 field values appear in list columns, filters, CSV export, document templates (F06) and the audit log.
- V5 max 40 fields per entity (keeps rows light); money fields stored as paise.
- V6 a field may be flagged `searchable` → mirrored into `search_doc`.
Improvement: per-site and per-document-type visibility; computed fields (formula over other fields, P2); validation regex.

## 3. Dimensions
`erp_dimension` (org, key, name, source: `cost_centre|department|project|site|party_group|free_list`, hierarchy boolean, required_on: list of account classes)
`erp_dimension_value` (dimension_id, code, name, parent_id, active)
Journal lines and stock-ledger lines carry up to **6 dimension values** as typed columns `dim1..dim6` (mapped by dimension order) + `dim_values jsonb` for overflow.
- V7 one value per dimension per line.
- V8 `required_on` enforces presence (e.g. cost centre required on expense accounts).
- V9 value retire ≠ delete; hierarchy roll-up reports use closure table `erp_dimension_closure`.
- V10 reversals copy dimensions so slices net to zero (tested).
Reports: balance by dimension is a first-class filter on trial balance and P&L (the reference could not — we can, because columns are indexed).

## 4. UI
Settings → Fields: pick entity, drag to order, live form preview. Settings → Dimensions: tree editor. Form fields render in an "Extra" group, never above core fields.

## 5. Tests
Type immutability; required at posting; dimension required rule; reversal nets zero per dimension; export includes custom columns.
