-- Induction checklist, ID cards, uniform and safety-shoe records with manual daily compliance, yearly appraisal.
CREATE TABLE IF NOT EXISTS "hr_induction_template" (
  "id" TEXT NOT NULL, "title" TEXT NOT NULL, "owner" TEXT NOT NULL DEFAULT 'HR', "due_days" INTEGER NOT NULL DEFAULT 1, "sort" INTEGER NOT NULL DEFAULT 0,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org', CONSTRAINT "hr_induction_template_pkey" PRIMARY KEY ("id")
);
CREATE TABLE IF NOT EXISTS "hr_inductions" (
  "id" TEXT NOT NULL, "employee_id" TEXT NOT NULL, "start_date" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'IN_PROGRESS',
  "started_by" TEXT, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_inductions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_inductions_employee_key" ON "hr_inductions"("employee_id");
CREATE TABLE IF NOT EXISTS "hr_induction_tasks" (
  "id" TEXT NOT NULL, "induction_id" TEXT NOT NULL, "title" TEXT NOT NULL, "owner" TEXT NOT NULL, "due_date" TEXT,
  "done_at" TIMESTAMP(3), "done_by" TEXT, "remarks" TEXT, "sort" INTEGER NOT NULL DEFAULT 0, "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_induction_tasks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_induction_tasks_induction_fkey" FOREIGN KEY ("induction_id") REFERENCES "hr_inductions"("id") ON DELETE CASCADE
);
INSERT INTO "hr_induction_template" ("id","title","owner","due_days","sort") VALUES
 (gen_random_uuid()::text,'Welcome and introduction to the team','HOD',1,1),(gen_random_uuid()::text,'Company policies and code of conduct explained','HR',1,2),
 (gen_random_uuid()::text,'Workplace safety briefing and fire exits shown','HR',1,3),(gen_random_uuid()::text,'Uniform and safety shoes issued','HR',3,4),
 (gen_random_uuid()::text,'Biometric attendance enrolled','HR',1,5),(gen_random_uuid()::text,'Employee ID card issued','HR',7,6),
 (gen_random_uuid()::text,'Login and email created, tools shown','HR',2,7),(gen_random_uuid()::text,'Joining forms and documents complete','HR',7,8),
 (gen_random_uuid()::text,'Job role and first month goals explained','HOD',3,9),(gen_random_uuid()::text,'Work area and machine orientation','HOD',5,10),
 (gen_random_uuid()::text,'First-week check-in with HR','HR',7,11)
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS "hr_id_cards" (
  "id" TEXT NOT NULL, "employee_id" TEXT NOT NULL, "card_no" TEXT NOT NULL, "issued_on" TEXT NOT NULL, "valid_to" TEXT, "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "issued_by" TEXT, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_id_cards_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "hr_id_cards_employee_idx" ON "hr_id_cards"("employee_id");

CREATE TABLE IF NOT EXISTS "hr_issued_items" (
  "id" TEXT NOT NULL, "employee_id" TEXT NOT NULL, "item_type" TEXT NOT NULL, "item_name" TEXT NOT NULL, "size" TEXT, "quantity" INTEGER NOT NULL DEFAULT 1,
  "issued_on" TEXT NOT NULL, "replace_due_on" TEXT, "replaced_on" TEXT, "status" TEXT NOT NULL DEFAULT 'ISSUED', "remarks" TEXT, "issued_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_issued_items_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "hr_issued_items_employee_idx" ON "hr_issued_items"("employee_id");
CREATE TABLE IF NOT EXISTS "hr_compliance_log" (
  "id" TEXT NOT NULL, "employee_id" TEXT NOT NULL, "log_date" TEXT NOT NULL, "item_type" TEXT NOT NULL, "remarks" TEXT, "logged_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_compliance_log_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_compliance_log_unique" ON "hr_compliance_log"("employee_id","log_date","item_type");

CREATE TABLE IF NOT EXISTS "hr_review_cycles" (
  "id" TEXT NOT NULL, "name" TEXT NOT NULL, "fy" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'OPEN', "created_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_review_cycles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_review_cycles_fy_key" ON "hr_review_cycles"("organization_id","fy");
CREATE TABLE IF NOT EXISTS "hr_appraisals" (
  "id" TEXT NOT NULL, "cycle_id" TEXT NOT NULL, "employee_id" TEXT NOT NULL, "department" TEXT, "status" TEXT NOT NULL DEFAULT 'SELF',
  "self_text" TEXT, "self_at" TIMESTAMP(3),
  "hod_rating" INTEGER, "hod_comment" TEXT, "hod_by" TEXT, "hod_at" TIMESTAMP(3),
  "hr_rating" INTEGER, "hr_comment" TEXT, "hr_by" TEXT, "hr_at" TIMESTAMP(3),
  "fin_rating" INTEGER, "fin_comment" TEXT, "fin_by" TEXT, "fin_at" TIMESTAMP(3),
  "strengths" TEXT, "improvements" TEXT, "improvement_plan" TEXT,
  "director_rating" INTEGER, "director_note" TEXT, "director_by" TEXT, "director_at" TIMESTAMP(3),
  "snapshot" JSONB, "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_appraisals_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_appraisals_cycle_fkey" FOREIGN KEY ("cycle_id") REFERENCES "hr_review_cycles"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_appraisals_cycle_emp_key" ON "hr_appraisals"("cycle_id","employee_id");
CREATE INDEX IF NOT EXISTS "hr_appraisals_emp_idx" ON "hr_appraisals"("employee_id");
