-- Phase 5: refreshed rls.* helpers (adds rls.approval_visible) +
-- Cluster 2 (employee) RLS policies. Helpers use CREATE OR REPLACE so
-- re-applying them is safe. RLS is a backstop here: the HR routes/
-- services still query via the bypass client + the rbac.ts app-layer
-- checks; only code paths that adopt req.db get RLS filtering.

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

-- Grant EXECUTE to the app role (functions default to PUBLIC EXECUTE, this
-- is explicit belt-and-braces and harmless to re-run).
GRANT USAGE ON SCHEMA rls TO erp_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA rls TO erp_app;

-- GENERATED by prisma/rls/generate.ts -- do not edit by hand.
-- Cluster 2 (employee): 25 tables. Apply after 00_helpers.sql.

-- ============================ UP ============================

-- Legacy: drop the Employee SELECT policies from 20260821000000_enable_rls
-- (superseded by Employee_select; manager visibility stays app-layer).
DROP POLICY IF EXISTS "Employees can read own profile" ON "Employee";
DROP POLICY IF EXISTS "Managers can read direct reports" ON "Employee";
DROP POLICY IF EXISTS "HOD can read department members" ON "Employee";
DROP POLICY IF EXISTS "Admin and HR can read all employees" ON "Employee";

-- Employee  [EMPLOYEE]
ALTER TABLE "Employee" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Employee_select" ON "Employee";
CREATE POLICY "Employee_select" ON "Employee" FOR SELECT USING ("EMPNO" = rls.empno() OR rls.is_hr() OR rls.is_admin_dept());
DROP POLICY IF EXISTS "Employee_insert" ON "Employee";
CREATE POLICY "Employee_insert" ON "Employee" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "Employee_update" ON "Employee";
CREATE POLICY "Employee_update" ON "Employee" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "Employee_delete" ON "Employee";
CREATE POLICY "Employee_delete" ON "Employee" FOR DELETE USING (rls.is_hr());

-- payslips  [EMPLOYEE]
ALTER TABLE "payslips" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "payslips_select" ON "payslips";
CREATE POLICY "payslips_select" ON "payslips" FOR SELECT USING ("empNo" = rls.empno() OR rls.is_hr());
DROP POLICY IF EXISTS "payslips_insert" ON "payslips";
CREATE POLICY "payslips_insert" ON "payslips" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "payslips_update" ON "payslips";
CREATE POLICY "payslips_update" ON "payslips" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "payslips_delete" ON "payslips";
CREATE POLICY "payslips_delete" ON "payslips" FOR DELETE USING (rls.is_hr());

-- hr_salary_structures  [EMPLOYEE]
ALTER TABLE "hr_salary_structures" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_salary_structures_select" ON "hr_salary_structures";
CREATE POLICY "hr_salary_structures_select" ON "hr_salary_structures" FOR SELECT USING (employee_id = rls.empno() OR rls.is_hr());
DROP POLICY IF EXISTS "hr_salary_structures_insert" ON "hr_salary_structures";
CREATE POLICY "hr_salary_structures_insert" ON "hr_salary_structures" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_salary_structures_update" ON "hr_salary_structures";
CREATE POLICY "hr_salary_structures_update" ON "hr_salary_structures" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_salary_structures_delete" ON "hr_salary_structures";
CREATE POLICY "hr_salary_structures_delete" ON "hr_salary_structures" FOR DELETE USING (rls.is_hr());

-- hr_leave_balances  [EMPLOYEE]
ALTER TABLE "hr_leave_balances" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_leave_balances_select" ON "hr_leave_balances";
CREATE POLICY "hr_leave_balances_select" ON "hr_leave_balances" FOR SELECT USING (employee_id = rls.empno() OR rls.is_hr());
DROP POLICY IF EXISTS "hr_leave_balances_insert" ON "hr_leave_balances";
CREATE POLICY "hr_leave_balances_insert" ON "hr_leave_balances" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_leave_balances_update" ON "hr_leave_balances";
CREATE POLICY "hr_leave_balances_update" ON "hr_leave_balances" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_leave_balances_delete" ON "hr_leave_balances";
CREATE POLICY "hr_leave_balances_delete" ON "hr_leave_balances" FOR DELETE USING (rls.is_hr());

