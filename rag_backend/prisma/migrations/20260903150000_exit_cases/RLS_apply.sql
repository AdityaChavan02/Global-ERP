-- Exit case RLS. Apply after migration.sql. psql -1 -v ON_ERROR_STOP=1 -f this.
-- HR-department only, matching ExitClearance / ExitFeedback. Idempotent.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'exit_cases') THEN
    RAISE EXCEPTION 'Aborting: run migration.sql first (exit_cases missing)';
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON "exit_cases" TO erp_app;

ALTER TABLE "exit_cases" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "exit_cases_select" ON "exit_cases";
CREATE POLICY "exit_cases_select" ON "exit_cases" FOR SELECT USING (rls.is_hr());
DROP POLICY IF EXISTS "exit_cases_insert" ON "exit_cases";
CREATE POLICY "exit_cases_insert" ON "exit_cases" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "exit_cases_update" ON "exit_cases";
CREATE POLICY "exit_cases_update" ON "exit_cases" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "exit_cases_delete" ON "exit_cases";
CREATE POLICY "exit_cases_delete" ON "exit_cases" FOR DELETE USING (rls.is_hr());
