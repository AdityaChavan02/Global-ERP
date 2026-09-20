-- #6b: a free-choice "reason for upload" on an employee's self-service
-- document. One additive nullable column - safe on a live DB.
-- hr_employee_documents already carries per-row RLS covering every column.
--
--   psql "$PROD_DIRECT_URL" -v ON_ERROR_STOP=1 -f migration.sql

ALTER TABLE "hr_employee_documents" ADD COLUMN IF NOT EXISTS "reason" text;
