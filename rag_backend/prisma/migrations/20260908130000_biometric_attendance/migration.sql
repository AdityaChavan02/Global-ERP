-- Biometric attendance ingestion (eSSL / ZKTeco ADMS push).
--
-- Adds three tables and two nullable/defaulted columns on
-- hr_attendance_records. Additive and guarded per RUNBOOK section 5.1;
-- RLS policies + grants are in RLS_apply.sql.
--
--   psql "$PROD_DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f migration.sql
--   psql "$PROD_DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f RLS_apply.sql

-- ── hr_attendance_records: provenance columns ───────────────────────────
ALTER TABLE "hr_attendance_records" ADD COLUMN IF NOT EXISTS "source" text NOT NULL DEFAULT 'manual';
ALTER TABLE "hr_attendance_records" ADD COLUMN IF NOT EXISTS "device_synced_at" timestamp(3) without time zone;

-- ── hr_biometric_devices ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "hr_biometric_devices" (
    "id" text NOT NULL,
    "serial_number" text NOT NULL,
    "name" text NOT NULL,
    "location" text,
    "last_seen_at" timestamp(3) without time zone,
    "is_active" boolean NOT NULL DEFAULT true,
    "created_by" text,
    "created_at" timestamp(3) without time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" timestamp(3) without time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_biometric_devices_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_biometric_devices_serial_number_key" ON "hr_biometric_devices" ("serial_number");

-- ── hr_biometric_enrollments (enroll number -> employee) ────────────────
CREATE TABLE IF NOT EXISTS "hr_biometric_enrollments" (
    "id" text NOT NULL,
    "device_serial" text NOT NULL DEFAULT '',
    "device_user_id" text NOT NULL,
    "employee_id" text NOT NULL,
    "is_active" boolean NOT NULL DEFAULT true,
    "created_by" text,
    "created_at" timestamp(3) without time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" timestamp(3) without time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_biometric_enrollments_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_biometric_enrollments_device_serial_device_user_id_key" ON "hr_biometric_enrollments" ("device_serial", "device_user_id");
CREATE INDEX IF NOT EXISTS "hr_biometric_enrollments_employee_id_idx" ON "hr_biometric_enrollments" ("employee_id");

-- ── hr_biometric_punches (raw event log) ───────────────────────────────
CREATE TABLE IF NOT EXISTS "hr_biometric_punches" (
    "id" text NOT NULL,
    "device_serial" text NOT NULL,
    "device_user_id" text NOT NULL,
    "punch_at" timestamp(3) without time zone NOT NULL,
    "device_status" text,
    "verify_mode" text,
    "employee_id" text,
    "raw_line" text NOT NULL,
    "processed_at" timestamp(3) without time zone,
    "created_at" timestamp(3) without time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_biometric_punches_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_biometric_punches_device_serial_device_user_id_punch_at_key" ON "hr_biometric_punches" ("device_serial", "device_user_id", "punch_at");
CREATE INDEX IF NOT EXISTS "hr_biometric_punches_employee_id_punch_at_idx" ON "hr_biometric_punches" ("employee_id", "punch_at");
CREATE INDEX IF NOT EXISTS "hr_biometric_punches_processed_at_idx" ON "hr_biometric_punches" ("processed_at");

-- ── Foreign keys (guarded: ADD CONSTRAINT has no IF NOT EXISTS) ─────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'hr_biometric_enrollments_employee_id_fkey') THEN
    ALTER TABLE "hr_biometric_enrollments"
      ADD CONSTRAINT "hr_biometric_enrollments_employee_id_fkey"
      FOREIGN KEY ("employee_id") REFERENCES "Employee"("EMPNO") ON UPDATE CASCADE ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'hr_biometric_punches_employee_id_fkey') THEN
    ALTER TABLE "hr_biometric_punches"
      ADD CONSTRAINT "hr_biometric_punches_employee_id_fkey"
      FOREIGN KEY ("employee_id") REFERENCES "Employee"("EMPNO") ON UPDATE CASCADE ON DELETE SET NULL;
  END IF;
END
$$;
