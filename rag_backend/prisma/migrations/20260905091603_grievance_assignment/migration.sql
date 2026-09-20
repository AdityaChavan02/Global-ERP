-- F7: Issue Management assignment. Additive only - a new enum value and a
-- new nullable column, both guarded to be safe to retry.
ALTER TYPE "GrievanceStatus" ADD VALUE IF NOT EXISTS 'ASSIGNED';

ALTER TABLE "hr_grievances" ADD COLUMN IF NOT EXISTS "assignee_empno" TEXT;

CREATE INDEX IF NOT EXISTS "hr_grievances_assignee_empno_idx" ON "hr_grievances"("assignee_empno");

DO $$ BEGIN
  ALTER TABLE "hr_grievances" ADD CONSTRAINT "hr_grievances_assignee_empno_fkey" FOREIGN KEY ("assignee_empno") REFERENCES "Employee"("EMPNO") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
