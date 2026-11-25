-- Training: skills, trainings (internal and external, with cost), who is assigned, attendance, certificates, feedback.
CREATE TABLE IF NOT EXISTS "hr_skills" (
  "id" TEXT NOT NULL, "name" TEXT NOT NULL, "category" TEXT, "created_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_skills_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_skills_name_key" ON "hr_skills"("organization_id", lower("name"));
CREATE TABLE IF NOT EXISTS "hr_trainings" (
  "id" TEXT NOT NULL, "title" TEXT NOT NULL, "kind" TEXT NOT NULL DEFAULT 'INTERNAL', "description" TEXT,
  "trainer" TEXT, "vendor" TEXT, "link" TEXT, "venue" TEXT, "cost" INTEGER, "cost_note" TEXT,
  "start_date" TEXT, "end_date" TEXT, "duration_hours" DOUBLE PRECISION, "status" TEXT NOT NULL DEFAULT 'PLANNED',
  "skill_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], "plan_year" TEXT, "created_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_trainings_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "hr_trainings_status_idx" ON "hr_trainings"("status");
CREATE TABLE IF NOT EXISTS "hr_training_assignments" (
  "id" TEXT NOT NULL, "training_id" TEXT NOT NULL, "employee_id" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'ASSIGNED',
  "assigned_by" TEXT, "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "completed_at" TIMESTAMP(3),
  "score" DOUBLE PRECISION, "certificate_no" TEXT, "feedback_rating" INTEGER, "feedback_comment" TEXT,
  "effectiveness_note" TEXT, "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_training_assignments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_training_assignments_training_fkey" FOREIGN KEY ("training_id") REFERENCES "hr_trainings"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_training_assignments_unique" ON "hr_training_assignments"("training_id","employee_id");
CREATE INDEX IF NOT EXISTS "hr_training_assignments_emp_idx" ON "hr_training_assignments"("employee_id");
CREATE TABLE IF NOT EXISTS "hr_employee_skills" (
  "employee_id" TEXT NOT NULL, "skill_id" TEXT NOT NULL, "required_level" INTEGER NOT NULL DEFAULT 0, "current_level" INTEGER NOT NULL DEFAULT 0,
  "rated_by" TEXT, "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_employee_skills_pkey" PRIMARY KEY ("organization_id","employee_id","skill_id")
);
INSERT INTO "hr_skills" ("id","name","category") VALUES
 (gen_random_uuid()::text,'Reading engineering drawings','Technical'),(gen_random_uuid()::text,'CNC operation','Technical'),(gen_random_uuid()::text,'G-code programming','Technical'),
 (gen_random_uuid()::text,'Laser cutting machine operation','Technical'),(gen_random_uuid()::text,'Welding','Technical'),(gen_random_uuid()::text,'Quality inspection and measurement','Quality'),
 (gen_random_uuid()::text,'Workplace safety','Safety'),(gen_random_uuid()::text,'Fire safety','Safety'),(gen_random_uuid()::text,'5S and housekeeping','Safety'),
 (gen_random_uuid()::text,'MS Excel','Office'),(gen_random_uuid()::text,'ERP and data entry','Office'),(gen_random_uuid()::text,'Communication','Soft skill'),
 (gen_random_uuid()::text,'Teamwork','Soft skill'),(gen_random_uuid()::text,'Time management','Soft skill'),(gen_random_uuid()::text,'Leadership','Soft skill')
ON CONFLICT DO NOTHING;
