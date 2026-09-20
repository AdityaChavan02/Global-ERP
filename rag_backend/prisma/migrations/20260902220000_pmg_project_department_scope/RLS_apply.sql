-- =========================================================================
-- PMG project department-scope - RLS  (v2: band check uses the CALLER's band)
--
-- Apply MANUALLY, after migration.sql. NOT run by `prisma migrate deploy`.
--   pg_dump -Fc "$DIRECT_URL" -f backup_before_dept_scope.dump   # first!
--   psql "$DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f RLS_apply.sql
--
-- v1 gated Mechanical bands on each ROW's sub_discipline, which let an
-- out-of-band member still see unbanded rows on a band-restricted project.
-- v2's rls.project_dept_in_scope(project_id, department) checks the CALLER's
-- own band (rls.design_sub()) instead, and drops the 3-arg signature.
-- Idempotent: DROP IF EXISTS + CREATE / CREATE OR REPLACE throughout.
-- =========================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'pmg_project_department_scope') THEN
    RAISE EXCEPTION 'Aborting: run migration.sql first (pmg_project_department_scope missing)';
  END IF;
END $$;

-- 1. Helper
-- Is the CALLER's design department `dep` in scope for project
-- `p_project_id`? PMG picks the scope at project creation and edits it
-- later; a pmg_project_department_scope row present = the department is in
-- scope. For Mechanical, `sub_disciplines` narrows to specific bands and the
-- check is against the CALLER's own band (rls.design_sub()), not any row's
-- sub_discipline -- so a Utility member sees nothing on a project scoped to
-- ELV only, while the Mechanical HOD (design_sub() NULL) and members of an
-- in-scope band still see every row their is_design_member grant allows
-- (banded + unbanded). Empty sub_disciplines = every band.
-- SECURITY DEFINER so the lookup is not itself RLS-filtered (a design caller
-- has no SELECT grant on pmg_project_department_scope). Cannot recurse --
-- that table's own policy never calls this.
CREATE OR REPLACE FUNCTION rls.project_dept_in_scope(p_project_id text, p_department text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT EXISTS (
     SELECT 1 FROM public.pmg_project_department_scope s
     WHERE s.project_id = p_project_id
       AND s.department = p_department
       AND (
         cardinality(s.sub_disciplines) = 0
         OR rls.design_sub() IS NULL
         OR rls.design_sub() = ANY (s.sub_disciplines)
       )
   ) $$;
GRANT EXECUTE ON FUNCTION rls.project_dept_in_scope(text, text) TO erp_app;

-- 2 + 3. The scope table's own RLS, and the six design-table policies
-- pmg_project_department_scope
ALTER TABLE "pmg_project_department_scope" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_project_department_scope_select" ON "pmg_project_department_scope";
CREATE POLICY "pmg_project_department_scope_select" ON "pmg_project_department_scope" FOR SELECT USING (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() = department);
DROP POLICY IF EXISTS "pmg_project_department_scope_insert" ON "pmg_project_department_scope";
CREATE POLICY "pmg_project_department_scope_insert" ON "pmg_project_department_scope" FOR INSERT WITH CHECK (rls.is_pmg() OR rls.is_admin());
DROP POLICY IF EXISTS "pmg_project_department_scope_update" ON "pmg_project_department_scope";
CREATE POLICY "pmg_project_department_scope_update" ON "pmg_project_department_scope" FOR UPDATE USING (rls.is_pmg() OR rls.is_admin()) WITH CHECK (rls.is_pmg() OR rls.is_admin());
DROP POLICY IF EXISTS "pmg_project_department_scope_delete" ON "pmg_project_department_scope";
CREATE POLICY "pmg_project_department_scope_delete" ON "pmg_project_department_scope" FOR DELETE USING (rls.is_pmg() OR rls.is_admin());

-- pmg_deliverables
ALTER TABLE "pmg_deliverables" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_deliverables_select" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_select" ON "pmg_deliverables" FOR SELECT USING (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL)));
DROP POLICY IF EXISTS "pmg_deliverables_insert" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_insert" ON "pmg_deliverables" FOR INSERT WITH CHECK (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_deliverables_update" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_update" ON "pmg_deliverables" FOR UPDATE USING (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))) WITH CHECK (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_deliverables_delete" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_delete" ON "pmg_deliverables" FOR DELETE USING ((rls.is_design_hod(department) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));

