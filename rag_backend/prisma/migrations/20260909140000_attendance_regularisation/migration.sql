-- #7b: attendance regularisation requests. Brand-new table + enum only, no
-- ALTER of any existing object - fully additive and safe on a live DB.
-- FK is declared inline so the whole file is retryable via IF NOT EXISTS.
--
--   psql "$PROD_DIRECT_URL" -v ON_ERROR_STOP=1 -f migration.sql
--   psql "$PROD_DIRECT_URL" -v ON_ERROR_STOP=1 -f RLS_apply.sql

DO $$ BEGIN
  CREATE TYPE "RegularisationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "hr_attendance_regularisations" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "requested_punch_in" TIMESTAMP(3),
    "requested_punch_out" TIMESTAMP(3),
    "note" TEXT NOT NULL,
    "status" "RegularisationStatus" NOT NULL DEFAULT 'PENDING',
    "approver_empno" TEXT,
    "decided_at" TIMESTAMP(3),
    "decision_remark" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hr_attendance_regularisations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "hr_attendance_regularisations_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("EMPNO") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "hr_attendance_regularisations_employee_id_date_idx" ON "hr_attendance_regularisations"("employee_id", "date");
CREATE INDEX IF NOT EXISTS "hr_attendance_regularisations_approver_empno_status_idx" ON "hr_attendance_regularisations"("approver_empno", "status");
