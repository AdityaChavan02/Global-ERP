-- Design Department RLS — targeted apply (helpers + only the design tables).
-- Generated from prisma/rls/generated/. Safe to re-run (CREATE OR REPLACE / DROP-then-CREATE).

-- ═══ helpers (adds design_dept_name / design_sub / is_design_member / is_design_hod) ═══
-- RLS helper functions. Stable across the whole rollout; the per-cluster
-- policy files depend on these. Idempotent (CREATE OR REPLACE / IF NOT
-- EXISTS). Applied once, before the first cluster's policies.
--
-- All functions are STABLE (not VOLATILE) so the planner can cache them
-- per statement, and read request.jwt.claims which the RLS Prisma client
-- sets via set_config(..., true) at the top of every transaction.

CREATE SCHEMA IF NOT EXISTS rls;

-- Raw claim accessor. Returns NULL when the GUC is unset (unauthenticated
-- path) or the key is absent.
CREATE OR REPLACE FUNCTION rls.claim(k text) RETURNS text
  LANGUAGE sql STABLE AS
$$ SELECT NULLIF(current_setting('request.jwt.claims', true), '')::json ->> k $$;

CREATE OR REPLACE FUNCTION rls.empno() RETURNS text
  LANGUAGE sql STABLE AS $$ SELECT rls.claim('empno') $$;

CREATE OR REPLACE FUNCTION rls.role() RETURNS text
  LANGUAGE sql STABLE AS $$ SELECT COALESCE(rls.claim('role'), 'EMPLOYEE') $$;

CREATE OR REPLACE FUNCTION rls.dept() RETURNS text
  LANGUAGE sql STABLE AS $$ SELECT rls.claim('department_id') $$;

CREATE OR REPLACE FUNCTION rls.email() RETURNS text
  LANGUAGE sql STABLE AS $$ SELECT rls.claim('email') $$;

CREATE OR REPLACE FUNCTION rls.is_authenticated() RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT rls.claim('empno') IS NOT NULL OR rls.claim('email') IS NOT NULL $$;

CREATE OR REPLACE FUNCTION rls.is_admin() RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT rls.claim('role') = 'ADMIN' $$;

-- Active HR-department user (mirrors rbac.ts isHrDepartmentUser: role=HR
-- AND department_id='dept-hr').
CREATE OR REPLACE FUNCTION rls.is_hr() RETURNS boolean
  LANGUAGE sql STABLE AS
$$ SELECT rls.claim('role') = 'HR' AND rls.claim('department_id') = 'dept-hr' $$;

CREATE OR REPLACE FUNCTION rls.is_admin_dept() RETURNS boolean
  LANGUAGE sql STABLE AS
$$ SELECT rls.claim('role') = 'ADMIN' AND rls.claim('department_id') = 'dept-admin' $$;

CREATE OR REPLACE FUNCTION rls.is_pmg() RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT rls.claim('department_id') = 'dept-pmg' $$;

-- Finance department: sees every project's financials and may edit
-- billing / collections / finance records company-wide (they own that
-- data), but not project delivery content (scrum tasks, deliverables...).
CREATE OR REPLACE FUNCTION rls.is_finance() RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT rls.claim('department_id') IN ('dept-fin', 'dept-finance') $$;

-- Delivery Head: sees every project and owns the delivery-head remarks /
-- weekly update content.
CREATE OR REPLACE FUNCTION rls.is_delivery() RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT rls.claim('department_id') = 'dept-delivery' $$;

-- Does the caller hold an active pmg_project_access grant for this project
-- id, at or above min_level? PMG department and ADMIN see every project.
--
-- SECURITY DEFINER (owned by the migration role, which bypasses RLS) so the
-- lookup against pmg_project_access is not itself filtered by that table's
-- own RLS policy -- that would otherwise recurse. search_path is pinned.
CREATE OR REPLACE FUNCTION rls.project_visible(pid text, min_level text DEFAULT 'Basic')
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$
  SELECT
    rls.is_pmg()
    OR rls.is_admin()
    OR rls.is_delivery()
    OR (rls.is_finance() AND min_level IN ('Basic', 'Financials'))
    OR EXISTS (
      SELECT 1 FROM public.pmg_project_access a
      WHERE a.project_id = pid
        AND a.employee_id = rls.empno()
        AND a.is_active
        AND CASE min_level
              WHEN 'Basic'      THEN true
              WHEN 'Financials' THEN a.visibility_level IN ('Financials', 'Full')
              WHEN 'Full'       THEN a.visibility_level = 'Full'
              ELSE false
            END
    )