-- hr_leave_applications  [EMPLOYEE]
ALTER TABLE "hr_leave_applications" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_leave_applications_select" ON "hr_leave_applications";
CREATE POLICY "hr_leave_applications_select" ON "hr_leave_applications" FOR SELECT USING (employee_id = rls.empno() OR rls.is_hr());
DROP POLICY IF EXISTS "hr_leave_applications_insert" ON "hr_leave_applications";
CREATE POLICY "hr_leave_applications_insert" ON "hr_leave_applications" FOR INSERT WITH CHECK (rls.is_hr() OR employee_id = rls.empno());
DROP POLICY IF EXISTS "hr_leave_applications_update" ON "hr_leave_applications";
CREATE POLICY "hr_leave_applications_update" ON "hr_leave_applications" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_leave_applications_delete" ON "hr_leave_applications";
CREATE POLICY "hr_leave_applications_delete" ON "hr_leave_applications" FOR DELETE USING (rls.is_hr());

-- hr_leave_accrual_logs  [EMPLOYEE]
ALTER TABLE "hr_leave_accrual_logs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_leave_accrual_logs_select" ON "hr_leave_accrual_logs";
CREATE POLICY "hr_leave_accrual_logs_select" ON "hr_leave_accrual_logs" FOR SELECT USING (employee_id = rls.empno() OR rls.is_hr());
DROP POLICY IF EXISTS "hr_leave_accrual_logs_insert" ON "hr_leave_accrual_logs";
CREATE POLICY "hr_leave_accrual_logs_insert" ON "hr_leave_accrual_logs" FOR INSERT WITH CHECK (rls.is_hr());

-- hr_comp_off_credits  [EMPLOYEE]
ALTER TABLE "hr_comp_off_credits" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_comp_off_credits_select" ON "hr_comp_off_credits";
CREATE POLICY "hr_comp_off_credits_select" ON "hr_comp_off_credits" FOR SELECT USING (employee_id = rls.empno() OR rls.is_hr());
DROP POLICY IF EXISTS "hr_comp_off_credits_insert" ON "hr_comp_off_credits";
CREATE POLICY "hr_comp_off_credits_insert" ON "hr_comp_off_credits" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_comp_off_credits_update" ON "hr_comp_off_credits";
CREATE POLICY "hr_comp_off_credits_update" ON "hr_comp_off_credits" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_comp_off_credits_delete" ON "hr_comp_off_credits";
CREATE POLICY "hr_comp_off_credits_delete" ON "hr_comp_off_credits" FOR DELETE USING (rls.is_hr());

-- hr_attendance_records  [EMPLOYEE]
ALTER TABLE "hr_attendance_records" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_attendance_records_select" ON "hr_attendance_records";
CREATE POLICY "hr_attendance_records_select" ON "hr_attendance_records" FOR SELECT USING (employee_id = rls.empno() OR rls.is_hr());
DROP POLICY IF EXISTS "hr_attendance_records_insert" ON "hr_attendance_records";
CREATE POLICY "hr_attendance_records_insert" ON "hr_attendance_records" FOR INSERT WITH CHECK (rls.is_hr() OR employee_id = rls.empno());
DROP POLICY IF EXISTS "hr_attendance_records_update" ON "hr_attendance_records";
CREATE POLICY "hr_attendance_records_update" ON "hr_attendance_records" FOR UPDATE USING (rls.is_hr() OR employee_id = rls.empno()) WITH CHECK (rls.is_hr() OR employee_id = rls.empno());
DROP POLICY IF EXISTS "hr_attendance_records_delete" ON "hr_attendance_records";
CREATE POLICY "hr_attendance_records_delete" ON "hr_attendance_records" FOR DELETE USING (rls.is_hr());

