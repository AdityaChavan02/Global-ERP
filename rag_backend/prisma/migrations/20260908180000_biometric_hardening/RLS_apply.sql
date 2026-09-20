-- Only additive columns on hr_attendance_records / hr_biometric_devices,
-- both of which already have RLS enabled with policies. Nothing to add;
-- re-assert the app-role grants so a fresh column is covered. Idempotent.
--
--   psql "$PROD_DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f RLS_apply.sql

BEGIN;

GRANT SELECT, INSERT, UPDATE, DELETE ON "hr_attendance_records" TO erp_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "hr_biometric_devices" TO erp_app;

COMMIT;
