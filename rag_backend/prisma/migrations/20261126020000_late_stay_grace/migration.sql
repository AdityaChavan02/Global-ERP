-- A person who stays late asks HR for grace; if approved, the next day's late mark and short-day cut are relaxed by the hours stayed.
CREATE TABLE IF NOT EXISTS "hr_late_stay_grace" (
  "id" TEXT NOT NULL,
  "employee_id" TEXT NOT NULL,
  "work_date" TEXT NOT NULL,
  "applies_on" TEXT NOT NULL,
  "stayed_minutes" INTEGER NOT NULL,
  "grace_minutes" INTEGER NOT NULL DEFAULT 0,
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "decided_by" TEXT,
  "decided_at" TIMESTAMP(3),
  "decision_note" TEXT,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_late_stay_grace_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_late_stay_grace_emp_date_key" ON "hr_late_stay_grace"("employee_id","work_date");
CREATE INDEX IF NOT EXISTS "hr_late_stay_grace_status_idx" ON "hr_late_stay_grace"("status");
