-- One-time, on the owner's instruction of 2026-12-05: November 2026 days with a punch-in and no punch-out are
-- reconciled as full days by putting the punch-out at the person's shift end (a night start ends next morning).
-- Nothing is deleted; each change is written to the audit log; running it again changes nothing.
BEGIN;

CREATE TEMP TABLE fix ON COMMIT DROP AS
WITH day AS (
    SELECT r.id, r.employee_id, r.punch_in, r.review_reason,
           ((r.date AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::date AS d,
           ((r.punch_in AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata') AS in_ist,
           CASE
               WHEN e.employee_class = 'CUSTOM' AND e.custom_shift_end ~ '^[0-2][0-9]:[0-5][0-9]$' THEN e.custom_shift_end
               WHEN e.contractor_id IS NOT NULL OR e."employmentType"::text = 'CONTRACTOR_LABOR' THEN '20:00'
               WHEN e.employee_class = 'HOUSEKEEPING' THEN '16:00'
               WHEN e.employee_class = 'OPERATOR' THEN '20:00'
               ELSE '18:00'
           END AS shift_end
    FROM hr_attendance_records r JOIN "Employee" e ON e."EMPNO" = r.employee_id
    WHERE r.punch_in IS NOT NULL AND r.punch_out IS NULL
),
ends AS (
    SELECT *,
           CASE WHEN extract(hour FROM in_ist) >= 15 AND shift_end IN ('20:00', '16:00')
                THEN (d + 1) + time '08:00'      -- evening start: the night shift ends next morning
                ELSE d + shift_end::time END AS out_ist
    FROM day
    WHERE d BETWEEN date '2026-11-01' AND date '2026-11-30'
)
SELECT id, employee_id, punch_in, review_reason, d,
       ((out_ist AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'UTC') AS new_out
FROM ends
WHERE out_ist > in_ist;   -- a way in after the shift ended cannot be closed this way and is left for HR

UPDATE hr_attendance_records r
SET punch_out = f.new_out,
    hours_worked = round((extract(epoch FROM (f.new_out - r.punch_in)) / 3600)::numeric, 4),
    source = 'mixed',
    needs_review = false,
    review_reason = 'Reconciled: punch-out set to shift end (owner''s instruction, 05/12/2026)',
    updated_at = now() AT TIME ZONE 'UTC'
FROM fix f WHERE r.id = f.id;

INSERT INTO audit_logs (id, action, "moduleName", "recordId", "targetEmpno", "entityType", "entityId", "previousValue", "newValue")
SELECT gen_random_uuid()::text, 'Attendance reconciled: missing punch-out set to shift end', 'HRMS.Attendance', f.id, f.employee_id,
       'AttendanceRecord', f.id, jsonb_build_object('punchOut', null, 'reviewReason', f.review_reason), jsonb_build_object('punchOut', f.new_out)
FROM fix f;

SELECT count(*) AS reconciled, count(DISTINCT employee_id) AS people FROM fix;

COMMIT;
