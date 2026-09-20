-- RLS_apply_v2_ownership.sql
-- Follow-up to RLS_apply.sql. Re-scopes the drawing register + design
-- sub-department tables so the ENGINEERING DEPARTMENT owns its rows:
-- a design HOD/member reads and writes their own department's rows on
-- EVERY project without a pmg_project_access grant (Mechanical still
-- banded by the caller's design_sub_discipline). PMG keeps its
-- project-access gate and full visibility into design rows; the design
-- departments still cannot see PMG-only data (scrum / premortem / www /
-- billing) -- those remain project_visible() gated.
--
-- No helper changes. No DDL. Policies are DROP-then-CREATE (idempotent).
-- Apply as the migration/superuser role in ONE transaction:
--   psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -1 -f RLS_apply_v2_ownership.sql
-- Take a fresh backup first.

BEGIN;
-- pmg_deliverables  [PROJECT  //  drawing register: owned by the design department; PMG side keeps project-access gate]
ALTER TABLE "pmg_deliverables" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_deliverables_select" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_select" ON "pmg_deliverables" FOR SELECT USING ((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL)));
DROP POLICY IF EXISTS "pmg_deliverables_insert" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_insert" ON "pmg_deliverables" FOR INSERT WITH CHECK ((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_deliverables_update" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_update" ON "pmg_deliverables" FOR UPDATE USING ((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))) WITH CHECK ((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_deliverables_delete" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_delete" ON "pmg_deliverables" FOR DELETE USING (rls.is_design_hod(department) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));

-- pmg_drawing_revisions  [PROJECT  //  a revision inherits its drawing's project + design-department visibility]
ALTER TABLE "pmg_drawing_revisions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_drawing_revisions_select" ON "pmg_drawing_revisions";
CREATE POLICY "pmg_drawing_revisions_select" ON "pmg_drawing_revisions" FOR SELECT USING (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND ((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) OR (rls.project_visible(d.project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL)))));
DROP POLICY IF EXISTS "pmg_drawing_revisions_insert" ON "pmg_drawing_revisions";
CREATE POLICY "pmg_drawing_revisions_insert" ON "pmg_drawing_revisions" FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND ((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) OR (rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin())))));
DROP POLICY IF EXISTS "pmg_drawing_revisions_update" ON "pmg_drawing_revisions";
CREATE POLICY "pmg_drawing_revisions_update" ON "pmg_drawing_revisions" FOR UPDATE USING (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND ((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) OR (rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin()))))) WITH CHECK (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND ((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) OR (rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin())))));
DROP POLICY IF EXISTS "pmg_drawing_revisions_delete" ON "pmg_drawing_revisions";
CREATE POLICY "pmg_drawing_revisions_delete" ON "pmg_drawing_revisions" FOR DELETE USING (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND ((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) OR (rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin())))));

-- pmg_design_inspections  [PROJECT  //  QA/QC log]
ALTER TABLE "pmg_design_inspections" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_design_inspections_select" ON "pmg_design_inspections";
CREATE POLICY "pmg_design_inspections_select" ON "pmg_design_inspections" FOR SELECT USING ((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL)));
DROP POLICY IF EXISTS "pmg_design_inspections_insert" ON "pmg_design_inspections";
CREATE POLICY "pmg_design_inspections_insert" ON "pmg_design_inspections" FOR INSERT WITH CHECK ((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_inspections_update" ON "pmg_design_inspections";
CREATE POLICY "pmg_design_inspections_update" ON "pmg_design_inspections" FOR UPDATE USING ((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))) WITH CHECK ((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_inspections_delete" ON "pmg_design_inspections";
CREATE POLICY "pmg_design_inspections_delete" ON "pmg_design_inspections" FOR DELETE USING (rls.is_design_hod(department) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));

-- pmg_design_materials  [PROJECT  //  procurement pipeline; Procurement dept may also read (material demand)]
ALTER TABLE "pmg_design_materials" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_design_materials_select" ON "pmg_design_materials";
CREATE POLICY "pmg_design_materials_select" ON "pmg_design_materials" FOR SELECT USING ((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.dept() = 'dept-procurement' OR rls.design_dept_name() IS NULL)));
DROP POLICY IF EXISTS "pmg_design_materials_insert" ON "pmg_design_materials";
CREATE POLICY "pmg_design_materials_insert" ON "pmg_design_materials" FOR INSERT WITH CHECK ((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_materials_update" ON "pmg_design_materials";
CREATE POLICY "pmg_design_materials_update" ON "pmg_design_materials" FOR UPDATE USING ((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))) WITH CHECK ((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_materials_delete" ON "pmg_design_materials";
CREATE POLICY "pmg_design_materials_delete" ON "pmg_design_materials" FOR DELETE USING (rls.is_design_hod(department) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));

-- pmg_design_bim_models  [PROJECT  //  Architecture BIM/model register]
ALTER TABLE "pmg_design_bim_models" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_design_bim_models_select" ON "pmg_design_bim_models";
CREATE POLICY "pmg_design_bim_models_select" ON "pmg_design_bim_models" FOR SELECT USING (rls.is_design_member(department, NULL) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL)));
DROP POLICY IF EXISTS "pmg_design_bim_models_insert" ON "pmg_design_bim_models";
CREATE POLICY "pmg_design_bim_models_insert" ON "pmg_design_bim_models" FOR INSERT WITH CHECK (rls.is_design_member(department, NULL) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_bim_models_update" ON "pmg_design_bim_models";
CREATE POLICY "pmg_design_bim_models_update" ON "pmg_design_bim_models" FOR UPDATE USING (rls.is_design_member(department, NULL) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))) WITH CHECK (rls.is_design_member(department, NULL) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_bim_models_delete" ON "pmg_design_bim_models";
CREATE POLICY "pmg_design_bim_models_delete" ON "pmg_design_bim_models" FOR DELETE USING (rls.is_design_hod(department) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));

-- pmg_design_specs  [PROJECT  //  Architecture design-spec tracker]
ALTER TABLE "pmg_design_specs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_design_specs_select" ON "pmg_design_specs";
CREATE POLICY "pmg_design_specs_select" ON "pmg_design_specs" FOR SELECT USING (rls.is_design_member(department, NULL) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL)));
DROP POLICY IF EXISTS "pmg_design_specs_insert" ON "pmg_design_specs";
CREATE POLICY "pmg_design_specs_insert" ON "pmg_design_specs" FOR INSERT WITH CHECK (rls.is_design_member(department, NULL) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_specs_update" ON "pmg_design_specs";
CREATE POLICY "pmg_design_specs_update" ON "pmg_design_specs" FOR UPDATE USING (rls.is_design_member(department, NULL) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))) WITH CHECK (rls.is_design_member(department, NULL) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));
DROP POLICY IF EXISTS "pmg_design_specs_delete" ON "pmg_design_specs";
CREATE POLICY "pmg_design_specs_delete" ON "pmg_design_specs" FOR DELETE USING (rls.is_design_hod(department) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin())));


COMMIT;
