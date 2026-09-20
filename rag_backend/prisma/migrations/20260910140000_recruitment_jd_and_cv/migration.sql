-- Recruitment: "request a JD from a person" + candidate CV on the application.
--
-- 1. A role can be opened with its JD still pending: HR asks a named person
--    (an employee) for the job description. The role sits at status
--    'JD Pending' until that person uploads the JD file, at which point it
--    auto-flips to 'Open' and HR can start adding candidates.
-- 2. The interview application form now carries the candidate's CV. When the
--    candidate submits, the file URL lands on the candidate row and the JD
--    requester is asked to review the application.
--
-- All columns additive + nullable. recruitment_roles / recruitment_candidates
-- already carry FOR-ALL rls.is_hr() policies that cover every column; the
-- requester-facing endpoints run on the bypass client with an ownership WHERE
-- clause (same model as the public token forms), so no RLS re-apply is needed.
--
--   psql "$PROD_DIRECT_URL" -v ON_ERROR_STOP=1 -f migration.sql

ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "jd_requested_from" TEXT;
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "jd_requested_from_name" TEXT;
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "jd_request_note" TEXT;
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "jd_requested_at" TIMESTAMP(3);
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "jd_file_url" TEXT;
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "jd_file_name" TEXT;
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "jd_submitted_at" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "recruitment_roles_jd_requested_from_idx"
  ON "recruitment_roles" ("jd_requested_from");

ALTER TABLE "recruitment_candidates" ADD COLUMN IF NOT EXISTS "cvUrl" TEXT;
ALTER TABLE "recruitment_candidates" ADD COLUMN IF NOT EXISTS "cvFileName" TEXT;
ALTER TABLE "recruitment_candidates" ADD COLUMN IF NOT EXISTS "applicationDecision" TEXT;
ALTER TABLE "recruitment_candidates" ADD COLUMN IF NOT EXISTS "applicationDecisionBy" TEXT;
ALTER TABLE "recruitment_candidates" ADD COLUMN IF NOT EXISTS "applicationDecisionNote" TEXT;
ALTER TABLE "recruitment_candidates" ADD COLUMN IF NOT EXISTS "applicationDecisionAt" TIMESTAMP(3);
