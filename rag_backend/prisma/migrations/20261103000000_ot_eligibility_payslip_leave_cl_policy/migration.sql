-- Overtime eligibility per employee, payslip day/leave breakdown, and the
-- 1-casual-leave-per-month policy. Idempotent.

ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "overtime_eligible" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "overtime_threshold_hours" DOUBLE PRECISION;

ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "workedDays" DOUBLE PRECISION DEFAULT 0;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "holidayDays" DOUBLE PRECISION DEFAULT 0;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "weeklyOffDays" DOUBLE PRECISION DEFAULT 0;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "clEarned" DOUBLE PRECISION DEFAULT 0;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "clTaken" DOUBLE PRECISION DEFAULT 0;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "clBalance" DOUBLE PRECISION DEFAULT 0;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "clAmount" DOUBLE PRECISION DEFAULT 0;

-- Overtime applies to exactly two operators: 12h day for Prasad, 10h day for Tipanna.
UPDATE "Employee" SET "overtime_eligible" = true, "overtime_threshold_hours" = 12
 WHERE "name" ILIKE 'Prasad Chal%' AND "deletedAt" IS NULL;
UPDATE "Employee" SET "overtime_eligible" = true, "overtime_threshold_hours" = 10
 WHERE "name" ILIKE 'Tipanna%' AND "deletedAt" IS NULL;

-- Leave policy: every employee earns 1 casual leave per month (12 a year), which
-- accumulates. Sick and earned leave stop accruing; probation no longer has its
-- own pool. Existing rows are updated; missing rows are created (only where the
-- organisation row exists).
INSERT INTO "hr_policy_config" ("key", "value", "organization_id", "effective_from", "created_at", "updated_at")
SELECT v."key", v."value", 'default-org', now(), now(), now()
  FROM (VALUES
    ('leave.cl.monthly_accrual', '1'::jsonb),
    ('leave.cl.annual_days', '12'::jsonb),
    ('leave.cl.lapse_at_year_end', 'false'::jsonb),
    ('leave.sl.monthly_accrual', '0'::jsonb),
    ('leave.el.monthly_accrual', '0'::jsonb),
    ('leave.probation.monthly_accrual_days', '0'::jsonb)
  ) AS v("key", "value")
 WHERE EXISTS (SELECT 1 FROM "organizations" WHERE "id" = 'default-org')
ON CONFLICT ("organization_id", "key") DO UPDATE SET "value" = EXCLUDED."value", "updated_at" = now();
