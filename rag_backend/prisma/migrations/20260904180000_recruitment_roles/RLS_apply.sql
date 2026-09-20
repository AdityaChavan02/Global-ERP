-- recruitment_roles RLS: HR-department only, same as recruitment_candidates.
-- Apply after migration.sql. Idempotent. Mirrors generated/02_employee.sql.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'recruitment_roles') THEN
    RAISE EXCEPTION 'Aborting: run migration.sql first (recruitment_roles missing)';
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON "recruitment_roles" TO erp_app;

ALTER TABLE "recruitment_roles" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "recruitment_roles_select" ON "recruitment_roles";
CREATE POLICY "recruitment_roles_select" ON "recruitment_roles" FOR SELECT USING (rls.is_hr());
DROP POLICY IF EXISTS "recruitment_roles_insert" ON "recruitment_roles";
CREATE POLICY "recruitment_roles_insert" ON "recruitment_roles" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "recruitment_roles_update" ON "recruitment_roles";
CREATE POLICY "recruitment_roles_update" ON "recruitment_roles" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "recruitment_roles_delete" ON "recruitment_roles";
CREATE POLICY "recruitment_roles_delete" ON "recruitment_roles" FOR DELETE USING (rls.is_hr());
