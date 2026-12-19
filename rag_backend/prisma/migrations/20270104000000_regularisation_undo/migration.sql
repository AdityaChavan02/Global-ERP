-- HR can undo an approved attendance correction. The correction stays on record with who undid it and why. Safe to run twice.
ALTER TABLE hr_attendance_regularisations ADD COLUMN IF NOT EXISTS reversed_at timestamptz;
ALTER TABLE hr_attendance_regularisations ADD COLUMN IF NOT EXISTS reversed_by text;
ALTER TABLE hr_attendance_regularisations ADD COLUMN IF NOT EXISTS reverse_reason text;
