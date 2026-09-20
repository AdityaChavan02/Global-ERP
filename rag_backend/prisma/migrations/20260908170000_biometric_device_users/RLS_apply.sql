-- RLS for hr_biometric_device_users. Apply immediately after migration.sql,
-- as the migration/superuser role, in one transaction (RUNBOOK section 5.4):
--   psql "$PROD_DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f RLS_apply.sql
--
-- Model: HR / Admin read only. The /iclock receiver writes this on the
-- bypass client (the device cannot authenticate), so the app role gets no
-- write policy. Mirrors hr_biometric_punches.
-- Idempotent (DROP POLICY IF EXISTS / CREATE POLICY).

BEGIN;

ALTER TABLE "hr_biometric_device_users" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_biometric_device_users_select" ON "hr_biometric_device_users";
CREATE POLICY "hr_biometric_device_users_select" ON "hr_biometric_device_users" FOR SELECT USING (rls.is_hr() OR rls.is_admin());

GRANT SELECT ON "hr_biometric_device_users" TO erp_app;

COMMIT;
