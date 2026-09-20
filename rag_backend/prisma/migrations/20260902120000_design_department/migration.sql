-- ═══════════════════════════════════════════════════════════════════════════
-- Design Department module — schema.
--
-- ADDITIVE ONLY. Every column is nullable or defaulted; no DROP, no type
-- change, no data rewrite. Safe to run on a live prod database.
--
-- Contents:
--   1. pmg_deliverables: 6 register columns (section/sub-discipline/layout/
--      total/remarks/created_by) + a composite index.
--   2. pmg_drawing_revisions (NEW): the dynamic T1../S1../R0.. revision rows,
--      each with a planned + issued date and an optional file link.
--   3. Employee.design_sub_discipline: the Mechanical band an employee owns.
--   4. design_sub_departments (NEW): the 5-row registry (PMG/ADMIN configurable).
--   5. pmg_design_inspections / pmg_design_materials (NEW): the QA-QC log and
--      procurement pipeline that the Jun-19 Structural dashboard had.
--   6. pmg_design_bim_models / pmg_design_specs (NEW): Architecture's BIM
--      register and design-spec tracker (modelled Aug-11, never rendered).
--   7. Department rows for the 4 missing design sub-departments.
--
-- Every statement is guarded (IF NOT EXISTS / ON CONFLICT / a re-runnable
-- constraint pattern) so re-applying is a no-op. Prisma wraps this file in a
-- transaction; anything unexpected rolls the whole thing back.
--
-- RLS policies for the new tables are applied SEPARATELY, after this, from
-- prisma/rls/generated/00_helpers.sql + 01_project.sql + 04_reference_system.sql
-- (see 20260902120000_design_department/RLS.md).
-- ═══════════════════════════════════════════════════════════════════════════

-- Pre-flight: the target project graph must be intact (the FKs below depend on
-- pmg_projects."projectId" being unique and present, which the 2026-09-01
-- migration established). Abort loudly if that ever regressed.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'pmg_projects') THEN
    RAISE EXCEPTION 'Aborting: pmg_projects missing — run the project-graph migration first';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'pmg_projects' AND constraint_type = 'UNIQUE'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE tablename = 'pmg_projects' AND indexdef ILIKE '%("projectId")%' AND indexdef ILIKE '%UNIQUE%'
  ) THEN
    RAISE EXCEPTION 'Aborting: pmg_projects."projectId" is not unique';
  END IF;
END $$;

-- ── 1. pmg_deliverables register columns ──────────────────────────────────
ALTER TABLE "pmg_deliverables"
  ADD COLUMN IF NOT EXISTS "section_group"      TEXT,
  ADD COLUMN IF NOT EXISTS "sub_discipline"     TEXT,
  ADD COLUMN IF NOT EXISTS "register_layout"    TEXT NOT NULL DEFAULT 'GFC',
  ADD COLUMN IF NOT EXISTS "total_deliverables" INTEGER,
  ADD COLUMN IF NOT EXISTS "remarks"            TEXT,
  ADD COLUMN IF NOT EXISTS "created_by"         TEXT;

-- back-fill register_layout for any pre-existing rows (Architecture = ARCH)
UPDATE "pmg_deliverables" SET "register_layout" = 'ARCH'
  WHERE "department" = 'Architecture' AND "register_layout" = 'GFC';

CREATE INDEX IF NOT EXISTS "pmg_deliverables_department_sub_discipline_idx"
  ON "pmg_deliverables" ("department", "sub_discipline");