-- hr_employee_documents  [EMPLOYEE]
ALTER TABLE "hr_employee_documents" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_employee_documents_select" ON "hr_employee_documents";
CREATE POLICY "hr_employee_documents_select" ON "hr_employee_documents" FOR SELECT USING (employee_id = rls.empno() OR rls.is_hr());
DROP POLICY IF EXISTS "hr_employee_documents_insert" ON "hr_employee_documents";
CREATE POLICY "hr_employee_documents_insert" ON "hr_employee_documents" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_employee_documents_update" ON "hr_employee_documents";
CREATE POLICY "hr_employee_documents_update" ON "hr_employee_documents" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_employee_documents_delete" ON "hr_employee_documents";
CREATE POLICY "hr_employee_documents_delete" ON "hr_employee_documents" FOR DELETE USING (rls.is_hr());

-- hr_grievances  [EMPLOYEE]
ALTER TABLE "hr_grievances" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_grievances_select" ON "hr_grievances";
CREATE POLICY "hr_grievances_select" ON "hr_grievances" FOR SELECT USING (employee_id = rls.empno() OR rls.is_hr());
DROP POLICY IF EXISTS "hr_grievances_insert" ON "hr_grievances";
CREATE POLICY "hr_grievances_insert" ON "hr_grievances" FOR INSERT WITH CHECK (rls.is_hr() OR employee_id = rls.empno());
DROP POLICY IF EXISTS "hr_grievances_update" ON "hr_grievances";
CREATE POLICY "hr_grievances_update" ON "hr_grievances" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_grievances_delete" ON "hr_grievances";
CREATE POLICY "hr_grievances_delete" ON "hr_grievances" FOR DELETE USING (rls.is_hr());

-- hr_notifications  [EMPLOYEE]
ALTER TABLE "hr_notifications" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_notifications_select" ON "hr_notifications";
CREATE POLICY "hr_notifications_select" ON "hr_notifications" FOR SELECT USING (recipient_employee_id = rls.empno() OR rls.is_hr());
DROP POLICY IF EXISTS "hr_notifications_insert" ON "hr_notifications";
CREATE POLICY "hr_notifications_insert" ON "hr_notifications" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_notifications_update" ON "hr_notifications";
CREATE POLICY "hr_notifications_update" ON "hr_notifications" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_notifications_delete" ON "hr_notifications";
CREATE POLICY "hr_notifications_delete" ON "hr_notifications" FOR DELETE USING (rls.is_hr());

-- hr_policy_acknowledgments  [EMPLOYEE]
ALTER TABLE "hr_policy_acknowledgments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_policy_acknowledgments_select" ON "hr_policy_acknowledgments";
CREATE POLICY "hr_policy_acknowledgments_select" ON "hr_policy_acknowledgments" FOR SELECT USING (employee_id = rls.empno() OR rls.is_hr());
DROP POLICY IF EXISTS "hr_policy_acknowledgments_insert" ON "hr_policy_acknowledgments";
CREATE POLICY "hr_policy_acknowledgments_insert" ON "hr_policy_acknowledgments" FOR INSERT WITH CHECK (rls.is_hr() OR employee_id = rls.empno());

-- hr_approval_requests  [EMPLOYEE]
ALTER TABLE "hr_approval_requests" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_approval_requests_select" ON "hr_approval_requests";
CREATE POLICY "hr_approval_requests_select" ON "hr_approval_requests" FOR SELECT USING (rls.approval_visible(id));
DROP POLICY IF EXISTS "hr_approval_requests_insert" ON "hr_approval_requests";
CREATE POLICY "hr_approval_requests_insert" ON "hr_approval_requests" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_approval_requests_update" ON "hr_approval_requests";
CREATE POLICY "hr_approval_requests_update" ON "hr_approval_requests" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_approval_requests_delete" ON "hr_approval_requests";
CREATE POLICY "hr_approval_requests_delete" ON "hr_approval_requests" FOR DELETE USING (rls.is_hr());

