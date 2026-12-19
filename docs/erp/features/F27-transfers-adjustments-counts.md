# F27 — Stock transfers, adjustments, scrap and physical counts

Key: `erp.inventory.movements` · P1 · Depends on: F26, F04, F42
Provenance: first-principles; Carbon docs (behaviour: counts Draft → Pending → Posted with frozen snapshot variance, blind counts, blank-vs-zero semantics; picking lists as transfers; short-pick acknowledgement).

## 1. Purpose and 5 whys
Change stock records only through documents that explain why. Why frozen snapshot counts? Stock moves while counting; variance must be measured against the system quantity at count start, then adjusted for movements since. Why blank ≠ zero? Not counted is not the same as counted-empty.

## 2. Documents
- `erp_stock_transfer` (number, from_site/location, to_site/location, status draft|released|in_transit|received|cancelled, reason, requested_by) + lines (item, lot, serial, qty, picked_qty, received_qty).
- `erp_stock_adjustment` (number, site, kind gain|loss|scrap|reclass|revalue, reason_id, approval_state, notes) + lines (item, location, lot, qty_delta, unit_cost, account override, evidence files).
- `erp_count_sheet` (number, site, scope (locations/items/ABC class), mode full|cycle|blind|spot, status draft|frozen|counting|review|posted|cancelled, snapshot_at, frozen_by)
- `erp_count_line` (sheet_id, item, location, lot, snapshot_qty, counted_qty NULL=not counted, counted_by, recount_qty, variance_qty, variance_value, movement_since_snapshot, final_adjust_qty, reason_code, status)

## 3. Rules
- V1 adjustment reasons from a controlled list; value above threshold → approval (F04); evidence required above higher threshold.
- V2 loss/gain posts to inventory-adjustment account with cost centre (F42); scrap to scrap/cost-of-quality account (F46).
- V3 count freeze: snapshot quantities stored; counting may continue while operations run (no hard freeze needed); final adjust = counted − (snapshot + net movement since snapshot at that bucket).
- V4 **blank = not counted** (no adjustment); explicit 0 = counted empty (adjusts to zero). Review screen lists "not counted" to avoid silent gaps.
- V5 blind count hides snapshot qty; recount required when |variance| > tolerance% or value.
- V6 count posted creates a single adjustment document tying to the sheet; period-close check "open count sheets" (F47).
- V7 cycle counting plans: ABC class frequency (A monthly, B quarterly, C yearly) auto-generate sheets; assign to people; mobile scanning.
- V8 transfers across sites follow dispatch+receipt (F20/F24) legs when legal entity/GSTIN differs (branch transfer needs challan/invoice per GST).
- V9 serial/lot transfers move identity; expiry preserved.

## 4. UI
Count app: scan bin → scan item → enter qty (big keypad) → next; supervisor review table sorted by value variance; "approve all under ₹X". Transfers: scan-based pick/receive.

## 5. Tests
Variance with intervening movement; blank vs zero; recount trigger; approval threshold; ABC schedule; cross-GSTIN transfer needs challan.
