CREATE TABLE IF NOT EXISTS "hr_arrear_credits" (
  "id" TEXT NOT NULL,
  "employee_id" TEXT NOT NULL,
  "work_date" TIMESTAMP(3) NOT NULL,
  "days" DOUBLE PRECISION NOT NULL,
  "note" TEXT,
  "created_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_arrear_credits_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "hr_arrear_credits_employee_id_work_date_idx" ON "hr_arrear_credits"("employee_id","work_date");
CREATE INDEX IF NOT EXISTS "hr_arrear_credits_organization_id_idx" ON "hr_arrear_credits"("organization_id");

CREATE TABLE IF NOT EXISTS "hr_leave_month_entries" (
  "id" TEXT NOT NULL,
  "employee_id" TEXT NOT NULL,
  "fy_start" INTEGER NOT NULL,
  "month" INTEGER NOT NULL,
  "generated" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "utilised" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_leave_month_entries_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_leave_month_entries_employee_id_fy_start_month_key" ON "hr_leave_month_entries"("employee_id","fy_start","month");
CREATE INDEX IF NOT EXISTS "hr_leave_month_entries_organization_id_idx" ON "hr_leave_month_entries"("organization_id");

ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "arrearDays" DOUBLE PRECISION DEFAULT 0;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "arrearAdjusted" DOUBLE PRECISION DEFAULT 0;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "arrearBalance" DOUBLE PRECISION DEFAULT 0;