-- hr_approval_steps  [EMPLOYEE]
ALTER TABLE "hr_approval_steps" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_approval_steps_select" ON "hr_approval_steps";
CREATE POLICY "hr_approval_steps_select" ON "hr_approval_steps" FOR SELECT USING (rls.approval_visible(approval_request_id));
DROP POLICY IF EXISTS "hr_approval_steps_insert" ON "hr_approval_steps";
CREATE POLICY "hr_approval_steps_insert" ON "hr_approval_steps" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_approval_steps_update" ON "hr_approval_steps";
CREATE POLICY "hr_approval_steps_update" ON "hr_approval_steps" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_approval_steps_delete" ON "hr_approval_steps";
CREATE POLICY "hr_approval_steps_delete" ON "hr_approval_steps" FOR DELETE USING (rls.is_hr());

-- OnboardingSubmission  [EMPLOYEE]
ALTER TABLE "OnboardingSubmission" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "OnboardingSubmission_select" ON "OnboardingSubmission";
CREATE POLICY "OnboardingSubmission_select" ON "OnboardingSubmission" FOR SELECT USING (rls.is_hr());
DROP POLICY IF EXISTS "OnboardingSubmission_insert" ON "OnboardingSubmission";
CREATE POLICY "OnboardingSubmission_insert" ON "OnboardingSubmission" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "OnboardingSubmission_update" ON "OnboardingSubmission";
CREATE POLICY "OnboardingSubmission_update" ON "OnboardingSubmission" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "OnboardingSubmission_delete" ON "OnboardingSubmission";
CREATE POLICY "OnboardingSubmission_delete" ON "OnboardingSubmission" FOR DELETE USING (rls.is_hr());

-- ESISubmission  [EMPLOYEE]
ALTER TABLE "ESISubmission" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ESISubmission_select" ON "ESISubmission";
CREATE POLICY "ESISubmission_select" ON "ESISubmission" FOR SELECT USING (rls.is_hr());
DROP POLICY IF EXISTS "ESISubmission_insert" ON "ESISubmission";
CREATE POLICY "ESISubmission_insert" ON "ESISubmission" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "ESISubmission_update" ON "ESISubmission";
CREATE POLICY "ESISubmission_update" ON "ESISubmission" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "ESISubmission_delete" ON "ESISubmission";
CREATE POLICY "ESISubmission_delete" ON "ESISubmission" FOR DELETE USING (rls.is_hr());

-- EPFSubmission  [EMPLOYEE]
ALTER TABLE "EPFSubmission" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "EPFSubmission_select" ON "EPFSubmission";
CREATE POLICY "EPFSubmission_select" ON "EPFSubmission" FOR SELECT USING (rls.is_hr());
DROP POLICY IF EXISTS "EPFSubmission_insert" ON "EPFSubmission";
CREATE POLICY "EPFSubmission_insert" ON "EPFSubmission" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "EPFSubmission_update" ON "EPFSubmission";
CREATE POLICY "EPFSubmission_update" ON "EPFSubmission" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "EPFSubmission_delete" ON "EPFSubmission";
CREATE POLICY "EPFSubmission_delete" ON "EPFSubmission" FOR DELETE USING (rls.is_hr());

-- NominationSubmission  [EMPLOYEE]
ALTER TABLE "NominationSubmission" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "NominationSubmission_select" ON "NominationSubmission";
CREATE POLICY "NominationSubmission_select" ON "NominationSubmission" FOR SELECT USING (rls.is_hr());
DROP POLICY IF EXISTS "NominationSubmission_insert" ON "NominationSubmission";
CREATE POLICY "NominationSubmission_insert" ON "NominationSubmission" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "NominationSubmission_update" ON "NominationSubmission";
CREATE POLICY "NominationSubmission_update" ON "NominationSubmission" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "NominationSubmission_delete" ON "NominationSubmission";
CREATE POLICY "NominationSubmission_delete" ON "NominationSubmission" FOR DELETE USING (rls.is_hr());

