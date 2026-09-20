-- HR and Admin are separate departments.  Correct the legacy HR demo user
-- before the constraint is added, then keep future assignments valid at the
-- database layer as well as in application middleware.
INSERT INTO "Department" ("id", "name", "code", "created_at", "updated_at")
VALUES ('dept-hr', 'HR', 'HR', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO UPDATE
SET "name" = EXCLUDED."name", "code" = EXCLUDED."code", "updated_at" = CURRENT_TIMESTAMP;

UPDATE "User"
SET "department_id" = 'dept-hr'
WHERE "role" = 'HR' AND "department_id" IS DISTINCT FROM 'dept-hr';

UPDATE "User"
SET "department_id" = 'dept-admin'
WHERE "role" = 'ADMIN' AND "department_id" IS DISTINCT FROM 'dept-admin';

ALTER TABLE "User"
ADD CONSTRAINT "User_privileged_role_department_check"
CHECK (
  ("role" <> 'HR' OR "department_id" = 'dept-hr')
  AND ("role" <> 'ADMIN' OR "department_id" = 'dept-admin')
);
