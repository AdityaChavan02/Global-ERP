-- #10b: an issue type + proof attachments on grievances. Two additive,
-- defaulted columns on an existing table - safe on a live DB. hr_grievances
-- already carries per-row RLS policies that cover every column, so no RLS
-- re-apply is needed.
--
--   psql "$PROD_DIRECT_URL" -v ON_ERROR_STOP=1 -f migration.sql

ALTER TABLE "hr_grievances" ADD COLUMN IF NOT EXISTS "category" text;
ALTER TABLE "hr_grievances" ADD COLUMN IF NOT EXISTS "attachment_urls" text[] NOT NULL DEFAULT '{}';