-- ExitClearance  [EMPLOYEE]
ALTER TABLE "ExitClearance" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ExitClearance_select" ON "ExitClearance";
CREATE POLICY "ExitClearance_select" ON "ExitClearance" FOR SELECT USING ("empNo" = rls.empno() OR rls.is_hr());
DROP POLICY IF EXISTS "ExitClearance_insert" ON "ExitClearance";
CREATE POLICY "ExitClearance_insert" ON "ExitClearance" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "ExitClearance_update" ON "ExitClearance";
CREATE POLICY "ExitClearance_update" ON "ExitClearance" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "ExitClearance_delete" ON "ExitClearance";
CREATE POLICY "ExitClearance_delete" ON "ExitClearance" FOR DELETE USING (rls.is_hr());

-- ExitFeedback  [EMPLOYEE]
ALTER TABLE "ExitFeedback" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ExitFeedback_select" ON "ExitFeedback";
CREATE POLICY "ExitFeedback_select" ON "ExitFeedback" FOR SELECT USING ("empNo" = rls.empno() OR rls.is_hr());
DROP POLICY IF EXISTS "ExitFeedback_insert" ON "ExitFeedback";
CREATE POLICY "ExitFeedback_insert" ON "ExitFeedback" FOR INSERT WITH CHECK (rls.is_hr() OR "empNo" = rls.empno());
DROP POLICY IF EXISTS "ExitFeedback_update" ON "ExitFeedback";
CREATE POLICY "ExitFeedback_update" ON "ExitFeedback" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "ExitFeedback_delete" ON "ExitFeedback";
CREATE POLICY "ExitFeedback_delete" ON "ExitFeedback" FOR DELETE USING (rls.is_hr());

-- OfferLetter  [EMPLOYEE]
ALTER TABLE "OfferLetter" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "OfferLetter_select" ON "OfferLetter";
CREATE POLICY "OfferLetter_select" ON "OfferLetter" FOR SELECT USING (rls.is_hr());
DROP POLICY IF EXISTS "OfferLetter_insert" ON "OfferLetter";
CREATE POLICY "OfferLetter_insert" ON "OfferLetter" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "OfferLetter_update" ON "OfferLetter";
CREATE POLICY "OfferLetter_update" ON "OfferLetter" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "OfferLetter_delete" ON "OfferLetter";
CREATE POLICY "OfferLetter_delete" ON "OfferLetter" FOR DELETE USING (rls.is_hr());

-- AssetAssignment  [EMPLOYEE]
ALTER TABLE "AssetAssignment" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "AssetAssignment_select" ON "AssetAssignment";
CREATE POLICY "AssetAssignment_select" ON "AssetAssignment" FOR SELECT USING ("employeeId" = rls.empno() OR rls.is_hr());
DROP POLICY IF EXISTS "AssetAssignment_insert" ON "AssetAssignment";
CREATE POLICY "AssetAssignment_insert" ON "AssetAssignment" FOR INSERT WITH CHECK (rls.is_admin_dept() OR rls.is_admin());
DROP POLICY IF EXISTS "AssetAssignment_update" ON "AssetAssignment";
CREATE POLICY "AssetAssignment_update" ON "AssetAssignment" FOR UPDATE USING (rls.is_admin_dept() OR rls.is_admin()) WITH CHECK (rls.is_admin_dept() OR rls.is_admin());
DROP POLICY IF EXISTS "AssetAssignment_delete" ON "AssetAssignment";
CREATE POLICY "AssetAssignment_delete" ON "AssetAssignment" FOR DELETE USING (rls.is_admin_dept() OR rls.is_admin());

