-- RLS for the biometric-attendance tables. Apply after migration.sql, as
-- the migration/superuser role, in one transaction (RUNBOOK section 5.4):
--   psql "$PROD_DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f RLS_apply.sql
--
-- Generated policy source: prisma/rls/generated/02_employee.sql
-- (hr_biometric_devices / hr_biometric_enrollments / hr_biometric_punches).
-- Idempotent (DROP POLICY IF EXISTS / CREATE POLICY).
--
-- Model:
--   hr_biometric_devices     - HR / Admin only (device registry config).
--   hr_biometric_enrollments - an employee sees their own enroll mapping;
--                              HR manages all.
--   hr_biometric_punches     - HR / Admin read only. The /iclock receiver
--                              writes these on the bypass client (the
--                              device cannot authenticate), so there is no
--                              write policy for the app role.

BEGIN;

-- hr_biometric_devices
ALTER TABLE "hr_biometric_devices" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_biometric_devices_select" ON "hr_biometric_devices";
CREATE POLICY "hr_biometric_devices_select" ON "hr_biometric_devices" FOR SELECT USING (rls.is_hr() OR rls.is_admin());
DROP POLICY IF EXISTS "hr_biometric_devices_insert" ON "hr_biometric_devices";
CREATE POLICY "hr_biometric_devices_insert" ON "hr_biometric_devices" FOR INSERT WITH CHECK (rls.is_hr() OR rls.is_admin());
DROP POLICY IF EXISTS "hr_biometric_devices_update" ON "hr_biometric_devices";
CREATE POLICY "hr_biometric_devices_update" ON "hr_biometric_devices" FOR UPDATE USING (rls.is_hr() OR rls.is_admin()) WITH CHECK (rls.is_hr() OR rls.is_admin());
DROP POLICY IF EXISTS "hr_biometric_devices_delete" ON "hr_biometric_devices";
CREATE POLICY "hr_biometric_devices_delete" ON "hr_biometric_devices" FOR DELETE USING (rls.is_hr() OR rls.is_admin());

-- hr_biometric_enrollments
ALTER TABLE "hr_biometric_enrollments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_biometric_enrollments_select" ON "hr_biometric_enrollments";
CREATE POLICY "hr_biometric_enrollments_select" ON "hr_biometric_enrollments" FOR SELECT USING (employee_id = rls.empno() OR rls.is_hr());
DROP POLICY IF EXISTS "hr_biometric_enrollments_insert" ON "hr_biometric_enrollments";
CREATE POLICY "hr_biometric_enrollments_insert" ON "hr_biometric_enrollments" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_biometric_enrollments_update" ON "hr_biometric_enrollments";
CREATE POLICY "hr_biometric_enrollments_update" ON "hr_biometric_enrollments" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_biometric_enrollments_delete" ON "hr_biometric_enrollments";
CREATE POLICY "hr_biometric_enrollments_delete" ON "hr_biometric_enrollments" FOR DELETE USING (rls.is_hr());

-- hr_biometric_punches (read-only for the app role)
ALTER TABLE "hr_biometric_punches" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_biometric_punches_select" ON "hr_biometric_punches";
CREATE POLICY "hr_biometric_punches_select" ON "hr_biometric_punches" FOR SELECT USING (rls.is_hr() OR rls.is_admin());

-- Grants (belt-and-braces; ALTER DEFAULT PRIVILEGES already covers new tables)
GRANT SELECT, INSERT, UPDATE, DELETE ON "hr_biometric_devices" TO erp_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "hr_biometric_enrollments" TO erp_app;
GRANT SELECT ON "hr_biometric_punches" TO erp_app;

COMMIT;
