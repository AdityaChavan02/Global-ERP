-- Biometric attendance hardening: review flags on folded records, device
-- clock-skew tracking. Additive columns on tables that already have RLS
-- enabled with policies, so no new deny-all landmine - RLS_apply.sql just
-- re-asserts grants (no-op if already present).
--
--   psql "$PROD_DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f migration.sql
--   psql "$PROD_DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f RLS_apply.sql

ALTER TABLE "hr_attendance_records" ADD COLUMN IF NOT EXISTS "needs_review" boolean NOT NULL DEFAULT false;
ALTER TABLE "hr_attendance_records" ADD COLUMN IF NOT EXISTS "review_reason" text;
ALTER TABLE "hr_attendance_records" ADD COLUMN IF NOT EXISTS "backfilled" boolean NOT NULL DEFAULT false;

ALTER TABLE "hr_biometric_devices" ADD COLUMN IF NOT EXISTS "clock_skew_seconds" integer;
ALTER TABLE "hr_biometric_devices" ADD COLUMN IF NOT EXISTS "clock_checked_at" timestamp(3) without time zone;
