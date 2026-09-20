-- Where an employee actually works: Office (eSSL-trackable), Onsite (a
-- project site) or Remote. Attendance overview + the HR filter need this -
-- Onsite/Remote people never punch the office device, so a blank "Not
-- Punched In" does not mean absent for them the way it does for Office.
--
--   psql "$PROD_DIRECT_URL" -v ON_ERROR_STOP=1 -f migration.sql

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'WorkMode') THEN
    CREATE TYPE "WorkMode" AS ENUM ('OFFICE', 'ONSITE', 'REMOTE');
  END IF;
END $$;

ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "workMode" "WorkMode" NOT NULL DEFAULT 'OFFICE';
