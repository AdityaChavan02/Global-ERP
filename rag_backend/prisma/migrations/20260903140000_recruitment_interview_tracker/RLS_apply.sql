-- =========================================================================
-- Recruitment / Interview Tracker -- RLS. Apply MANUALLY after migration.sql.
--   psql -1 -v ON_ERROR_STOP=1 -f this
--
-- HR-department only, exactly like OnboardingSubmission / OfferLetter:
-- rls.is_hr() for select and every write. Candidates and interviewers never
-- authenticate; they submit the emailed forms through
-- /api/public/recruitment-form/:token, which runs on the bypass client and
-- is not subject to RLS. Idempotent.
-- =========================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'recruitment_candidates') THEN
    RAISE EXCEPTION 'Aborting: run migration.sql first (recruitment_candidates missing)';
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON "recruitment_candidates" TO erp_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "interview_rounds" TO erp_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "recruitment_form_submissions" TO erp_app;

-- recruitment_candidates  [EMPLOYEE // recruitment pipeline; HR-only]
ALTER TABLE "recruitment_candidates" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "recruitment_candidates_select" ON "recruitment_candidates";
CREATE POLICY "recruitment_candidates_select" ON "recruitment_candidates" FOR SELECT USING (rls.is_hr());
DROP POLICY IF EXISTS "recruitment_candidates_insert" ON "recruitment_candidates";
CREATE POLICY "recruitment_candidates_insert" ON "recruitment_candidates" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "recruitment_candidates_update" ON "recruitment_candidates";
CREATE POLICY "recruitment_candidates_update" ON "recruitment_candidates" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "recruitment_candidates_delete" ON "recruitment_candidates";
CREATE POLICY "recruitment_candidates_delete" ON "recruitment_candidates" FOR DELETE USING (rls.is_hr());

-- interview_rounds  [EMPLOYEE // 3 interview rounds per candidate; HR-only]
ALTER TABLE "interview_rounds" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "interview_rounds_select" ON "interview_rounds";
CREATE POLICY "interview_rounds_select" ON "interview_rounds" FOR SELECT USING (rls.is_hr());
DROP POLICY IF EXISTS "interview_rounds_insert" ON "interview_rounds";
CREATE POLICY "interview_rounds_insert" ON "interview_rounds" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "interview_rounds_update" ON "interview_rounds";
CREATE POLICY "interview_rounds_update" ON "interview_rounds" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "interview_rounds_delete" ON "interview_rounds";
CREATE POLICY "interview_rounds_delete" ON "interview_rounds" FOR DELETE USING (rls.is_hr());

-- recruitment_form_submissions  [EMPLOYEE // emailed application / feedback links; public submit is bypass-client only]
ALTER TABLE "recruitment_form_submissions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "recruitment_form_submissions_select" ON "recruitment_form_submissions";
CREATE POLICY "recruitment_form_submissions_select" ON "recruitment_form_submissions" FOR SELECT USING (rls.is_hr());
DROP POLICY IF EXISTS "recruitment_form_submissions_insert" ON "recruitment_form_submissions";
CREATE POLICY "recruitment_form_submissions_insert" ON "recruitment_form_submissions" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "recruitment_form_submissions_update" ON "recruitment_form_submissions";
CREATE POLICY "recruitment_form_submissions_update" ON "recruitment_form_submissions" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "recruitment_form_submissions_delete" ON "recruitment_form_submissions";
CREATE POLICY "recruitment_form_submissions_delete" ON "recruitment_form_submissions" FOR DELETE USING (rls.is_hr());
