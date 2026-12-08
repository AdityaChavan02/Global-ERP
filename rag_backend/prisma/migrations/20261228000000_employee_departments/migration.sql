-- A person can work in several departments. `department` stays as the main one; `departments` lists all of them.
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "departments" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
UPDATE "Employee" SET "departments" = ARRAY["department"] WHERE "department" IS NOT NULL AND btrim("department") <> '' AND cardinality("departments") = 0;
