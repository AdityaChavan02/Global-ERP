-- Role details and tentative pay range, sent to a candidate for acceptance before the application form.
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "work_mode" TEXT;
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "work_location" TEXT;
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "working_hours" TEXT;
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "ctc_min" INTEGER;
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "ctc_max" INTEGER;
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "role_summary" TEXT;
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "responsibilities" TEXT;
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "requirements" TEXT;
ALTER TABLE "recruitment_candidates" ADD COLUMN IF NOT EXISTS "brief_token" TEXT;
ALTER TABLE "recruitment_candidates" ADD COLUMN IF NOT EXISTS "brief_sent_at" TIMESTAMP(3);
ALTER TABLE "recruitment_candidates" ADD COLUMN IF NOT EXISTS "brief_accepted_at" TIMESTAMP(3);
ALTER TABLE "recruitment_candidates" ADD COLUMN IF NOT EXISTS "brief_declined_at" TIMESTAMP(3);
CREATE UNIQUE INDEX IF NOT EXISTS "recruitment_candidates_brief_token_key" ON "recruitment_candidates"("brief_token");
