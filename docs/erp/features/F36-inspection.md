# F36 — Inspection (incoming, in-process, final, first-article)

Key: `erp.quality.inspection` · P1 · Depends on: F10, F24, F31, F33, F28, F38
Provenance: first-principles + public sampling standards (ISO 2859-1 / ANSI Z1.4 acceptance sampling, AQL tables are published standards); Carbon docs (behaviour: lot-based inspection from Receipt/Job operation/Manual; snapshot of sampling rule at creation; Pending → In Progress → Passed/Failed/Partial/Cancelled; accept requires sample count and failures ≤ acceptance number; rejected goods to rejected location; features × samples grid over a ballooned drawing).

## 1. Purpose and 5 whys
Decide with evidence whether a lot is fit to use or ship. Why lot-based sampling? Inspecting every unit is costly; sampling plans bound risk statistically. Why freeze the sampling rule at lot creation? Plan edits must not rewrite history. Why a drawing grid? First-article reports (AS9102-style) tie each dimension to a balloon.

## 2. Model
- `erp_inspection_plan` (org, name, version, status, applies_on receipt|in_process|final|first_article|manual|supplier_audit, sampling jsonb {mode aql|fixed|percent|100pct, level, aql, standard}, characteristics[], drawing_file_id, drawing_rev, gauge_types required)
- `erp_inspection_characteristic` (plan_id, balloon_no, name, type dimension|attribute|visual|functional|doc_check, nominal, tol_plus, tol_minus, unit, method, gauge_type_id, critical_class critical|major|minor, sample_size_override)
- `erp_plan_assignment` (item_id or item_group, supplier_id null, customer_id null, applies_on, plan_id) — **assignment is the gate** (no separate "requires inspection" switch).
- `erp_inspection_lot` (org, number, source receipt_line|wo_op|manual|dispatch, source_id, item_id, lot_id, qty, plan_id, plan_version, sampling_snapshot jsonb {sample_size, accept_no, reject_no, code_letter, standard}, status pending|in_progress|passed|failed|partial|cancelled, inspector, dispositioned_by/at, hold_location_id, ncr_id)
- `erp_inspection_sample` (lot_id, sample_no, serial_id null, result pass|fail|na, by, at)
- `erp_inspection_reading` (sample_id, characteristic_id, value numeric, text, result pass|fail, gauge_id, note, photo)
- `erp_inspection_history` (item, supplier, outcome, defects, at) for plan auto-switching (normal/tightened/reduced).

## 3. Rules
- V1 receipt posting opens a lot per tracked line (one lot per line max) and holds stock in the site's quarantine location; serial/lot entities `on_hold` (F28).
- V2 sample size from plan snapshot: AQL table lookup (lot size → code letter → n, Ac, Re); `100pct` = lot size; characteristic-level override.
- V3 each sample result derived from readings vs tolerance; one critical fail may fail the lot by plan setting (accept number 0 for critical).
- V4 **Accept** needs inspected = sample_size and failures ≤ Ac per characteristic class; **Reject** always available with reason; **Partial** for untracked lots (accepted qty entered) or serial lots with failed units; accepted portion released to putaway, rest held until NCR closes.
- V5 reject moves stock to rejected location (or compensating adjustment) and optionally opens NCR (default on) with supplier/customer, lot, defects.
- V6 only a gauge in calibration can be used (F38 block).
- V7 manual inspection holds available stock until disposition; a unit can be in one open lot only.
- V8 scoring switch rules (P2): after N consecutive accepted lots → reduced sampling; rejection → tightened; recorded in history, never automatic without approval.
- V9 inspector ≠ approver where required; signatures captured.
- F1 AQL plan lookup table (stored data, public standard values) tested against published examples.
- F2 Cpk/Ppk per characteristic when ≥ 25 readings (P2).

## 4. UI
Inspection screen (phone/tablet friendly): characteristic rows × sample columns, tolerance colouring as you type, drawing with balloons beside; big Accept/Reject/Partial buttons enabled by rules; inbound board "waiting inspection" by age.

## 5. Tests
AQL lookups vs published tables; sampling snapshot immutable; partial release/hold; calibration block; reject → NCR + stock move; one open lot per unit.
