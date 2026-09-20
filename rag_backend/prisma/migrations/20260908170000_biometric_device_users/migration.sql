-- Biometric device user roster (eSSL / ZKTeco ADMS USERINFO push).
--
-- One additive table. Guarded per RUNBOOK section 5.1; RLS policies +
-- grants are in RLS_apply.sql and MUST run immediately after this on prod
-- (the ensure_rls event trigger enables deny-all RLS on the new table).
--
--   psql "$PROD_DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f migration.sql
--   psql "$PROD_DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f RLS_apply.sql

CREATE TABLE IF NOT EXISTS "hr_biometric_device_users" (
    "id" text NOT NULL,
    "device_serial" text NOT NULL,
    "device_user_id" text NOT NULL,
    "name" text,
    "privilege" text,
    "card_no" text,
    "raw_line" text NOT NULL,
    "first_seen_at" timestamp(3) without time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" timestamp(3) without time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_biometric_device_users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_biometric_device_users_device_serial_device_user_id_key"
    ON "hr_biometric_device_users" ("device_serial", "device_user_id");
CREATE INDEX IF NOT EXISTS "hr_biometric_device_users_device_user_id_idx"
    ON "hr_biometric_device_users" ("device_user_id");
