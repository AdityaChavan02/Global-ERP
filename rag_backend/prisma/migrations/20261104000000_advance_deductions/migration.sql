-- Monthly salary advance recoveries, one row per employee per month. Additive.
CREATE TABLE IF NOT EXISTS "hr_advance_deductions" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "note" TEXT,
    "updated_by" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "organization_id" TEXT NOT NULL DEFAULT 'default-org',
    CONSTRAINT "hr_advance_deductions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "hr_advance_deductions_employee_id_month_key" ON "hr_advance_deductions"("employee_id", "month");
CREATE INDEX IF NOT EXISTS "hr_advance_deductions_organization_id_idx" ON "hr_advance_deductions"("organization_id");