-- pmg_drawing_revisions
ALTER TABLE "pmg_drawing_revisions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_drawing_revisions_select" ON "pmg_drawing_revisions";
CREATE POLICY "pmg_drawing_revisions_select" ON "pmg_drawing_revisions" FOR SELECT USING (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND (((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) AND rls.project_dept_in_scope(d.project_id, d.department)) OR (rls.project_visible(d.project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL)))));
DROP POLICY IF EXISTS "pmg_drawing_revisions_insert" ON "pmg_drawing_revisions";
CREATE POLICY "pmg_drawing_revisions_insert" ON "pmg_drawing_revisions" FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND (((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) AND rls.project_dept_in_scope(d.project_id, d.department)) OR (rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin())))));
DROP POLICY IF EXISTS "pmg_drawing_revisions_update" ON "pmg_drawing_revisions";
CREATE POLICY "pmg_drawing_revisions_update" ON "pmg_drawing_revisions" FOR UPDATE USING (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND (((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) AND rls.project_dept_in_scope(d.project_id, d.department)) OR (rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin()))))) WITH CHECK (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND (((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) AND rls.project_dept_in_scope(d.project_id, d.department)) OR (rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin())))));
DROP POLICY IF EXISTS "pmg_drawing_revisions_delete" ON "pmg_drawing_revisions";
CREATE POLICY "pmg_drawing_revisions_delete" ON "pmg_drawing_revisions" FOR DELETE USING (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND (((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) AND rls.project_dept_in_scope(d.project_id, d.department)) OR (rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin())))));

-- pmg_design_inspections
ALTER TABLE "pmg_design_inspections" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_design_inspections_select" ON "pmg_design_inspections";
CREATE POLICY "pmg_design_inspections_select" ON "pmg_design_inspections" FOR SELECT USING (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL)));
DROP POLICY IF EXISTS "pmg_design_inspections_insert" ON "pmg_design_inspections";
CREATE POLICY "pmg_design_inspections_insert" ON "pmg_design_inspections" FOR INSERT WITH CHECK (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_inspections_update" ON "pmg_design_inspections";
CREATE POLICY "pmg_design_inspections_update" ON "pmg_design_inspections" FOR UPDATE USING (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))) WITH CHECK (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_inspections_delete" ON "pmg_design_inspections";
CREATE POLICY "pmg_design_inspections_delete" ON "pmg_design_inspections" FOR DELETE USING ((rls.is_design_hod(department) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));

-- pmg_design_materials
ALTER TABLE "pmg_design_materials" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_design_materials_select" ON "pmg_design_materials";
CREATE POLICY "pmg_design_materials_select" ON "pmg_design_materials" FOR SELECT USING (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.dept() = 'dept-procurement' OR rls.design_dept_name() IS NULL)));
DROP POLICY IF EXISTS "pmg_design_materials_insert" ON "pmg_design_materials";
CREATE POLICY "pmg_design_materials_insert" ON "pmg_design_materials" FOR INSERT WITH CHECK (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_materials_update" ON "pmg_design_materials";
CREATE POLICY "pmg_design_materials_update" ON "pmg_design_materials" FOR UPDATE USING (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))) WITH CHECK (((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_materials_delete" ON "pmg_design_materials";
CREATE POLICY "pmg_design_materials_delete" ON "pmg_design_materials" FOR DELETE USING ((rls.is_design_hod(department) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));

-- pmg_design_bim_models
ALTER TABLE "pmg_design_bim_models" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_design_bim_models_select" ON "pmg_design_bim_models";
CREATE POLICY "pmg_design_bim_models_select" ON "pmg_design_bim_models" FOR SELECT USING ((rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL)));
DROP POLICY IF EXISTS "pmg_design_bim_models_insert" ON "pmg_design_bim_models";
CREATE POLICY "pmg_design_bim_models_insert" ON "pmg_design_bim_models" FOR INSERT WITH CHECK ((rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_bim_models_update" ON "pmg_design_bim_models";
CREATE POLICY "pmg_design_bim_models_update" ON "pmg_design_bim_models" FOR UPDATE USING ((rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))) WITH CHECK ((rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_bim_models_delete" ON "pmg_design_bim_models";
CREATE POLICY "pmg_design_bim_models_delete" ON "pmg_design_bim_models" FOR DELETE USING ((rls.is_design_hod(department) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));

-- pmg_design_specs
ALTER TABLE "pmg_design_specs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_design_specs_select" ON "pmg_design_specs";
CREATE POLICY "pmg_design_specs_select" ON "pmg_design_specs" FOR SELECT USING ((rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL)));
DROP POLICY IF EXISTS "pmg_design_specs_insert" ON "pmg_design_specs";
CREATE POLICY "pmg_design_specs_insert" ON "pmg_design_specs" FOR INSERT WITH CHECK ((rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_specs_update" ON "pmg_design_specs";
CREATE POLICY "pmg_design_specs_update" ON "pmg_design_specs" FOR UPDATE USING ((rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))) WITH CHECK ((rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_specs_delete" ON "pmg_design_specs";
CREATE POLICY "pmg_design_specs_delete" ON "pmg_design_specs" FOR DELETE USING ((rls.is_design_hod(department) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));

-- 4. Retire the old 3-arg signature (now that every policy above uses
-- the 2-arg form and nothing depends on it).
DROP FUNCTION IF EXISTS rls.project_dept_in_scope(text, text, text);
