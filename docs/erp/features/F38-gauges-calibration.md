# F38 — Gauges, instruments and calibration

Key: `erp.quality.gauges` · P2 · Depends on: F36, F33, F11
Provenance: first-principles (ISO 9001 §7.1.5 monitoring and measuring resources, traceability to national standards — NABL in India); Carbon docs (behaviour: gauge types, recurring calibration schedule, overdue = out of calibration, dated records, gauge recorded per measurement).

## 1. Purpose and 5 whys
Never accept a measurement made with an uncalibrated instrument. Why block? A passed lot measured with a bad gauge is worse than none. Why per-measurement gauge id? Recalibration findings need back-tracing to affected lots.

## 2. Model
- `erp_gauge_type` (org, name, default_interval_days, default_unit, seeded ~20 types)
- `erp_gauge` (org, code, name, type_id, make, model, serial_no, range, least_count, location, owner, status in_service|due|out_of_cal|quarantined|retired|lost, interval_days, last_cal_date, next_due_date, calibration_vendor_id, certificate_required bool, asset_id)
- `erp_calibration` (gauge_id, performed_on, performed_by_vendor, cert_no, cert_file_id, result pass|adjusted|fail, as_found jsonb, as_left jsonb, next_due, uncertainty, cost_paise, notes)
- `erp_gauge_usage` (gauge_id, inspection_reading_id/wo_op_id, at) — derived from readings.

## 3. Rules
- V1 `next_due_date = performed_on + interval` (or per standard); nightly job sets `due` at 14 days before and `out_of_cal` after due.
- V2 out_of_cal/quarantined/retired gauges cannot be selected on inspection readings or steps (hard).
- V3 a **failed** as-found calibration triggers **look-back**: query `erp_gauge_usage` since last good calibration → list affected lots/WOs → opens NCR (F37) automatically with the list.
- V4 certificates required for external calibration; NABL-accredited vendor flag, validity date.
- V5 checkout/return log for portable instruments (optional); loss marks gauge `lost`.
- V6 reminders to owner via F05 (weekly digest).

## 4. UI
Gauge register with due-date heatmap; scan gauge QR to see status; calibration due list printable; look-back result page.

## 5. Tests
Due/out transitions; block on use; look-back set equals usage query; certificate required.
