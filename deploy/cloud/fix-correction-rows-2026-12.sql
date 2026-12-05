-- One-time (05/12/2026): HR corrections used to be saved on a second row dated UTC midnight, and a night punch-out
-- typed on the same date gave negative hours. This puts each correction on the day's real row and fixes the night times.
-- Nothing is deleted; previous values go to the audit log; running it again changes nothing.
BEGIN;

CREATE TEMP TABLE fix ON COMMIT DROP AS
SELECT c.id, c.employee_id, c.date AS old_date, c.punch_in,
       CASE WHEN c.punch_out < c.punch_in THEN c.punch_out + interval '1 day' ELSE c.punch_out END AS punch_out,
       c.punch_out AS old_out, c.hours_worked AS old_hours, m.id AS main_id, m.punch_in AS main_in, m.punch_out AS main_out, m.hours_worked AS main_hours
FROM hr_attendance_records c
LEFT JOIN hr_attendance_records m ON m.employee_id = c.employee_id AND m.date = c.date - interval '5 hours 30 minutes'
WHERE c.date >= '2026-01-01' AND c.date::time = '00:00';

-- 1. The correction row itself: no negative time.
UPDATE hr_attendance_records r
SET punch_out = f.punch_out, hours_worked = round((extract(epoch FROM (f.punch_out - f.punch_in)) / 3600)::numeric, 4), updated_at = now() AT TIME ZONE 'UTC'
FROM fix f WHERE r.id = f.id AND f.punch_in IS NOT NULL AND f.punch_out IS NOT NULL AND f.old_out IS DISTINCT FROM f.punch_out;

-- 2. Where the day already has its real row, HR's corrected times go onto it.
UPDATE hr_attendance_records r
SET punch_in = coalesce(f.punch_in, r.punch_in), punch_out = coalesce(f.punch_out, r.punch_out),
    hours_worked = round((extract(epoch FROM (coalesce(f.punch_out, r.punch_out) - coalesce(f.punch_in, r.punch_in))) / 3600)::numeric, 4),
    source = 'mixed', needs_review = false, updated_at = now() AT TIME ZONE 'UTC'
FROM fix f WHERE r.id = f.main_id AND (coalesce(f.punch_in, f.main_in) IS DISTINCT FROM f.main_in OR coalesce(f.punch_out, f.main_out) IS DISTINCT FROM f.main_out);

-- 3. Where it has none, the correction row becomes the real row (dated India midnight).
UPDATE hr_attendance_records r SET date = f.old_date - interval '5 hours 30 minutes'
FROM fix f WHERE r.id = f.id AND f.main_id IS NULL;

INSERT INTO audit_logs (id, action, "moduleName", "recordId", "targetEmpno", "entityType", "entityId", "previousValue", "newValue")
SELECT gen_random_uuid()::text, 'Attendance correction row repaired', 'HRMS.Attendance', f.id, f.employee_id, 'AttendanceRecord', f.id,
       jsonb_build_object('date', f.old_date, 'punchOut', f.old_out, 'hoursWorked', f.old_hours, 'mainPunchIn', f.main_in, 'mainPunchOut', f.main_out, 'mainHours', f.main_hours),
       jsonb_build_object('punchIn', f.punch_in, 'punchOut', f.punch_out, 'mainRecordId', f.main_id)
FROM fix f
WHERE f.main_id IS NULL OR f.old_out IS DISTINCT FROM f.punch_out OR coalesce(f.punch_out, f.main_out) IS DISTINCT FROM f.main_out OR coalesce(f.punch_in, f.main_in) IS DISTINCT FROM f.main_in;

SELECT employee_id, old_date::date, main_id IS NOT NULL AS had_real_row FROM fix ORDER BY 1, 2;
COMMIT;
