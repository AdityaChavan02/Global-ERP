-- ═══════════════════════════════════════════════════════════════════════════
-- PMG project department-scope — RLS.
--
-- Apply MANUALLY, after migration.sql (which creates + backfills the table)
-- has run on the target database. NOT run by `prisma migrate deploy`.
--
--   pg_dump -Fc "$DIRECT_URL" -f backup_before_dept_scope.dump   # first!
--   psql "$DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f RLS_apply.sql
--
-- What it does:
--   1. rls.project_dept_in_scope(project_id, department, sub_discipline) —
--      new SECURITY DEFINER helper: is this design department (band) in
--      scope for this project?
--   2. RLS on the new pmg_project_department_scope table (PMG/admin manage;
--      a design caller may read its own department's rows).
--   3. Re-creates the SELECT/INSERT/UPDATE/DELETE policies on the six design
--      tables (pmg_deliverables, pmg_drawing_revisions, pmg_design_inspections,
--      pmg_design_materials, pmg_design_bim_models, pmg_design_specs) with the
--      design-ownership branch now AND-ed with project_dept_in_scope(). The
--      PMG / admin / delivery / project-access branch is unchanged.
--
-- Idempotent: every policy is DROP IF EXISTS + CREATE, the function is
-- CREATE OR REPLACE. Because migration.sql backfills all five departments
-- for every existing project, applying this changes nothing observable until
-- PMG unchecks a department.
-- ═══════════════════════════════════════════════════════════════════════════

-- Pre-flight: the table from migration.sql must exist.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'pmg_project_department_scope') THEN
    RAISE EXCEPTION 'Aborting: run migration.sql first (pmg_project_department_scope missing)';
  END IF;
END $$;

-- ── 1. Helper ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION rls.project_dept_in_scope(p_project_id text, p_department text, p_sub_discipline text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT EXISTS (
     SELECT 1 FROM public.pmg_project_department_scope s
     WHERE s.project_id = p_project_id
       AND s.department = p_department
       AND (
         cardinality(s.sub_disciplines) = 0
         OR p_sub_discipline IS NULL
         OR p_sub_discipline = ANY (s.sub_disciplines)
       )
   ) $$;
GRANT EXECUTE ON FUNCTION rls.project_dept_in_scope(text, text, text) TO erp_app;

-- ── 2. The scope table's own RLS ─────────────────────────────────────────
ALTER TABLE "pmg_project_department_scope" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_project_department_scope_select" ON "pmg_project_department_scope";
CREATE POLICY "pmg_project_department_scope_select" ON "pmg_project_department_scope" FOR SELECT USING (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() = department);
DROP POLICY IF EXISTS "pmg_project_department_scope_insert" ON "pmg_project_department_scope";
CREATE POLICY "pmg_project_department_scope_insert" ON "pmg_project_department_scope" FOR INSERT WITH CHECK (rls.is_pmg() OR rls.is_admin());
DROP POLICY IF EXISTS "pmg_project_department_scope_update" ON "pmg_project_department_scope";
CREATE POLICY "pmg_project_department_scope_update" ON "pmg_project_department_scope" FOR UPDATE USING (rls.is_pmg() OR rls.is_admin()) WITH CHECK (rls.is_pmg() OR rls.is_admin());
DROP POLICY IF EXISTS "pmg_project_department_scope_delete" ON "pmg_project_department_scope";
CREATE POLICY "pmg_project_department_scope_delete" ON "pmg_project_department_scope" FOR DELETE USING (rls.is_pmg() OR rls.is_admin());

-- ── 3. Re-create the six design-table policies with the scope gate ───────

-- pmg_deliverables
DROP POLICY IF EXISTS "pmg_deliverables_select" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_select" ON "pmg_deliverables" FOR SELECT USING (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department, sub_discipline)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL)));
DROP POLICY IF EXISTS "pmg_deliverables_insert" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_insert" ON "pmg_deliverables" FOR INSERT WITH CHECK (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_deliverables_update" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_update" ON "pmg_deliverables" FOR UPDATE USING (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))) WITH CHECK (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_deliverables_delete" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_delete" ON "pmg_deliverables" FOR DELETE USING ((rls.is_design_hod(department) AND rls.project_dept_in_scope(project_id, department, NULL)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));

-- pmg_drawing_revisions
DROP POLICY IF EXISTS "pmg_drawing_revisions_select" ON "pmg_drawing_revisions";
CREATE POLICY "pmg_drawing_revisions_select" ON "pmg_drawing_revisions" FOR SELECT USING (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND (((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) AND rls.project_dept_in_scope(d.project_id, d.department, d.sub_discipline)) OR (rls.project_visible(d.project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL)))));
DROP POLICY IF EXISTS "pmg_drawing_revisions_insert" ON "pmg_drawing_revisions";
CREATE POLICY "pmg_drawing_revisions_insert" ON "pmg_drawing_revisions" FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND (((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) AND rls.project_dept_in_scope(d.project_id, d.department, d.sub_discipline)) OR (rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin())))));
DROP POLICY IF EXISTS "pmg_drawing_revisions_update" ON "pmg_drawing_revisions";
CREATE POLICY "pmg_drawing_revisions_update" ON "pmg_drawing_revisions" FOR UPDATE USING (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND (((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) AND rls.project_dept_in_scope(d.project_id, d.department, d.sub_discipline)) OR (rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin()))))) WITH CHECK (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND (((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) AND rls.project_dept_in_scope(d.project_id, d.department, d.sub_discipline)) OR (rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin())))));
DROP POLICY IF EXISTS "pmg_drawing_revisions_delete" ON "pmg_drawing_revisions";
CREATE POLICY "pmg_drawing_revisions_delete" ON "pmg_drawing_revisions" FOR DELETE USING (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND (((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) AND rls.project_dept_in_scope(d.project_id, d.department, d.sub_discipline)) OR (rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin())))));

