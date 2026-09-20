-- New User rows default to JUNIOR instead of the legacy EMPLOYEE. Existing
-- rows are untouched; EMPLOYEE and JUNIOR behave identically in RLS/rbac.
-- (An optional cosmetic backfill, EMPLOYEE -> JUNIOR, is in
--  20260903090000_add_roles/backfill.sql -- applied by hand, not here.)

ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'JUNIOR';
