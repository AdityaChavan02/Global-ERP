-- Salary decisions (new hire offer, revision, promotion): HOD and HR quotes, director approval, finance confirmation.
CREATE TABLE IF NOT EXISTS "hr_salary_proposals" (
  "id" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "employee_id" TEXT,
  "candidate_id" TEXT,
  "subject_name" TEXT NOT NULL,
  "department" TEXT,
  "designation_from" TEXT,
  "designation_to" TEXT,
  "previous_ctc" INTEGER,
  "hod_quote" INTEGER,
  "hr_quote" INTEGER,
  "verbal_note" TEXT,
  "effective_date" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "director_amount" INTEGER,
  "director_note" TEXT,
  "director_by" TEXT,
  "director_at" TIMESTAMP(3),
  "finance_amount" INTEGER,
  "finance_note" TEXT,
  "finance_by" TEXT,
  "finance_at" TIMESTAMP(3),
  "letter_no" TEXT,
  "created_by" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_salary_proposals_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "hr_salary_proposals_status_idx" ON "hr_salary_proposals"("status");
CREATE INDEX IF NOT EXISTS "hr_salary_proposals_employee_idx" ON "hr_salary_proposals"("employee_id");
CREATE INDEX IF NOT EXISTS "hr_salary_proposals_candidate_idx" ON "hr_salary_proposals"("candidate_id");

-- Candidates who turn the offer down: why, and what HR did about it.
CREATE TABLE IF NOT EXISTS "hr_offer_rescissions" (
  "id" TEXT NOT NULL,
  "candidate_id" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "note" TEXT,
  "follow_up" TEXT,
  "recorded_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_offer_rescissions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "hr_offer_rescissions_candidate_idx" ON "hr_offer_rescissions"("candidate_id");
