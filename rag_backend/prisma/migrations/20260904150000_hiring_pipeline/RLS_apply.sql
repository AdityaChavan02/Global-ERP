-- Hiring pipeline RLS. Apply after migration.sql. psql -1 -v ON_ERROR_STOP=1 -f this.
-- rls.is_ceo() helper + agreements policies. Idempotent. Matches 00_helpers.sql / 02_employee.sql.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'agreements') THEN
    RAISE EXCEPTION 'Aborting: run migration.sql first (agreements missing)';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION rls.is_ceo() RETURNS boolean
  LANGUAGE sql STABLE AS
$$ SELECT EXISTS (SELECT 1 FROM "User" u WHERE u.employee_id = rls.empno() AND u.is_ceo = true) $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON "agreements" TO erp_app;

ALTER TABLE "agreements" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "agreements_select" ON "agreements";
CREATE POLICY "agreements_select" ON "agreements" FOR SELECT USING (rls.is_hr() OR rls.is_admin() OR rls.is_ceo());
DROP POLICY IF EXISTS "agreements_insert" ON "agreements";
CREATE POLICY "agreements_insert" ON "agreements" FOR INSERT WITH CHECK (rls.is_hr() OR rls.is_admin());
DROP POLICY IF EXISTS "agreements_update" ON "agreements";
CREATE POLICY "agreements_update" ON "agreements" FOR UPDATE USING (rls.is_hr() OR rls.is_admin() OR rls.is_ceo()) WITH CHECK (rls.is_hr() OR rls.is_admin() OR rls.is_ceo());
DROP POLICY IF EXISTS "agreements_delete" ON "agreements";
CREATE POLICY "agreements_delete" ON "agreements" FOR DELETE USING (rls.is_hr() OR rls.is_admin());
