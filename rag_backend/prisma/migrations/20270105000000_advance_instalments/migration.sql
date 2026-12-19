-- How much is taken from the payslip this month (an instalment). Before this, ticking "deduct" took the whole amount given.
ALTER TABLE hr_advance_deductions ADD COLUMN IF NOT EXISTS deduct_amount DOUBLE PRECISION NOT NULL DEFAULT 0;
UPDATE hr_advance_deductions SET deduct_amount = amount WHERE deduct_from_payslip AND deduct_amount = 0;
