-- Letter numbering: one counter per series and financial year, and a register of every letter issued.
CREATE TABLE IF NOT EXISTS "hr_letter_counters" (
  "series" TEXT NOT NULL,
  "fy" TEXT NOT NULL,
  "last_seq" INTEGER NOT NULL DEFAULT 0,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_letter_counters_pkey" PRIMARY KEY ("organization_id","series","fy")
);
CREATE TABLE IF NOT EXISTS "hr_letters" (
  "id" TEXT NOT NULL,
  "letter_no" TEXT NOT NULL,
  "series" TEXT NOT NULL,
  "subject_name" TEXT,
  "employee_id" TEXT,
  "candidate_id" TEXT,
  "issued_by" TEXT,
  "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "details" JSONB,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_letters_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_letters_letter_no_key" ON "hr_letters"("organization_id","letter_no");
CREATE INDEX IF NOT EXISTS "hr_letters_series_idx" ON "hr_letters"("series");

-- Manpower requisition: raised by a department head, approved by HR, viewed by the director; approval opens a recruitment role.
CREATE TABLE IF NOT EXISTS "hr_manpower_requisitions" (
  "id" TEXT NOT NULL,
  "req_no" TEXT NOT NULL,
  "department" TEXT NOT NULL,
  "designation" TEXT NOT NULL,
  "vacancies" INTEGER NOT NULL DEFAULT 1,
  "reason" TEXT NOT NULL,
  "reason_detail" TEXT,
  "hiring_type" TEXT,
  "qualification" TEXT,
  "experience" TEXT,
  "role_summary" TEXT,
  "responsibilities" TEXT,
  "requirements" TEXT,
  "work_mode" TEXT,
  "required_by" TEXT,
  "salary_min" INTEGER,
  "salary_max" INTEGER,
  "status" TEXT NOT NULL DEFAULT 'PENDING_HR',
  "raised_by" TEXT NOT NULL,
  "raised_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "decided_by" TEXT,
  "decided_at" TIMESTAMP(3),
  "decision_note" TEXT,
  "role_id" TEXT,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_manpower_requisitions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_manpower_requisitions_req_no_key" ON "hr_manpower_requisitions"("organization_id","req_no");
CREATE INDEX IF NOT EXISTS "hr_manpower_requisitions_status_idx" ON "hr_manpower_requisitions"("status");
CREATE INDEX IF NOT EXISTS "hr_manpower_requisitions_dept_idx" ON "hr_manpower_requisitions"("department");
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "requisition_id" TEXT;
