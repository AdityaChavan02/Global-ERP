-- Account credential lifecycle: HR "send login details", a real
-- forgot-password flow (replacing the frontend mock), first-login forced
-- password change, and a System Admin role that can force a reset and read
-- the access-event log - never see a password, hashes are one-way.
--
-- Also the four bank/UAN columns the real employee-master import needs;
-- Employee had nowhere to put them before this.
--
--   psql "$PROD_DIRECT_URL" -v ON_ERROR_STOP=1 -f migration.sql

ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "bankName" TEXT;
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "bankAccountNumber" TEXT;
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "bankIfscCode" TEXT;
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "uanNumber" TEXT;

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "must_change_password" BOOLEAN NOT NULL DEFAULT false;

ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'SYSTEM_ADMIN';

CREATE TABLE IF NOT EXISTS "account_access_events" (
    "id"                  TEXT NOT NULL,
    "user_id"             INTEGER NOT NULL,
    "type"                TEXT NOT NULL,
    "sent_to_email"       TEXT NOT NULL,
    "code_hash"           TEXT,
    "code_expires_at"     TIMESTAMP(3),
    "initiated_by_empno"  TEXT,
    "created_at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at"        TIMESTAMP(3),
    CONSTRAINT "account_access_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "account_access_events_user_id_idx" ON "account_access_events"("user_id");
CREATE INDEX IF NOT EXISTS "account_access_events_type_idx" ON "account_access_events"("type");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'account_access_events_user_id_fkey'
  ) THEN
    ALTER TABLE "account_access_events"
      ADD CONSTRAINT "account_access_events_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
