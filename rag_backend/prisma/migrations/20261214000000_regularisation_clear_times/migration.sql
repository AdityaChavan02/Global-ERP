-- A correction can now remove a punch time as well as change it. Safe to run twice.
ALTER TABLE "hr_attendance_regularisations" ADD COLUMN IF NOT EXISTS "clear_punch_in" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "hr_attendance_regularisations" ADD COLUMN IF NOT EXISTS "clear_punch_out" BOOLEAN NOT NULL DEFAULT false;
