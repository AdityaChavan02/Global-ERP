ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "area_access" JSONB;
ALTER TYPE "RegularisationStatus" ADD VALUE IF NOT EXISTS 'FORWARDED';
ALTER TABLE "hr_attendance_regularisations" ADD COLUMN IF NOT EXISTS "hod_reason" TEXT;
ALTER TABLE "hr_attendance_regularisations" ADD COLUMN IF NOT EXISTS "forwarded_by" TEXT;
ALTER TABLE "hr_attendance_regularisations" ADD COLUMN IF NOT EXISTS "forwarded_at" TIMESTAMP(3);
ALTER TABLE "hr_attendance_regularisations" ADD COLUMN IF NOT EXISTS "raised_by" TEXT;
