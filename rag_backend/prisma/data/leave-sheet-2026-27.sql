-- HR leave sheet, financial year 2026-27, April to October 2026 (entered 2026-11-15).
-- g = leave generated per month (Apr..Oct), u = leave utilised per month, cf = previous year (2025-26) leave brought forward.
-- Tushar Gaikwad's June "generated" is 1 here: the sheet shows 20 (a typing slip; the system already carried 7 for the year).
-- Subhash Kamble is on the sheet but is not in Employee Master yet, so he is not loaded.
BEGIN;
CREATE TEMP TABLE s(empno text, cf float8, g float8[], u float8[]) ON COMMIT DROP;
INSERT INTO s VALUES
 ('EMP004', 3.5, ARRAY[1,1,1,1,1,1,1], ARRAY[0,0,0,4,0,0,0]),
 ('EMP006', 4,   ARRAY[1,1,1,1,1,1,1], ARRAY[1,0,1,1.5,0,0,0]),
 ('EMP008', 0,   ARRAY[1,1,1,1,1,1,1], ARRAY[1,1,0,2,1,1,1]),
 ('EMP005', 0,   ARRAY[1,1,1,1,1,1,1], ARRAY[1,1,1,1,0,2,0]),
 ('EMP015', 33.5,ARRAY[1,1,1,1,1,1,1], ARRAY[0,5.5,3,3.5,0,1.5,0]),
 ('EMP009', 1,   ARRAY[1,1,1,1,1,1,1], ARRAY[1,2,1,1,1,1,1]),
 ('EMP001', 23,  ARRAY[1,1,1,1,1,1,1], ARRAY[0,0,2,0,0,0,0]),
 ('EMP002', 4.5, ARRAY[1,1,20,1,1,1,1], ARRAY[4,0,0,0,0,0,3.5]),
 ('EMP021', 0,   ARRAY[1,1,1,1,1,1,1], ARRAY[0,2,1,0,2,1,1]),
 ('EMP018', 2.5, ARRAY[1,1,1,1,1,1,1], ARRAY[3.5,1,1,1,0,0,0]),
 ('EMP012', 3,   ARRAY[1,1,1,1,1,1,1], ARRAY[0,0,0,0,0,0,0]),
 ('EMP017', 0,   ARRAY[1,1,1,1,1,1,1], ARRAY[0,1,2,1,1,1,1]),
 ('EMP003', 2,   ARRAY[1,1,1,1,1,1,1], ARRAY[1,3,1,1,0,1,0]),
 ('EMP013', 0,   ARRAY[0,0,0,1,1,1,1], ARRAY[0,0,0,1,0,0.5,0]),
 ('EMP007', 0,   ARRAY[0,0,0,0,1,1,1], ARRAY[0,0,0,0,0,0,0]),
 ('EMP016', 0,   ARRAY[0,0,0,1,1,1,1], ARRAY[0,0,0,0,0,1,0]);

INSERT INTO hr_leave_month_entries (id, employee_id, fy_start, month, generated, utilised, updated_at)
SELECT gen_random_uuid()::text, s.empno, 2026, 3 + i, s.g[i], s.u[i], now()
FROM s CROSS JOIN generate_series(1, 7) i
WHERE EXISTS (SELECT 1 FROM "Employee" e WHERE e."EMPNO" = s.empno)
ON CONFLICT (employee_id, fy_start, month) DO UPDATE SET generated = EXCLUDED.generated, utilised = EXCLUDED.utilised, updated_at = now();

-- Keep the casual-leave balances in step with the sheet.
UPDATE hr_leave_balances b
SET accrued = (SELECT sum(x) FROM unnest(s.g) x),
    used = (SELECT sum(x) FROM unnest(s.u) x),
    carried_forward = s.cf,
    updated_at = now()
FROM s
WHERE b.employee_id = s.empno AND b.leave_type = 'CL';

-- Abhijeet Umrani worked extra from 5 Jul to 31 Aug 2026: 9 days of arrears (HR sheet).
INSERT INTO hr_arrear_credits (id, employee_id, work_date, days, note, created_by)
SELECT gen_random_uuid()::text, 'EMP018', '2026-07-05', 9, 'Extra work 5 Jul to 31 Aug 2026 (HR sheet)', 'import'
WHERE NOT EXISTS (SELECT 1 FROM hr_arrear_credits WHERE employee_id = 'EMP018' AND created_by = 'import');
COMMIT;
