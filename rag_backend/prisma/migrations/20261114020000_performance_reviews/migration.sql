CREATE TABLE IF NOT EXISTS "hr_performance_reviews" (
  "id" TEXT NOT NULL,
  "employee_id" TEXT NOT NULL,
  "reviewer_empno" TEXT NOT NULL,
  "period" TEXT NOT NULL,
  "quality" INTEGER NOT NULL,
  "ownership" INTEGER NOT NULL,
  "teamwork" INTEGER NOT NULL,
  "initiative" INTEGER NOT NULL,
  "comment" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_performance_reviews_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_performance_reviews_employee_id_period_reviewer_empno_key" ON "hr_performance_reviews"("employee_id","period","reviewer_empno");
CREATE INDEX IF NOT EXISTS "hr_performance_reviews_employee_id_period_idx" ON "hr_performance_reviews"("employee_id","period");
CREATE INDEX IF NOT EXISTS "hr_performance_reviews_organization_id_idx" ON "hr_performance_reviews"("organization_id");
