-- Add the onboarding role set. HR and ADMIN already exist; EMPLOYEE stays
-- valid (existing rows) and is treated exactly like JUNIOR everywhere
-- (RLS + rbac), it is just not offered in the onboarding UI.
--
-- ALTER TYPE ... ADD VALUE cannot be used in the same transaction that
-- adds it, so the default change lives in the next migration.
-- IF NOT EXISTS makes each statement idempotent (Postgres 12+).

ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'JUNIOR';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'TEAM_LEADER';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'SENIOR_MANAGER';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'MANAGEMENT';