$$;

-- General project-content edits (scrum tasks, deliverables, premortems,
-- www items, assignments): can_edit grant, or PMG/ADMIN. NOT finance,
-- NOT delivery -- those departments own only their own slices (below).
CREATE OR REPLACE FUNCTION rls.project_editable(pid text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$
  SELECT
    rls.is_pmg()
    OR rls.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.pmg_project_access a
      WHERE a.project_id = pid
        AND a.employee_id = rls.empno()
        AND a.is_active
        AND a.can_edit
    )
$$;

-- Billing / collections / finance-record writes: project_editable OR the
-- Finance department.
CREATE OR REPLACE FUNCTION rls.project_financial_editable(pid text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT rls.is_finance() OR rls.project_editable(pid) $$;

-- Can the caller see this approval request? applicant, any approver in the
-- chain, or HR. SECURITY DEFINER so the hr_approval_requests /
-- hr_approval_steps policies can call it without recursing into each other.
CREATE OR REPLACE FUNCTION rls.approval_visible(req_id text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$
  SELECT rls.is_hr() OR EXISTS (
    SELECT 1 FROM public.hr_approval_requests r
    WHERE r.id = req_id
      AND (
        r.applicant_id = rls.empno()
        OR EXISTS (
          SELECT 1 FROM public.hr_approval_steps s
          WHERE s.approval_request_id = r.id AND s.approver_employee_id = rls.empno()
        )
      )
  )
$$;

-- ── Design Department (drawing register) ─────────────────────────────────
-- Map the caller's department_id claim to the pmg_deliverables.department
-- string. NULL for every non-design department.
CREATE OR REPLACE FUNCTION rls.design_dept_name() RETURNS text
  LANGUAGE sql STABLE AS
$$ SELECT CASE rls.claim('department_id')
     WHEN 'dept-architecture' THEN 'Architecture'
     WHEN 'dept-structural'   THEN 'Structural'
     WHEN 'dept-mechanical'   THEN 'Mechanical'
     WHEN 'dept-electrical'   THEN 'Electrical'
     WHEN 'dept-plumbing'     THEN 'PHE&FF'
     ELSE NULL
   END $$;

-- The caller's own Mechanical sub-discipline band
-- (Employee.design_sub_discipline), or NULL for HODs / generalists /
-- non-Mechanical. SECURITY DEFINER so the Employee lookup is not itself
-- RLS-filtered (and cannot recurse — Employee's policy never calls this).
CREATE OR REPLACE FUNCTION rls.design_sub() RETURNS text
  LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT design_sub_discipline FROM public."Employee" WHERE "EMPNO" = rls.empno() $$;

-- Is the caller a member of design department `dep` allowed to see a
-- register row whose sub-discipline band is `sub`? Mechanical: a banded
-- caller sees only their own band + unbanded rows; an unbanded caller
-- (HOD / generalist) sees every band. Other departments: dept match is enough.
CREATE OR REPLACE FUNCTION rls.is_design_member(dep text, sub text) RETURNS boolean
  LANGUAGE sql STABLE AS
$$ SELECT rls.design_dept_name() = dep
     AND (
       dep <> 'Mechanical'
       OR sub IS NULL
       OR rls.design_sub() IS NULL
       OR rls.design_sub() = sub
     ) $$;

-- Is the caller the HOD / whole-department generalist of design department
-- `dep`? (Write scope: a banded Mechanical member still writes their own
-- band via is_design_member.)
CREATE OR REPLACE FUNCTION rls.is_design_hod(dep text) RETURNS boolean
  LANGUAGE sql STABLE AS
$$ SELECT rls.design_dept_name() = dep AND rls.design_sub() IS NULL $$;

-- Grant EXECUTE to the app role (functions default to PUBLIC EXECUTE, this
-- is explicit belt-and-braces and harmless to re-run).
GRANT USAGE ON SCHEMA rls TO erp_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA rls TO erp_app;

-- ═══ policies: pmg_deliverables (now design-scoped) + the 5 new tables ═══
-- pmg_deliverables  [PROJECT  //  drawing register: project access + owning design sub-department / Mechanical band]
ALTER TABLE "pmg_deliverables" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_deliverables_select" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_select" ON "pmg_deliverables" FOR SELECT USING (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL OR rls.is_design_member(department, sub_discipline)));
DROP POLICY IF EXISTS "pmg_deliverables_insert" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_insert" ON "pmg_deliverables" FOR INSERT WITH CHECK (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)));
DROP POLICY IF EXISTS "pmg_deliverables_update" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_update" ON "pmg_deliverables" FOR UPDATE USING (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline))) WITH CHECK (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)));
DROP POLICY IF EXISTS "pmg_deliverables_delete" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_delete" ON "pmg_deliverables" FOR DELETE USING (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department)));

-- pmg_drawing_revisions  [PROJECT  //  a revision inherits its drawing's project + design-department visibility]
ALTER TABLE "pmg_drawing_revisions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_drawing_revisions_select" ON "pmg_drawing_revisions";
CREATE POLICY "pmg_drawing_revisions_select" ON "pmg_drawing_revisions" FOR SELECT USING (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND rls.project_visible(d.project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL OR rls.is_design_member(d.department, d.sub_discipline))));
DROP POLICY IF EXISTS "pmg_drawing_revisions_insert" ON "pmg_drawing_revisions";
CREATE POLICY "pmg_drawing_revisions_insert" ON "pmg_drawing_revisions" FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline))));
DROP POLICY IF EXISTS "pmg_drawing_revisions_update" ON "pmg_drawing_revisions";
CREATE POLICY "pmg_drawing_revisions_update" ON "pmg_drawing_revisions" FOR UPDATE USING (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)))) WITH CHECK (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline))));
DROP POLICY IF EXISTS "pmg_drawing_revisions_delete" ON "pmg_drawing_revisions";
CREATE POLICY "pmg_drawing_revisions_delete" ON "pmg_drawing_revisions" FOR DELETE USING (EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline))));

