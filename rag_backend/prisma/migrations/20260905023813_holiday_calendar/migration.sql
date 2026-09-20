-- F10/F3.6: the company holiday calendar. Additive - new type, new table.
DO $$ BEGIN
  CREATE TYPE "HolidayType" AS ENUM ('GOVT', 'OPTIONAL', 'COMPANY');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "hr_holidays" (
  "id" TEXT NOT NULL,
  "date" TIMESTAMP(3) NOT NULL,
  "name" TEXT NOT NULL,
  "type" "HolidayType" NOT NULL,
  "created_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "hr_holidays_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "hr_holidays_date_name_key" ON "hr_holidays" ("date", "name");
CREATE INDEX IF NOT EXISTS "hr_holidays_date_idx" ON "hr_holidays" ("date");
