-- ═══════════════════════════════════════════════════════════════════════════
-- PMG project department-scope — schema.
--
-- ADDITIVE ONLY. One new table, no DROP, no type change, no rewrite of any
-- existing row. Safe to run on a live prod database.
--
-- pmg_project_department_scope: which design sub-departments a project is
-- "in scope" for. PMG sets this at project creation (all five checked by
-- default) and can edit it afterwards. A row present = that department sees
-- and works the project's design records. No row = out of scope.
--
-- The backfill at the bottom inserts all five departments for every project
-- that exists today, so behaviour is unchanged until PMG unchecks something.
--
-- RLS policy changes that make this table actually gate visibility are
-- applied SEPARATELY from RLS_apply.sql in this same folder (see RLS.md) --
-- NOT by `prisma migrate deploy`.
-- ═══════════════════════════════════════════════════════════════════════════

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'pmg_projects') THEN
    RAISE EXCEPTION 'Aborting: pmg_projects missing — run the project-graph migration first';
  END IF;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "pmg_project_department_scope" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "sub_disciplines" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pmg_project_department_scope_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "pmg_project_department_scope_project_id_idx"
    ON "pmg_project_department_scope"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "pmg_project_department_scope_project_id_department_key"
    ON "pmg_project_department_scope"("project_id", "department");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'pmg_project_department_scope_project_id_fkey'
  ) THEN
    ALTER TABLE "pmg_project_department_scope"
      ADD CONSTRAINT "pmg_project_department_scope_project_id_fkey"
      FOREIGN KEY ("project_id") REFERENCES "pmg_projects"("projectId")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Backfill: every project that exists today is fully in scope for all five
-- design departments (empty sub_disciplines = every Mechanical band). This
-- keeps current visibility identical until PMG unchecks a department.
INSERT INTO "pmg_project_department_scope"
    ("id", "project_id", "department", "sub_disciplines", "created_by", "created_at", "updated_at")
SELECT
    gen_random_uuid()::text,
    p."projectId",
    d.dept,
    ARRAY[]::TEXT[],
    'backfill',
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "pmg_projects" p
CROSS JOIN (VALUES ('Architecture'), ('Structural'), ('Mechanical'), ('Electrical'), ('PHE&FF')) AS d(dept)
ON CONFLICT ("project_id", "department") DO NOTHING;
