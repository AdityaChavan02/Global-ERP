# F26 — Stock ledger, locations and valuation base

Key: `erp.inventory.ledger` · P1 · Depends on: F10, F01 (sites), F42, F46
Provenance: first-principles (stock = Σ movements); Carbon docs (behaviour: append-only item ledger with typed entries, on-hand as sum, corrections as opposite movements dated with the original, nested storage units, non-nettable units for quarantine, valuation tie-out to GL).

## 1. Purpose and 5 whys
Know exactly what we have, where, at what cost, and prove it. Why append-only? Edits make stock unauditable. Why non-nettable locations? Quarantine/rejected stock must exist but not be promisable. Why tie-out to GL? Stock sub-ledger and inventory account must agree to the rupee, always.

## 2. Model
- `erp_location` (org, site_id, code, name, kind `store|bin|dock|quarantine|rejected|wip|production_line|supplier_held|customer_held|in_transit|scrap`, parent_id, path ltree, nettable bool, pickable bool, capacity jsonb, barcode, active)
- `erp_stock_ledger` (append-only) (id, org, site_id, location_id, item_id, lot_id null, serial_id null, posted_at, doc_date, entry_type `receipt|issue|transfer_out|transfer_in|production_in|production_out|consumption|sale|return_in|return_out|adjust_plus|adjust_minus|scrap|job_work_out|job_work_in|opening`, qty_in_stock_unit (signed numeric 18,4), unit_cost_paise, value_paise (signed), source_type, source_id, source_version, reverses_id, dims, posted_by, batch_key unique)
- `erp_stock_balance` (item, site, location, lot, serial → qty_on_hand, qty_reserved, qty_incoming, last_move_at, avg_cost) — **cache** updated by posting engine in same transaction.
- `erp_cost_layer` (FIFO/standard support) (item, site, lot, receipt_ledger_id, qty_remaining, unit_cost, created_at).
- `erp_reservation` (org, item, site, location null, lot null, qty, source_type so_line|work_order_line|transfer, source_id, priority_ts, hard bool, expires_at).

## 3. Rules
- V1 only the posting engine inserts into `erp_stock_ledger`; trigger rejects UPDATE/DELETE and mismatched signs per entry type.
- V2 correction = new entry with `reverses_id` and original `doc_date`; reports by `doc_date` and by `posted_at` both available.
- V3 on-hand per bucket may go negative **only if** the site policy allows (`allow_negative`: never | review | always); `review` posts but raises a Review item (F47 blocks period close until cleared); manual negative adjustments always blocked.
- V4 non-nettable/non-pickable locations excluded from available-to-promise (F1).
- V5 transfers are two paired entries in one transaction (or via `in_transit` location for inter-site with dispatch/receipt legs).
- V6 backdated postings only into open periods and only if policy; a backdated issue recalculates FIFO/average cost forward through a **recost job** (F46) — idempotent and logged.
- V7 balances recomputed nightly from ledger; any diff creates defect + alert.
- V8 reservations never exceed on-hand available; soft reservations auto-expire; hard ones released by cancel or fulfilment.
- F1 available_to_promise(item, site, date) = on_hand_nettable − hard_reserved + Σ scheduled receipts(≤date) (POs, WOs, transfers) − Σ confirmed demand(≤date) ; evaluated by F30 for dates.
- F2 stock value = Σ ledger value_paise by item/site (must equal GL control account, F42 tie-out report).

## 4. Actions
`stock.balance(item, site)`, `stock.ledger(filters)`, `stock.move(transfer)`, `stock.reserve/release`, `stock.atp(item, qty, date)`, `location.create/move`, `stock.reconcile(site)`.

## 5. UI
Stock page by item: balances by location/lot, ledger tab with running balance, valuation, reservations, incoming/outgoing timeline. Location tree view with capacity bars. Valuation report with GL tie-out and an unreconciled amount (should be 0).

## 6. India
Excise-era lot costs not needed; bonded warehouse flag for imports (P3); stock statement for bank (drawing power) report in F47.

## 7. Tests
Append-only enforcement; reversal netting; negative-policy matrix; ATP examples; balance-vs-ledger consistency under concurrent postings (200 parallel issues); recost idempotency.
