-- Recruitment is now tracked per role. Additive, guarded, idempotent.
-- Apply RLS_apply.sql after this.

CREATE TABLE IF NOT EXISTS "recruitment_roles" (
    "id"                TEXT NOT NULL,
    "title"             TEXT NOT NULL,
    "department"        TEXT,
    "headcount"         INTEGER NOT NULL DEFAULT 1,
    "status"            TEXT NOT NULL DEFAULT 'Open',
    "target_start_date" TEXT,
    "notes"             TEXT,
    "created_by"        TEXT NOT NULL,
    "created_at"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "recruitment_roles_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "recruitment_roles_status_idx" ON "recruitment_roles"("status");

ALTER TABLE "recruitment_candidates" ADD COLUMN IF NOT EXISTS "role_id" TEXT;
CREATE INDEX IF NOT EXISTS "recruitment_candidates_role_id_idx" ON "recruitment_candidates"("role_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'recruitment_candidates_role_id_fkey'
  ) THEN
    ALTER TABLE "recruitment_candidates"
      ADD CONSTRAINT "recruitment_candidates_role_id_fkey"
      FOREIGN KEY ("role_id") REFERENCES "recruitment_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- Backfill: one role per distinct (positionTitle, department) among existing
-- candidates, then link them. Runs once (guarded on an empty roles table).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "recruitment_roles") THEN
    INSERT INTO "recruitment_roles" (id, title, department, headcount, status, created_by, created_at, updated_at)
    SELECT gen_random_uuid(), d."positionTitle", d.department, 1, 'Open',
           COALESCE((SELECT c."createdBy" FROM "recruitment_candidates" c
                     WHERE c."positionTitle" = d."positionTitle"
                       AND c.department IS NOT DISTINCT FROM d.department
                     ORDER BY c."createdAt" LIMIT 1), 'SYSTEM'),
           now(), now()
    FROM (SELECT DISTINCT "positionTitle", department FROM "recruitment_candidates") d;

    UPDATE "recruitment_candidates" c
    SET "role_id" = r.id
    FROM "recruitment_roles" r
    WHERE c."role_id" IS NULL
      AND r.title = c."positionTitle"
      AND r.department IS NOT DISTINCT FROM c.department;
  END IF;
END $$;
