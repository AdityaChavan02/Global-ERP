-- A payslip shows the full monthly earnings, with loss of pay as a deduction. The full amounts and the LOP amount are kept on the payslip.
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "fullBasic" DOUBLE PRECISION;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "fullHra" DOUBLE PRECISION;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "fullConveyance" DOUBLE PRECISION;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "fullMedical" DOUBLE PRECISION;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "fullFlexi" DOUBLE PRECISION;
ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "lopAmount" DOUBLE PRECISION;