-- pmg_design_inspections  [PROJECT  //  QA/QC log]
ALTER TABLE "pmg_design_inspections" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_design_inspections_select" ON "pmg_design_inspections";
CREATE POLICY "pmg_design_inspections_select" ON "pmg_design_inspections" FOR SELECT USING (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL OR rls.is_design_member(department, sub_discipline)));
DROP POLICY IF EXISTS "pmg_design_inspections_insert" ON "pmg_design_inspections";
CREATE POLICY "pmg_design_inspections_insert" ON "pmg_design_inspections" FOR INSERT WITH CHECK (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)));
DROP POLICY IF EXISTS "pmg_design_inspections_update" ON "pmg_design_inspections";
CREATE POLICY "pmg_design_inspections_update" ON "pmg_design_inspections" FOR UPDATE USING (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline))) WITH CHECK (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)));
DROP POLICY IF EXISTS "pmg_design_inspections_delete" ON "pmg_design_inspections";
CREATE POLICY "pmg_design_inspections_delete" ON "pmg_design_inspections" FOR DELETE USING (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department)));

-- pmg_design_materials  [PROJECT  //  procurement pipeline; Procurement dept may also read (material demand)]
ALTER TABLE "pmg_design_materials" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_design_materials_select" ON "pmg_design_materials";
CREATE POLICY "pmg_design_materials_select" ON "pmg_design_materials" FOR SELECT USING (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.dept() = 'dept-procurement' OR rls.design_dept_name() IS NULL OR rls.is_design_member(department, sub_discipline)));
DROP POLICY IF EXISTS "pmg_design_materials_insert" ON "pmg_design_materials";
CREATE POLICY "pmg_design_materials_insert" ON "pmg_design_materials" FOR INSERT WITH CHECK (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)));
DROP POLICY IF EXISTS "pmg_design_materials_update" ON "pmg_design_materials";
CREATE POLICY "pmg_design_materials_update" ON "pmg_design_materials" FOR UPDATE USING (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline))) WITH CHECK (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)));
DROP POLICY IF EXISTS "pmg_design_materials_delete" ON "pmg_design_materials";
CREATE POLICY "pmg_design_materials_delete" ON "pmg_design_materials" FOR DELETE USING (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department)));

