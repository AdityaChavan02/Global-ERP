ALTER TABLE "hr_advance_deductions" ADD COLUMN IF NOT EXISTS "deduct_from_payslip" BOOLEAN NOT NULL DEFAULT false;
