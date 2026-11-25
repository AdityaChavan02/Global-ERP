-- Closing the HR requirement gaps: JD file on a requisition, apprentice type, who recorded an offer withdrawal.
ALTER TABLE "hr_manpower_requisitions" ADD COLUMN IF NOT EXISTS "jd_file_url" TEXT;
ALTER TABLE "hr_manpower_requisitions" ADD COLUMN IF NOT EXISTS "jd_file_name" TEXT;
ALTER TABLE "hr_offer_rescissions" ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'HR';
ALTER TYPE "EmploymentType" ADD VALUE IF NOT EXISTS 'APPRENTICE';
