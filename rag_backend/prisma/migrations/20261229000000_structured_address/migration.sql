-- Addresses entered in parts (line, city, state, pin code); the joined text stays in presentAddress / permanentAddress.
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "presentAddressLine" TEXT;
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "presentCity" TEXT;
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "presentState" TEXT;
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "presentPincode" TEXT;
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "permanentAddressLine" TEXT;
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "permanentCity" TEXT;
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "permanentState" TEXT;
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "permanentPincode" TEXT;
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "permanentSameAsPresent" BOOLEAN NOT NULL DEFAULT false;
