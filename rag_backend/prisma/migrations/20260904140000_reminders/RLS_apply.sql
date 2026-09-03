-- reminders RLS. Apply after migration.sql. psql -1 -v ON_ERROR_STOP=1 -f this.
-- Strictly owner-only (not even HR). Idempotent. Matches 02_employee.sql.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'reminders') THEN
    RAISE EXCEPTION 'Aborting: run migration.sql first (reminders missing)';
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON "reminders" TO erp_app;

ALTER TABLE "reminders" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "reminders_select" ON "reminders";
CREATE POLICY "reminders_select" ON "reminders" FOR SELECT USING (owner_empno = rls.empno());
DROP POLICY IF EXISTS "reminders_insert" ON "reminders";
CREATE POLICY "reminders_insert" ON "reminders" FOR INSERT WITH CHECK (owner_empno = rls.empno());
DROP POLICY IF EXISTS "reminders_update" ON "reminders";
CREATE POLICY "reminders_update" ON "reminders" FOR UPDATE USING (owner_empno = rls.empno()) WITH CHECK (owner_empno = rls.empno());
DROP POLICY IF EXISTS "reminders_delete" ON "reminders";
CREATE POLICY "reminders_delete" ON "reminders" FOR DELETE USING (owner_empno = rls.empno());