-- ── 2. pmg_drawing_revisions ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "pmg_drawing_revisions" (
  "id"           TEXT NOT NULL,
  "drawing_id"   TEXT NOT NULL,
  "family"       TEXT NOT NULL,
  "code"         TEXT NOT NULL,
  "planned_date" TEXT,
  "issued_date"  TEXT,
  "is_actual"    BOOLEAN NOT NULL DEFAULT false,
  "file_url"     TEXT,
  "created_by"   TEXT,
  "created_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pmg_drawing_revisions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "pmg_drawing_revisions_drawing_id_idx"
  ON "pmg_drawing_revisions" ("drawing_id");
CREATE UNIQUE INDEX IF NOT EXISTS "pmg_drawing_revisions_drawing_id_family_code_key"
  ON "pmg_drawing_revisions" ("drawing_id", "family", "code");
DO $$ BEGIN
  ALTER TABLE "pmg_drawing_revisions"
    ADD CONSTRAINT "pmg_drawing_revisions_drawing_id_fkey"
    FOREIGN KEY ("drawing_id") REFERENCES "pmg_deliverables"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── 3. Employee.design_sub_discipline ─────────────────────────────────────
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "design_sub_discipline" TEXT;

-- ── 4. design_sub_departments (registry) ──────────────────────────────────
CREATE TABLE IF NOT EXISTS "design_sub_departments" (
  "id"              TEXT NOT NULL,
  "label"           TEXT NOT NULL,
  "department_id"   TEXT NOT NULL,
  "register_layout" TEXT NOT NULL DEFAULT 'GFC',
  "sort_order"      INTEGER NOT NULL DEFAULT 0,
  "is_active"       BOOLEAN NOT NULL DEFAULT true,
  "created_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "design_sub_departments_pkey" PRIMARY KEY ("id")
);

-- ── 5. pmg_design_inspections ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "pmg_design_inspections" (
  "id"              TEXT NOT NULL,
  "project_id"      TEXT NOT NULL,
  "department"      TEXT NOT NULL,
  "sub_discipline"  TEXT,
  "drawing_id"      TEXT,
  "inspection_type" TEXT NOT NULL,
  "result"          TEXT NOT NULL,
  "inspector"       TEXT NOT NULL,
  "inspected_on"    TEXT NOT NULL,
  "notes"           TEXT,
  "created_by"      TEXT,
  "created_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pmg_design_inspections_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "pmg_design_inspections_project_id_idx"
  ON "pmg_design_inspections" ("project_id");
CREATE INDEX IF NOT EXISTS "pmg_design_inspections_department_sub_discipline_idx"
  ON "pmg_design_inspections" ("department", "sub_discipline");

-- ── 5b. pmg_design_materials ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "pmg_design_materials" (
  "id"            TEXT NOT NULL,
  "project_id"    TEXT NOT NULL,
  "department"    TEXT NOT NULL,
  "sub_discipline" TEXT,
  "material_name" TEXT NOT NULL,
  "grade"         TEXT,
  "quantity"      TEXT,
  "unit"          TEXT,
  "supplier"      TEXT,
  "vendor_id"     TEXT,
  "delivery_date" TEXT,
  "status"        TEXT NOT NULL DEFAULT 'Pending',
  "created_by"    TEXT,
  "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pmg_design_materials_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "pmg_design_materials_project_id_idx"
  ON "pmg_design_materials" ("project_id");

-- ── 6. pmg_design_bim_models / pmg_design_specs (Architecture) ─────────────
CREATE TABLE IF NOT EXISTS "pmg_design_bim_models" (
  "id"          TEXT NOT NULL,
  "project_id"  TEXT NOT NULL,
  "department"  TEXT NOT NULL DEFAULT 'Architecture',
  "model_no"    TEXT NOT NULL,
  "title"       TEXT NOT NULL,
  "lod"         TEXT NOT NULL,
  "status"      TEXT NOT NULL DEFAULT 'Draft',
  "author"      TEXT,
  "file_url"    TEXT,
  "modelled_on" TEXT,
  "created_by"  TEXT,
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pmg_design_bim_models_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "pmg_design_bim_models_project_id_idx"
  ON "pmg_design_bim_models" ("project_id");

CREATE TABLE IF NOT EXISTS "pmg_design_specs" (
  "id"         TEXT NOT NULL,
  "project_id" TEXT NOT NULL,
  "department" TEXT NOT NULL DEFAULT 'Architecture',
  "category"   TEXT NOT NULL,
  "title"      TEXT NOT NULL,
  "status"     TEXT NOT NULL DEFAULT 'Pending',
  "reviewer"   TEXT,
  "notes"      TEXT,
  "created_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pmg_design_specs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "pmg_design_specs_project_id_idx"
  ON "pmg_design_specs" ("project_id");

-- ── Foreign keys for the new project-scoped tables ────────────────────────
DO $$ BEGIN
  ALTER TABLE "design_sub_departments"
    ADD CONSTRAINT "design_sub_departments_department_id_fkey"
    FOREIGN KEY ("department_id") REFERENCES "Department"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "pmg_design_inspections"
    ADD CONSTRAINT "pmg_design_inspections_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "pmg_projects"("projectId")
    ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "pmg_design_materials"
    ADD CONSTRAINT "pmg_design_materials_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "pmg_projects"("projectId")
    ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "pmg_design_bim_models"
    ADD CONSTRAINT "pmg_design_bim_models_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "pmg_projects"("projectId")
    ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "pmg_design_specs"
    ADD CONSTRAINT "pmg_design_specs_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "pmg_projects"("projectId")
    ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── 7. Department rows for the design sub-departments ─────────────────────
-- dept-structural already exists on prod (seed.ts); listed here too so a
-- fresh/partial DB still satisfies the design_sub_departments FK. ON CONFLICT
-- DO NOTHING covers id / name / code collisions.
INSERT INTO "Department" ("id", "name", "code", "created_at", "updated_at") VALUES
  ('dept-structural',   'Structural',   'STRUCT', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('dept-architecture', 'Architecture', 'ARCH',   CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('dept-mechanical',   'Mechanical',   'MECH',   CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('dept-electrical',   'Electrical',   'ELEC',   CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('dept-plumbing',     'Plumbing',     'PLUMB',  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT DO NOTHING;

-- ── Seed the registry ────────────────────────────────────────────────────
INSERT INTO "design_sub_departments" ("id", "label", "department_id", "register_layout", "sort_order", "created_at", "updated_at") VALUES
  ('architecture', 'Architecture',          'dept-architecture', 'ARCH', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('structural',   'Structural',            'dept-structural',   'GFC',  2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mechanical',   'Mechanical',            'dept-mechanical',   'GFC',  3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('electrical',   'Electrical',            'dept-electrical',   'GFC',  4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('plumbing',     'Plumbing (PHE & FF)',   'dept-plumbing',     'GFC',  5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT DO NOTHING;
