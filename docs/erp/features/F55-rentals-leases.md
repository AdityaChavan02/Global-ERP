# F55 — Rental fleet and leases

Key: `erp.extended.rentals` · P3, build only on customer demand · Depends on: F48, F43, F54
Provenance: first-principles; **Ind AS 116 / GST on renting**, not US ASC 842 as in the reference; Carbon docs (behaviour: rental agreements billing per period from unit rates; units remain assets that keep depreciating; leases you pay create right-of-use asset and liability).

## 1. Purpose and 5 whys
Two rarely-needed cases: renting our equipment to customers (lessor) and leasing premises/machines from suppliers (lessee). Why gate on demand? Complex, niche, and Ind AS 116 needs expert review.

## 2. Model (lessor)
`erp_rental_agreement` (customer, site, units [{asset_id, rate, period}], start/end, deposit, billing, status) · `erp_rental_period` (agreement, unit, from, to, amount, invoice_id) · returns with damage/short-use credit note.
Operating-lease treatment (default): asset stays on our books, depreciation continues, rent as income; finance-lease treatment flagged for expert.

## 3. Model (lessee)
`erp_lease` (supplier, assets, start, term_months, payment schedule, discount rate (IBR), prepaid, escalation) with right-of-use asset + lease liability, monthly interest/depreciation journals and payment application; modifications and termination; short-term (<12 m) and low-value exemption flags.

## 4. Rules
V1 liability = PV(payments, IBR); V2 monthly journals idempotent runs (F47 warning); V3 GST on rent as service (RCM where applicable) via F45; V4 lease runs appear in close checklist; V5 disclosures report (maturity analysis).

## 5. Tests
PV schedule golden tables; modification remeasurement; exemptions; period roll.