-- ITAssetDetail  [EMPLOYEE]
ALTER TABLE "ITAssetDetail" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ITAssetDetail_select" ON "ITAssetDetail";
CREATE POLICY "ITAssetDetail_select" ON "ITAssetDetail" FOR SELECT USING (EXISTS (SELECT 1 FROM "AssetAssignment" pp WHERE pp.id = "ITAssetDetail"."assetAssignmentId" AND ("employeeId" = rls.empno() OR rls.is_hr())));
DROP POLICY IF EXISTS "ITAssetDetail_insert" ON "ITAssetDetail";
CREATE POLICY "ITAssetDetail_insert" ON "ITAssetDetail" FOR INSERT WITH CHECK (rls.is_admin_dept() OR rls.is_admin());
DROP POLICY IF EXISTS "ITAssetDetail_update" ON "ITAssetDetail";
CREATE POLICY "ITAssetDetail_update" ON "ITAssetDetail" FOR UPDATE USING (rls.is_admin_dept() OR rls.is_admin()) WITH CHECK (rls.is_admin_dept() OR rls.is_admin());
DROP POLICY IF EXISTS "ITAssetDetail_delete" ON "ITAssetDetail";
CREATE POLICY "ITAssetDetail_delete" ON "ITAssetDetail" FOR DELETE USING (rls.is_admin_dept() OR rls.is_admin());

-- VendorAssetRecord  [EMPLOYEE]
ALTER TABLE "VendorAssetRecord" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "VendorAssetRecord_select" ON "VendorAssetRecord";
CREATE POLICY "VendorAssetRecord_select" ON "VendorAssetRecord" FOR SELECT USING (rls.is_admin_dept() OR rls.is_admin());
DROP POLICY IF EXISTS "VendorAssetRecord_insert" ON "VendorAssetRecord";
CREATE POLICY "VendorAssetRecord_insert" ON "VendorAssetRecord" FOR INSERT WITH CHECK (rls.is_admin_dept() OR rls.is_admin());
DROP POLICY IF EXISTS "VendorAssetRecord_update" ON "VendorAssetRecord";
CREATE POLICY "VendorAssetRecord_update" ON "VendorAssetRecord" FOR UPDATE USING (rls.is_admin_dept() OR rls.is_admin()) WITH CHECK (rls.is_admin_dept() OR rls.is_admin());
DROP POLICY IF EXISTS "VendorAssetRecord_delete" ON "VendorAssetRecord";
CREATE POLICY "VendorAssetRecord_delete" ON "VendorAssetRecord" FOR DELETE USING (rls.is_admin_dept() OR rls.is_admin());

-- GeneralAssetDetail  [EMPLOYEE]
ALTER TABLE "GeneralAssetDetail" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "GeneralAssetDetail_select" ON "GeneralAssetDetail";
CREATE POLICY "GeneralAssetDetail_select" ON "GeneralAssetDetail" FOR SELECT USING (EXISTS (SELECT 1 FROM "VendorAssetRecord" pp WHERE pp.id = "GeneralAssetDetail"."vendorAssetRecordId" AND (rls.is_admin_dept() OR rls.is_admin())));
DROP POLICY IF EXISTS "GeneralAssetDetail_insert" ON "GeneralAssetDetail";
CREATE POLICY "GeneralAssetDetail_insert" ON "GeneralAssetDetail" FOR INSERT WITH CHECK (rls.is_admin_dept() OR rls.is_admin());
DROP POLICY IF EXISTS "GeneralAssetDetail_update" ON "GeneralAssetDetail";
CREATE POLICY "GeneralAssetDetail_update" ON "GeneralAssetDetail" FOR UPDATE USING (rls.is_admin_dept() OR rls.is_admin()) WITH CHECK (rls.is_admin_dept() OR rls.is_admin());
DROP POLICY IF EXISTS "GeneralAssetDetail_delete" ON "GeneralAssetDetail";
CREATE POLICY "GeneralAssetDetail_delete" ON "GeneralAssetDetail" FOR DELETE USING (rls.is_admin_dept() OR rls.is_admin());

