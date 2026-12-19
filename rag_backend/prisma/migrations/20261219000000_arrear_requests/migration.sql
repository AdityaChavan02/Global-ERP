-- Work done on a weekly off, asked for by the person and approved before it counts. Safe to run twice.
CREATE TABLE IF NOT EXISTS "hr_arrear_requests" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "employee_id" TEXT NOT NULL,
  "work_date" TEXT NOT NULL,
  "time_in" TEXT NOT NULL,
  "time_out" TEXT NOT NULL,
  "days" DOUBLE PRECISION NOT NULL,
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "head_empno" TEXT,
  "head_remark" TEXT,
  "decided_by" TEXT,
  "remark" TEXT,
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  UNIQUE ("employee_id", "work_date")
);
ALTER TABLE "hr_arrear_requests" ENABLE ROW LEVEL SECURITY;