-- pmg_design_inspections
DROP POLICY IF EXISTS "pmg_design_inspections_select" ON "pmg_design_inspections";
CREATE POLICY "pmg_design_inspections_select" ON "pmg_design_inspections" FOR SELECT USING (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department, sub_discipline)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL)));
DROP POLICY IF EXISTS "pmg_design_inspections_insert" ON "pmg_design_inspections";
CREATE POLICY "pmg_design_inspections_insert" ON "pmg_design_inspections" FOR INSERT WITH CHECK (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_inspections_update" ON "pmg_design_inspections";
CREATE POLICY "pmg_design_inspections_update" ON "pmg_design_inspections" FOR UPDATE USING (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))) WITH CHECK (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_inspections_delete" ON "pmg_design_inspections";
CREATE POLICY "pmg_design_inspections_delete" ON "pmg_design_inspections" FOR DELETE USING ((rls.is_design_hod(department) AND rls.project_dept_in_scope(project_id, department, NULL)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));

-- pmg_design_materials
DROP POLICY IF EXISTS "pmg_design_materials_select" ON "pmg_design_materials";
CREATE POLICY "pmg_design_materials_select" ON "pmg_design_materials" FOR SELECT USING (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department, sub_discipline)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.dept() = 'dept-procurement' OR rls.design_dept_name() IS NULL)));
DROP POLICY IF EXISTS "pmg_design_materials_insert" ON "pmg_design_materials";
CREATE POLICY "pmg_design_materials_insert" ON "pmg_design_materials" FOR INSERT WITH CHECK (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_materials_update" ON "pmg_design_materials";
CREATE POLICY "pmg_design_materials_update" ON "pmg_design_materials" FOR UPDATE USING (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))) WITH CHECK (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_materials_delete" ON "pmg_design_materials";
CREATE POLICY "pmg_design_materials_delete" ON "pmg_design_materials" FOR DELETE USING ((rls.is_design_hod(department) AND rls.project_dept_in_scope(project_id, department, NULL)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));

-- pmg_design_bim_models
DROP POLICY IF EXISTS "pmg_design_bim_models_select" ON "pmg_design_bim_models";
CREATE POLICY "pmg_design_bim_models_select" ON "pmg_design_bim_models" FOR SELECT USING ((rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department, NULL)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL)));
DROP POLICY IF EXISTS "pmg_design_bim_models_insert" ON "pmg_design_bim_models";
CREATE POLICY "pmg_design_bim_models_insert" ON "pmg_design_bim_models" FOR INSERT WITH CHECK ((rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department, NULL)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_bim_models_update" ON "pmg_design_bim_models";
CREATE POLICY "pmg_design_bim_models_update" ON "pmg_design_bim_models" FOR UPDATE USING ((rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department, NULL)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))) WITH CHECK ((rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department, NULL)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_bim_models_delete" ON "pmg_design_bim_models";
CREATE POLICY "pmg_design_bim_models_delete" ON "pmg_design_bim_models" FOR DELETE USING ((rls.is_design_hod(department) AND rls.project_dept_in_scope(project_id, department, NULL)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));

-- pmg_design_specs
DROP POLICY IF EXISTS "pmg_design_specs_select" ON "pmg_design_specs";
CREATE POLICY "pmg_design_specs_select" ON "pmg_design_specs" FOR SELECT USING ((rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department, NULL)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL)));
DROP POLICY IF EXISTS "pmg_design_specs_insert" ON "pmg_design_specs";
CREATE POLICY "pmg_design_specs_insert" ON "pmg_design_specs" FOR INSERT WITH CHECK ((rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department, NULL)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_specs_update" ON "pmg_design_specs";
CREATE POLICY "pmg_design_specs_update" ON "pmg_design_specs" FOR UPDATE USING ((rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department, NULL)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))) WITH CHECK ((rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department, NULL)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_specs_delete" ON "pmg_design_specs";
CREATE POLICY "pmg_design_specs_delete" ON "pmg_design_specs" FOR DELETE USING ((rls.is_design_hod(department) AND rls.project_dept_in_scope(project_id, department, NULL)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
