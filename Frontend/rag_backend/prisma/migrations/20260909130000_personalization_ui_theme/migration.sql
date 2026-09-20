-- Full product themes: remember the account's chosen UI theme id so it
-- follows the user across devices. Additive, defaulted column - safe on a
-- live DB. Personalization already carries per-user RLS policies that cover
-- every column, so no RLS re-apply is needed.
--
--   psql "$PROD_DIRECT_URL" -v ON_ERROR_STOP=1 -f migration.sql

ALTER TABLE "Personalization" ADD COLUMN IF NOT EXISTS "ui_theme" text NOT NULL DEFAULT 'globalerp';
