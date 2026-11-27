-- A person can hold several packs (HR, Finance, Admin) on top of their role.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "access_packs" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