-- pmg_design_bim_models  [PROJECT  //  Architecture BIM/model register]
ALTER TABLE "pmg_design_bim_models" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_design_bim_models_select" ON "pmg_design_bim_models";
CREATE POLICY "pmg_design_bim_models_select" ON "pmg_design_bim_models" FOR SELECT USING (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL OR rls.is_design_member(department, NULL)));
DROP POLICY IF EXISTS "pmg_design_bim_models_insert" ON "pmg_design_bim_models";
CREATE POLICY "pmg_design_bim_models_insert" ON "pmg_design_bim_models" FOR INSERT WITH CHECK (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department) OR rls.is_design_member(department, NULL)));
DROP POLICY IF EXISTS "pmg_design_bim_models_update" ON "pmg_design_bim_models";
CREATE POLICY "pmg_design_bim_models_update" ON "pmg_design_bim_models" FOR UPDATE USING (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department) OR rls.is_design_member(department, NULL))) WITH CHECK (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department) OR rls.is_design_member(department, NULL)));
DROP POLICY IF EXISTS "pmg_design_bim_models_delete" ON "pmg_design_bim_models";
CREATE POLICY "pmg_design_bim_models_delete" ON "pmg_design_bim_models" FOR DELETE USING (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department)));

-- pmg_design_specs  [PROJECT  //  Architecture design-spec tracker]
ALTER TABLE "pmg_design_specs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_design_specs_select" ON "pmg_design_specs";
CREATE POLICY "pmg_design_specs_select" ON "pmg_design_specs" FOR SELECT USING (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL OR rls.is_design_member(department, NULL)));
DROP POLICY IF EXISTS "pmg_design_specs_insert" ON "pmg_design_specs";
CREATE POLICY "pmg_design_specs_insert" ON "pmg_design_specs" FOR INSERT WITH CHECK (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department) OR rls.is_design_member(department, NULL)));
DROP POLICY IF EXISTS "pmg_design_specs_update" ON "pmg_design_specs";
CREATE POLICY "pmg_design_specs_update" ON "pmg_design_specs" FOR UPDATE USING (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department) OR rls.is_design_member(department, NULL))) WITH CHECK (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department) OR rls.is_design_member(department, NULL)));
DROP POLICY IF EXISTS "pmg_design_specs_delete" ON "pmg_design_specs";
CREATE POLICY "pmg_design_specs_delete" ON "pmg_design_specs" FOR DELETE USING (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_design_hod(department)));


-- ═══ design_sub_departments (reference) ═══
-- design_sub_departments  [REFERENCE  //  the 5 design register sub-departments; PMG/ADMIN configurable]
ALTER TABLE "design_sub_departments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "design_sub_departments_select" ON "design_sub_departments";
CREATE POLICY "design_sub_departments_select" ON "design_sub_departments" FOR SELECT USING (rls.is_authenticated());
DROP POLICY IF EXISTS "design_sub_departments_insert" ON "design_sub_departments";
CREATE POLICY "design_sub_departments_insert" ON "design_sub_departments" FOR INSERT WITH CHECK (rls.is_admin() OR rls.is_pmg());
DROP POLICY IF EXISTS "design_sub_departments_update" ON "design_sub_departments";
CREATE POLICY "design_sub_departments_update" ON "design_sub_departments" FOR UPDATE USING (rls.is_admin() OR rls.is_pmg()) WITH CHECK (rls.is_admin() OR rls.is_pmg());
DROP POLICY IF EXISTS "design_sub_departments_delete" ON "design_sub_departments";
CREATE POLICY "design_sub_departments_delete" ON "design_sub_departments" FOR DELETE USING (rls.is_admin());

