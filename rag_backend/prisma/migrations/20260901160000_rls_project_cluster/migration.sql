-- Phase 4: RLS helper functions + Cluster 1 (project) policies.
-- Generated from prisma/rls/helpers.sql + prisma/rls/generated/01_project.sql
-- RLS is inert until routes move to the erp_app-backed req.db client;
-- the global postgres connection has BYPASSRLS and is unaffected.

-- RLS helper functions. Stable across the whole rollout; the per-cluster
-- policy files depend on these. Idempotent (CREATE OR REPLACE / IF NOT
-- EXISTS). Applied once, before the first cluster's policies.
--
-- All functions are STABLE (not VOLATILE) so the planner can cache them
-- per statement, and read request.jwt.claims which the RLS Prisma client
-- sets via set_config(..., true) at the top of every transaction.

-- Legacy: drop the pmg_projects SELECT policy from 20260821000000_enable_rls
-- (superseded by pmg_projects_select). Employee/User legacy policies are
-- dropped in their own clusters.
DROP POLICY IF EXISTS "All users can view PMG projects" ON "pmg_projects";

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

-- Grant EXECUTE to the app role (functions default to PUBLIC EXECUTE, this
-- is explicit belt-and-braces and harmless to re-run).
GRANT USAGE ON SCHEMA rls TO erp_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA rls TO erp_app;

-- GENERATED by prisma/rls/generate.ts -- do not edit by hand.
-- Cluster 1 (project): 14 tables. Apply after 00_helpers.sql.

-- ============================ UP ============================

