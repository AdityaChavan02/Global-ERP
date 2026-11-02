-- Structural changes already applied by hand to the live database; written here so a
-- fresh database matches the Prisma schema. Idempotent: safe to run on the live DB.

-- Employee class (OFFICE_STAFF | OPERATOR | HOUSEKEEPING) used for shift assignment.
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "employee_class" TEXT DEFAULT 'OFFICE_STAFF';

-- Payslips: half days and overtime need decimals; overtime, advance and rate fields added.
ALTER TABLE "payslips" ALTER COLUMN "totalDays" TYPE double precision;
ALTER TABLE "payslips" ALTER COLUMN "lopDays" TYPE double precision;
ALTER TABLE "payslips" ALTER COLUMN "paidDays" TYPE double precision;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "overtime" double precision DEFAULT 0;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "advance" double precision DEFAULT 0;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "otHours" double precision DEFAULT 0;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "hourlyRate" double precision DEFAULT 0;