-- pmg_projects  [PROJECT  //  project list is not secret; full detail still gated via children]
ALTER TABLE "pmg_projects" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_projects_select" ON "pmg_projects";
CREATE POLICY "pmg_projects_select" ON "pmg_projects" FOR SELECT USING (rls.is_authenticated());
DROP POLICY IF EXISTS "pmg_projects_insert" ON "pmg_projects";
CREATE POLICY "pmg_projects_insert" ON "pmg_projects" FOR INSERT WITH CHECK (rls.is_pmg() OR rls.is_admin());
DROP POLICY IF EXISTS "pmg_projects_update" ON "pmg_projects";
CREATE POLICY "pmg_projects_update" ON "pmg_projects" FOR UPDATE USING (rls.is_pmg() OR rls.is_admin()) WITH CHECK (rls.is_pmg() OR rls.is_admin());
DROP POLICY IF EXISTS "pmg_projects_delete" ON "pmg_projects";
CREATE POLICY "pmg_projects_delete" ON "pmg_projects" FOR DELETE USING (rls.is_pmg() OR rls.is_admin());

-- pmg_project_access  [PROJECT  //  PMG grants; the grantee's reporting manager (HOD) may toggle is_active]
ALTER TABLE "pmg_project_access" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_project_access_select" ON "pmg_project_access";
CREATE POLICY "pmg_project_access_select" ON "pmg_project_access" FOR SELECT USING (employee_id = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR EXISTS (SELECT 1 FROM "Employee" e WHERE e."EMPNO" = pmg_project_access.employee_id AND e."reportingManagerId" = rls.empno()));
DROP POLICY IF EXISTS "pmg_project_access_insert" ON "pmg_project_access";
CREATE POLICY "pmg_project_access_insert" ON "pmg_project_access" FOR INSERT WITH CHECK (rls.is_pmg() OR rls.is_admin());
DROP POLICY IF EXISTS "pmg_project_access_update" ON "pmg_project_access";
CREATE POLICY "pmg_project_access_update" ON "pmg_project_access" FOR UPDATE USING (rls.is_pmg() OR rls.is_admin() OR EXISTS (SELECT 1 FROM "Employee" e WHERE e."EMPNO" = pmg_project_access.employee_id AND e."reportingManagerId" = rls.empno())) WITH CHECK (rls.is_pmg() OR rls.is_admin() OR EXISTS (SELECT 1 FROM "Employee" e WHERE e."EMPNO" = pmg_project_access.employee_id AND e."reportingManagerId" = rls.empno()));
DROP POLICY IF EXISTS "pmg_project_access_delete" ON "pmg_project_access";
CREATE POLICY "pmg_project_access_delete" ON "pmg_project_access" FOR DELETE USING (rls.is_pmg() OR rls.is_admin());

-- pmg_project_assignments  [PROJECT]
ALTER TABLE "pmg_project_assignments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_project_assignments_select" ON "pmg_project_assignments";
CREATE POLICY "pmg_project_assignments_select" ON "pmg_project_assignments" FOR SELECT USING (rls.project_visible(project_id));
DROP POLICY IF EXISTS "pmg_project_assignments_insert" ON "pmg_project_assignments";
CREATE POLICY "pmg_project_assignments_insert" ON "pmg_project_assignments" FOR INSERT WITH CHECK (rls.is_pmg() OR rls.is_admin());
DROP POLICY IF EXISTS "pmg_project_assignments_update" ON "pmg_project_assignments";
CREATE POLICY "pmg_project_assignments_update" ON "pmg_project_assignments" FOR UPDATE USING (rls.is_pmg() OR rls.is_admin()) WITH CHECK (rls.is_pmg() OR rls.is_admin());
DROP POLICY IF EXISTS "pmg_project_assignments_delete" ON "pmg_project_assignments";
CREATE POLICY "pmg_project_assignments_delete" ON "pmg_project_assignments" FOR DELETE USING (rls.is_pmg() OR rls.is_admin());

-- pmg_scrum_tasks  [PROJECT]
ALTER TABLE "pmg_scrum_tasks" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_scrum_tasks_select" ON "pmg_scrum_tasks";
CREATE POLICY "pmg_scrum_tasks_select" ON "pmg_scrum_tasks" FOR SELECT USING (rls.project_visible(project_id));
DROP POLICY IF EXISTS "pmg_scrum_tasks_insert" ON "pmg_scrum_tasks";
CREATE POLICY "pmg_scrum_tasks_insert" ON "pmg_scrum_tasks" FOR INSERT WITH CHECK (rls.project_editable(project_id));
DROP POLICY IF EXISTS "pmg_scrum_tasks_update" ON "pmg_scrum_tasks";
CREATE POLICY "pmg_scrum_tasks_update" ON "pmg_scrum_tasks" FOR UPDATE USING (rls.project_editable(project_id)) WITH CHECK (rls.project_editable(project_id));
DROP POLICY IF EXISTS "pmg_scrum_tasks_delete" ON "pmg_scrum_tasks";
CREATE POLICY "pmg_scrum_tasks_delete" ON "pmg_scrum_tasks" FOR DELETE USING (rls.project_editable(project_id));

-- pmg_premortems  [PROJECT]
ALTER TABLE "pmg_premortems" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_premortems_select" ON "pmg_premortems";
CREATE POLICY "pmg_premortems_select" ON "pmg_premortems" FOR SELECT USING (rls.project_visible(project_id));
DROP POLICY IF EXISTS "pmg_premortems_insert" ON "pmg_premortems";
CREATE POLICY "pmg_premortems_insert" ON "pmg_premortems" FOR INSERT WITH CHECK (rls.project_editable(project_id));
DROP POLICY IF EXISTS "pmg_premortems_update" ON "pmg_premortems";
CREATE POLICY "pmg_premortems_update" ON "pmg_premortems" FOR UPDATE USING (rls.project_editable(project_id)) WITH CHECK (rls.project_editable(project_id));
DROP POLICY IF EXISTS "pmg_premortems_delete" ON "pmg_premortems";
CREATE POLICY "pmg_premortems_delete" ON "pmg_premortems" FOR DELETE USING (rls.project_editable(project_id));

-- pmg_www_items  [PROJECT]
ALTER TABLE "pmg_www_items" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_www_items_select" ON "pmg_www_items";
CREATE POLICY "pmg_www_items_select" ON "pmg_www_items" FOR SELECT USING (rls.project_visible(project_id));
DROP POLICY IF EXISTS "pmg_www_items_insert" ON "pmg_www_items";
CREATE POLICY "pmg_www_items_insert" ON "pmg_www_items" FOR INSERT WITH CHECK (rls.project_editable(project_id));
DROP POLICY IF EXISTS "pmg_www_items_update" ON "pmg_www_items";
CREATE POLICY "pmg_www_items_update" ON "pmg_www_items" FOR UPDATE USING (rls.project_editable(project_id)) WITH CHECK (rls.project_editable(project_id));
DROP POLICY IF EXISTS "pmg_www_items_delete" ON "pmg_www_items";
CREATE POLICY "pmg_www_items_delete" ON "pmg_www_items" FOR DELETE USING (rls.project_editable(project_id));

-- pmg_deliverables  [PROJECT]
ALTER TABLE "pmg_deliverables" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_deliverables_select" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_select" ON "pmg_deliverables" FOR SELECT USING (rls.project_visible(project_id));
DROP POLICY IF EXISTS "pmg_deliverables_insert" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_insert" ON "pmg_deliverables" FOR INSERT WITH CHECK (rls.project_editable(project_id));
DROP POLICY IF EXISTS "pmg_deliverables_update" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_update" ON "pmg_deliverables" FOR UPDATE USING (rls.project_editable(project_id)) WITH CHECK (rls.project_editable(project_id));
DROP POLICY IF EXISTS "pmg_deliverables_delete" ON "pmg_deliverables";
CREATE POLICY "pmg_deliverables_delete" ON "pmg_deliverables" FOR DELETE USING (rls.project_editable(project_id));

-- pmg_hod_weekly_updates  [PROJECT]
ALTER TABLE "pmg_hod_weekly_updates" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_hod_weekly_updates_select" ON "pmg_hod_weekly_updates";
CREATE POLICY "pmg_hod_weekly_updates_select" ON "pmg_hod_weekly_updates" FOR SELECT USING (rls.project_visible(project_id));
DROP POLICY IF EXISTS "pmg_hod_weekly_updates_insert" ON "pmg_hod_weekly_updates";
CREATE POLICY "pmg_hod_weekly_updates_insert" ON "pmg_hod_weekly_updates" FOR INSERT WITH CHECK (rls.project_editable(project_id));
DROP POLICY IF EXISTS "pmg_hod_weekly_updates_update" ON "pmg_hod_weekly_updates";
CREATE POLICY "pmg_hod_weekly_updates_update" ON "pmg_hod_weekly_updates" FOR UPDATE USING (rls.project_editable(project_id)) WITH CHECK (rls.project_editable(project_id));
DROP POLICY IF EXISTS "pmg_hod_weekly_updates_delete" ON "pmg_hod_weekly_updates";
CREATE POLICY "pmg_hod_weekly_updates_delete" ON "pmg_hod_weekly_updates" FOR DELETE USING (rls.project_editable(project_id));

-- pmg_delivery_head_remarks  [PROJECT  //  delivery head owns these remarks]
ALTER TABLE "pmg_delivery_head_remarks" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_delivery_head_remarks_select" ON "pmg_delivery_head_remarks";
CREATE POLICY "pmg_delivery_head_remarks_select" ON "pmg_delivery_head_remarks" FOR SELECT USING (rls.project_visible(project_id));
DROP POLICY IF EXISTS "pmg_delivery_head_remarks_insert" ON "pmg_delivery_head_remarks";
CREATE POLICY "pmg_delivery_head_remarks_insert" ON "pmg_delivery_head_remarks" FOR INSERT WITH CHECK (rls.is_delivery() OR rls.project_editable(project_id));
DROP POLICY IF EXISTS "pmg_delivery_head_remarks_update" ON "pmg_delivery_head_remarks";
CREATE POLICY "pmg_delivery_head_remarks_update" ON "pmg_delivery_head_remarks" FOR UPDATE USING (rls.is_delivery() OR rls.project_editable(project_id)) WITH CHECK (rls.is_delivery() OR rls.project_editable(project_id));
DROP POLICY IF EXISTS "pmg_delivery_head_remarks_delete" ON "pmg_delivery_head_remarks";
CREATE POLICY "pmg_delivery_head_remarks_delete" ON "pmg_delivery_head_remarks" FOR DELETE USING (rls.is_delivery() OR rls.project_editable(project_id));

-- pmg_billing_collection_entries  [PROJECT_FINANCIAL]
ALTER TABLE "pmg_billing_collection_entries" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_billing_collection_entries_select" ON "pmg_billing_collection_entries";
CREATE POLICY "pmg_billing_collection_entries_select" ON "pmg_billing_collection_entries" FOR SELECT USING (rls.project_visible(project_id, 'Financials'));
DROP POLICY IF EXISTS "pmg_billing_collection_entries_insert" ON "pmg_billing_collection_entries";
CREATE POLICY "pmg_billing_collection_entries_insert" ON "pmg_billing_collection_entries" FOR INSERT WITH CHECK (rls.project_financial_editable(project_id));
DROP POLICY IF EXISTS "pmg_billing_collection_entries_update" ON "pmg_billing_collection_entries";
CREATE POLICY "pmg_billing_collection_entries_update" ON "pmg_billing_collection_entries" FOR UPDATE USING (rls.project_financial_editable(project_id)) WITH CHECK (rls.project_financial_editable(project_id));
DROP POLICY IF EXISTS "pmg_billing_collection_entries_delete" ON "pmg_billing_collection_entries";
CREATE POLICY "pmg_billing_collection_entries_delete" ON "pmg_billing_collection_entries" FOR DELETE USING (rls.project_financial_editable(project_id));

-- pmg_billing_collection_months  [PROJECT_FINANCIAL]
ALTER TABLE "pmg_billing_collection_months" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_billing_collection_months_select" ON "pmg_billing_collection_months";
CREATE POLICY "pmg_billing_collection_months_select" ON "pmg_billing_collection_months" FOR SELECT USING (EXISTS (SELECT 1 FROM "pmg_billing_collection_entries" pp WHERE pp.id = "pmg_billing_collection_months".entry_id AND (rls.project_visible(pp.project_id, 'Financials'))));
DROP POLICY IF EXISTS "pmg_billing_collection_months_insert" ON "pmg_billing_collection_months";
CREATE POLICY "pmg_billing_collection_months_insert" ON "pmg_billing_collection_months" FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM "pmg_billing_collection_entries" pp WHERE pp.id = "pmg_billing_collection_months".entry_id AND (rls.project_financial_editable(pp.project_id))));
DROP POLICY IF EXISTS "pmg_billing_collection_months_update" ON "pmg_billing_collection_months";
CREATE POLICY "pmg_billing_collection_months_update" ON "pmg_billing_collection_months" FOR UPDATE USING (EXISTS (SELECT 1 FROM "pmg_billing_collection_entries" pp WHERE pp.id = "pmg_billing_collection_months".entry_id AND (rls.project_financial_editable(pp.project_id)))) WITH CHECK (EXISTS (SELECT 1 FROM "pmg_billing_collection_entries" pp WHERE pp.id = "pmg_billing_collection_months".entry_id AND (rls.project_financial_editable(pp.project_id))));
DROP POLICY IF EXISTS "pmg_billing_collection_months_delete" ON "pmg_billing_collection_months";
CREATE POLICY "pmg_billing_collection_months_delete" ON "pmg_billing_collection_months" FOR DELETE USING (EXISTS (SELECT 1 FROM "pmg_billing_collection_entries" pp WHERE pp.id = "pmg_billing_collection_months".entry_id AND (rls.project_financial_editable(pp.project_id))));

-- project_finance_records  [PROJECT_FINANCIAL]
ALTER TABLE "project_finance_records" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "project_finance_records_select" ON "project_finance_records";
CREATE POLICY "project_finance_records_select" ON "project_finance_records" FOR SELECT USING (rls.project_visible(project_id, 'Financials'));
DROP POLICY IF EXISTS "project_finance_records_insert" ON "project_finance_records";
CREATE POLICY "project_finance_records_insert" ON "project_finance_records" FOR INSERT WITH CHECK (rls.project_financial_editable(project_id));
DROP POLICY IF EXISTS "project_finance_records_update" ON "project_finance_records";
CREATE POLICY "project_finance_records_update" ON "project_finance_records" FOR UPDATE USING (rls.project_financial_editable(project_id)) WITH CHECK (rls.project_financial_editable(project_id));
DROP POLICY IF EXISTS "project_finance_records_delete" ON "project_finance_records";
CREATE POLICY "project_finance_records_delete" ON "project_finance_records" FOR DELETE USING (rls.project_financial_editable(project_id));

-- data_flags  [PROJECT  //  polymorphic entityType/entityId; coarse until entity resolution added]
ALTER TABLE "data_flags" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "data_flags_select" ON "data_flags";
CREATE POLICY "data_flags_select" ON "data_flags" FOR SELECT USING (rls.is_authenticated());
DROP POLICY IF EXISTS "data_flags_insert" ON "data_flags";
CREATE POLICY "data_flags_insert" ON "data_flags" FOR INSERT WITH CHECK (rls.is_authenticated());
DROP POLICY IF EXISTS "data_flags_update" ON "data_flags";
CREATE POLICY "data_flags_update" ON "data_flags" FOR UPDATE USING (rls.is_pmg() OR rls.is_admin() OR "flaggedBy" = rls.empno()) WITH CHECK (rls.is_pmg() OR rls.is_admin() OR "flaggedBy" = rls.empno());
DROP POLICY IF EXISTS "data_flags_delete" ON "data_flags";
CREATE POLICY "data_flags_delete" ON "data_flags" FOR DELETE USING (rls.is_pmg() OR rls.is_admin());

-- travel_claims  [PROJECT_FINANCIAL  //  seed data / no real project FK yet; deny-all until Finance phase remaps it]
ALTER TABLE "travel_claims" ENABLE ROW LEVEL SECURITY;
-- deny-all: RLS on, no policy (only a BYPASSRLS role touches this)

