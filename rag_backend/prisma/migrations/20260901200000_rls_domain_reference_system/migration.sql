-- Phase 8: RLS Cluster 3 (domain: vendor/export/inquiry) + Cluster 4
-- (reference/system). Completes RLS coverage. BACKSTOP only: the
-- vendor/export dashboards, auth, chat and personalization routes
-- keep using the bypass client; vendor token routes MUST stay on
-- bypass (pre-auth by design).

-- Legacy User SELECT policies from 20260821000000_enable_rls
DROP POLICY IF EXISTS "Users can read own data" ON "User";
DROP POLICY IF EXISTS "Admin and HR can read all users" ON "User";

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
-- Cluster 3 (domain): 15 tables. Apply after 00_helpers.sql.

-- ============================ UP ============================

-- vendors  [DOMAIN]
ALTER TABLE "vendors" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "vendors_select" ON "vendors";
CREATE POLICY "vendors_select" ON "vendors" FOR SELECT USING (rls.dept() = 'dept-procurement' OR rls.is_admin());
DROP POLICY IF EXISTS "vendors_insert" ON "vendors";
CREATE POLICY "vendors_insert" ON "vendors" FOR INSERT WITH CHECK (rls.dept() = 'dept-procurement' OR rls.is_admin());
DROP POLICY IF EXISTS "vendors_update" ON "vendors";
CREATE POLICY "vendors_update" ON "vendors" FOR UPDATE USING (rls.dept() = 'dept-procurement' OR rls.is_admin()) WITH CHECK (rls.dept() = 'dept-procurement' OR rls.is_admin());
DROP POLICY IF EXISTS "vendors_delete" ON "vendors";
CREATE POLICY "vendors_delete" ON "vendors" FOR DELETE USING (rls.dept() = 'dept-procurement' OR rls.is_admin());

-- vendor_registration_requests  [DOMAIN]
ALTER TABLE "vendor_registration_requests" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "vendor_registration_requests_select" ON "vendor_registration_requests";
CREATE POLICY "vendor_registration_requests_select" ON "vendor_registration_requests" FOR SELECT USING (rls.dept() = 'dept-procurement' OR rls.is_admin());
DROP POLICY IF EXISTS "vendor_registration_requests_insert" ON "vendor_registration_requests";
CREATE POLICY "vendor_registration_requests_insert" ON "vendor_registration_requests" FOR INSERT WITH CHECK (rls.dept() = 'dept-procurement' OR rls.is_admin());
DROP POLICY IF EXISTS "vendor_registration_requests_update" ON "vendor_registration_requests";
CREATE POLICY "vendor_registration_requests_update" ON "vendor_registration_requests" FOR UPDATE USING (rls.dept() = 'dept-procurement' OR rls.is_admin()) WITH CHECK (rls.dept() = 'dept-procurement' OR rls.is_admin());
DROP POLICY IF EXISTS "vendor_registration_requests_delete" ON "vendor_registration_requests";
CREATE POLICY "vendor_registration_requests_delete" ON "vendor_registration_requests" FOR DELETE USING (rls.dept() = 'dept-procurement' OR rls.is_admin());

-- vendor_registration_data  [DOMAIN]
ALTER TABLE "vendor_registration_data" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "vendor_registration_data_select" ON "vendor_registration_data";
CREATE POLICY "vendor_registration_data_select" ON "vendor_registration_data" FOR SELECT USING (EXISTS (SELECT 1 FROM "vendor_registration_requests" pp WHERE pp.id = "vendor_registration_data".registration_request_id AND (rls.dept() = 'dept-procurement' OR rls.is_admin())));
DROP POLICY IF EXISTS "vendor_registration_data_insert" ON "vendor_registration_data";
CREATE POLICY "vendor_registration_data_insert" ON "vendor_registration_data" FOR INSERT WITH CHECK (rls.dept() = 'dept-procurement' OR rls.is_admin());
DROP POLICY IF EXISTS "vendor_registration_data_update" ON "vendor_registration_data";
CREATE POLICY "vendor_registration_data_update" ON "vendor_registration_data" FOR UPDATE USING (rls.dept() = 'dept-procurement' OR rls.is_admin()) WITH CHECK (rls.dept() = 'dept-procurement' OR rls.is_admin());
DROP POLICY IF EXISTS "vendor_registration_data_delete" ON "vendor_registration_data";
CREATE POLICY "vendor_registration_data_delete" ON "vendor_registration_data" FOR DELETE USING (rls.dept() = 'dept-procurement' OR rls.is_admin());

-- vendor_documents  [DOMAIN]
ALTER TABLE "vendor_documents" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "vendor_documents_select" ON "vendor_documents";
CREATE POLICY "vendor_documents_select" ON "vendor_documents" FOR SELECT USING (EXISTS (SELECT 1 FROM "vendor_registration_requests" pp WHERE pp.id = "vendor_documents".registration_request_id AND (rls.dept() = 'dept-procurement' OR rls.is_admin())));
DROP POLICY IF EXISTS "vendor_documents_insert" ON "vendor_documents";
CREATE POLICY "vendor_documents_insert" ON "vendor_documents" FOR INSERT WITH CHECK (rls.dept() = 'dept-procurement' OR rls.is_admin());
DROP POLICY IF EXISTS "vendor_documents_update" ON "vendor_documents";
CREATE POLICY "vendor_documents_update" ON "vendor_documents" FOR UPDATE USING (rls.dept() = 'dept-procurement' OR rls.is_admin()) WITH CHECK (rls.dept() = 'dept-procurement' OR rls.is_admin());
DROP POLICY IF EXISTS "vendor_documents_delete" ON "vendor_documents";
CREATE POLICY "vendor_documents_delete" ON "vendor_documents" FOR DELETE USING (rls.dept() = 'dept-procurement' OR rls.is_admin());

-- vendor_escalation_contacts  [DOMAIN]
ALTER TABLE "vendor_escalation_contacts" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "vendor_escalation_contacts_select" ON "vendor_escalation_contacts";
CREATE POLICY "vendor_escalation_contacts_select" ON "vendor_escalation_contacts" FOR SELECT USING (EXISTS (SELECT 1 FROM "vendor_registration_requests" pp WHERE pp.id = "vendor_escalation_contacts".registration_request_id AND (rls.dept() = 'dept-procurement' OR rls.is_admin())));
DROP POLICY IF EXISTS "vendor_escalation_contacts_insert" ON "vendor_escalation_contacts";
CREATE POLICY "vendor_escalation_contacts_insert" ON "vendor_escalation_contacts" FOR INSERT WITH CHECK (rls.dept() = 'dept-procurement' OR rls.is_admin());
DROP POLICY IF EXISTS "vendor_escalation_contacts_update" ON "vendor_escalation_contacts";
CREATE POLICY "vendor_escalation_contacts_update" ON "vendor_escalation_contacts" FOR UPDATE USING (rls.dept() = 'dept-procurement' OR rls.is_admin()) WITH CHECK (rls.dept() = 'dept-procurement' OR rls.is_admin());
DROP POLICY IF EXISTS "vendor_escalation_contacts_delete" ON "vendor_escalation_contacts";
CREATE POLICY "vendor_escalation_contacts_delete" ON "vendor_escalation_contacts" FOR DELETE USING (rls.dept() = 'dept-procurement' OR rls.is_admin());

-- vendor_audit_logs  [DOMAIN]
ALTER TABLE "vendor_audit_logs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "vendor_audit_logs_select" ON "vendor_audit_logs";
CREATE POLICY "vendor_audit_logs_select" ON "vendor_audit_logs" FOR SELECT USING (rls.dept() = 'dept-procurement' OR rls.is_admin());
DROP POLICY IF EXISTS "vendor_audit_logs_insert" ON "vendor_audit_logs";
CREATE POLICY "vendor_audit_logs_insert" ON "vendor_audit_logs" FOR INSERT WITH CHECK (rls.dept() = 'dept-procurement' OR rls.is_admin());

-- vendor_document_types  [REFERENCE]
ALTER TABLE "vendor_document_types" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "vendor_document_types_select" ON "vendor_document_types";
CREATE POLICY "vendor_document_types_select" ON "vendor_document_types" FOR SELECT USING (rls.is_authenticated());
DROP POLICY IF EXISTS "vendor_document_types_insert" ON "vendor_document_types";
CREATE POLICY "vendor_document_types_insert" ON "vendor_document_types" FOR INSERT WITH CHECK (rls.dept() = 'dept-procurement' OR rls.is_admin());
DROP POLICY IF EXISTS "vendor_document_types_update" ON "vendor_document_types";
CREATE POLICY "vendor_document_types_update" ON "vendor_document_types" FOR UPDATE USING (rls.dept() = 'dept-procurement' OR rls.is_admin()) WITH CHECK (rls.dept() = 'dept-procurement' OR rls.is_admin());
DROP POLICY IF EXISTS "vendor_document_types_delete" ON "vendor_document_types";
CREATE POLICY "vendor_document_types_delete" ON "vendor_document_types" FOR DELETE USING (rls.dept() = 'dept-procurement' OR rls.is_admin());

-- export_vendors  [DOMAIN]
ALTER TABLE "export_vendors" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "export_vendors_select" ON "export_vendors";
CREATE POLICY "export_vendors_select" ON "export_vendors" FOR SELECT USING (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "export_vendors_insert" ON "export_vendors";
CREATE POLICY "export_vendors_insert" ON "export_vendors" FOR INSERT WITH CHECK (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "export_vendors_update" ON "export_vendors";
CREATE POLICY "export_vendors_update" ON "export_vendors" FOR UPDATE USING (rls.dept() = 'dept-export' OR rls.is_admin()) WITH CHECK (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "export_vendors_delete" ON "export_vendors";
CREATE POLICY "export_vendors_delete" ON "export_vendors" FOR DELETE USING (rls.dept() = 'dept-export' OR rls.is_admin());

-- export_vendor_submissions  [DOMAIN]
ALTER TABLE "export_vendor_submissions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "export_vendor_submissions_select" ON "export_vendor_submissions";
CREATE POLICY "export_vendor_submissions_select" ON "export_vendor_submissions" FOR SELECT USING (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "export_vendor_submissions_insert" ON "export_vendor_submissions";
CREATE POLICY "export_vendor_submissions_insert" ON "export_vendor_submissions" FOR INSERT WITH CHECK (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "export_vendor_submissions_update" ON "export_vendor_submissions";
CREATE POLICY "export_vendor_submissions_update" ON "export_vendor_submissions" FOR UPDATE USING (rls.dept() = 'dept-export' OR rls.is_admin()) WITH CHECK (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "export_vendor_submissions_delete" ON "export_vendor_submissions";
CREATE POLICY "export_vendor_submissions_delete" ON "export_vendor_submissions" FOR DELETE USING (rls.dept() = 'dept-export' OR rls.is_admin());

-- export_vendor_submission_revisions  [DOMAIN]
ALTER TABLE "export_vendor_submission_revisions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "export_vendor_submission_revisions_select" ON "export_vendor_submission_revisions";
CREATE POLICY "export_vendor_submission_revisions_select" ON "export_vendor_submission_revisions" FOR SELECT USING (EXISTS (SELECT 1 FROM "export_vendor_submissions" pp WHERE pp.id = "export_vendor_submission_revisions"."submissionId" AND (rls.dept() = 'dept-export' OR rls.is_admin())));
DROP POLICY IF EXISTS "export_vendor_submission_revisions_insert" ON "export_vendor_submission_revisions";
CREATE POLICY "export_vendor_submission_revisions_insert" ON "export_vendor_submission_revisions" FOR INSERT WITH CHECK (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "export_vendor_submission_revisions_update" ON "export_vendor_submission_revisions";
CREATE POLICY "export_vendor_submission_revisions_update" ON "export_vendor_submission_revisions" FOR UPDATE USING (rls.dept() = 'dept-export' OR rls.is_admin()) WITH CHECK (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "export_vendor_submission_revisions_delete" ON "export_vendor_submission_revisions";
CREATE POLICY "export_vendor_submission_revisions_delete" ON "export_vendor_submission_revisions" FOR DELETE USING (rls.dept() = 'dept-export' OR rls.is_admin());

-- export_inquiries  [DOMAIN]
ALTER TABLE "export_inquiries" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "export_inquiries_select" ON "export_inquiries";
CREATE POLICY "export_inquiries_select" ON "export_inquiries" FOR SELECT USING (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "export_inquiries_insert" ON "export_inquiries";
CREATE POLICY "export_inquiries_insert" ON "export_inquiries" FOR INSERT WITH CHECK (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "export_inquiries_update" ON "export_inquiries";
CREATE POLICY "export_inquiries_update" ON "export_inquiries" FOR UPDATE USING (rls.dept() = 'dept-export' OR rls.is_admin()) WITH CHECK (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "export_inquiries_delete" ON "export_inquiries";
CREATE POLICY "export_inquiries_delete" ON "export_inquiries" FOR DELETE USING (rls.dept() = 'dept-export' OR rls.is_admin());

-- inquiry_vendor_assignments  [DOMAIN]
ALTER TABLE "inquiry_vendor_assignments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "inquiry_vendor_assignments_select" ON "inquiry_vendor_assignments";
CREATE POLICY "inquiry_vendor_assignments_select" ON "inquiry_vendor_assignments" FOR SELECT USING (EXISTS (SELECT 1 FROM "export_inquiries" pp WHERE pp.id = "inquiry_vendor_assignments"."inquiryId" AND (rls.dept() = 'dept-export' OR rls.is_admin())));
DROP POLICY IF EXISTS "inquiry_vendor_assignments_insert" ON "inquiry_vendor_assignments";
CREATE POLICY "inquiry_vendor_assignments_insert" ON "inquiry_vendor_assignments" FOR INSERT WITH CHECK (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "inquiry_vendor_assignments_update" ON "inquiry_vendor_assignments";
CREATE POLICY "inquiry_vendor_assignments_update" ON "inquiry_vendor_assignments" FOR UPDATE USING (rls.dept() = 'dept-export' OR rls.is_admin()) WITH CHECK (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "inquiry_vendor_assignments_delete" ON "inquiry_vendor_assignments";
CREATE POLICY "inquiry_vendor_assignments_delete" ON "inquiry_vendor_assignments" FOR DELETE USING (rls.dept() = 'dept-export' OR rls.is_admin());

-- inquiry_submissions  [DOMAIN]
ALTER TABLE "inquiry_submissions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "inquiry_submissions_select" ON "inquiry_submissions";
CREATE POLICY "inquiry_submissions_select" ON "inquiry_submissions" FOR SELECT USING (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "inquiry_submissions_insert" ON "inquiry_submissions";
CREATE POLICY "inquiry_submissions_insert" ON "inquiry_submissions" FOR INSERT WITH CHECK (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "inquiry_submissions_update" ON "inquiry_submissions";
CREATE POLICY "inquiry_submissions_update" ON "inquiry_submissions" FOR UPDATE USING (rls.dept() = 'dept-export' OR rls.is_admin()) WITH CHECK (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "inquiry_submissions_delete" ON "inquiry_submissions";
CREATE POLICY "inquiry_submissions_delete" ON "inquiry_submissions" FOR DELETE USING (rls.dept() = 'dept-export' OR rls.is_admin());

-- approved_inquiry_archives  [DOMAIN]
ALTER TABLE "approved_inquiry_archives" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "approved_inquiry_archives_select" ON "approved_inquiry_archives";
CREATE POLICY "approved_inquiry_archives_select" ON "approved_inquiry_archives" FOR SELECT USING (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "approved_inquiry_archives_insert" ON "approved_inquiry_archives";
CREATE POLICY "approved_inquiry_archives_insert" ON "approved_inquiry_archives" FOR INSERT WITH CHECK (rls.dept() = 'dept-export' OR rls.is_admin());

-- inquiry_audit_logs  [DOMAIN]
ALTER TABLE "inquiry_audit_logs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "inquiry_audit_logs_select" ON "inquiry_audit_logs";
CREATE POLICY "inquiry_audit_logs_select" ON "inquiry_audit_logs" FOR SELECT USING (rls.dept() = 'dept-export' OR rls.is_admin());
DROP POLICY IF EXISTS "inquiry_audit_logs_insert" ON "inquiry_audit_logs";
CREATE POLICY "inquiry_audit_logs_insert" ON "inquiry_audit_logs" FOR INSERT WITH CHECK (rls.dept() = 'dept-export' OR rls.is_admin());


-- GENERATED by prisma/rls/generate.ts -- do not edit by hand.
-- Cluster 4 (reference_system): 14 tables. Apply after 00_helpers.sql.

-- ============================ UP ============================

-- rag_documents  [REFERENCE]
ALTER TABLE "rag_documents" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "rag_documents_select" ON "rag_documents";
CREATE POLICY "rag_documents_select" ON "rag_documents" FOR SELECT USING (rls.is_authenticated());
DROP POLICY IF EXISTS "rag_documents_insert" ON "rag_documents";
CREATE POLICY "rag_documents_insert" ON "rag_documents" FOR INSERT WITH CHECK (rls.is_admin());
DROP POLICY IF EXISTS "rag_documents_update" ON "rag_documents";
CREATE POLICY "rag_documents_update" ON "rag_documents" FOR UPDATE USING (rls.is_admin()) WITH CHECK (rls.is_admin());
DROP POLICY IF EXISTS "rag_documents_delete" ON "rag_documents";
CREATE POLICY "rag_documents_delete" ON "rag_documents" FOR DELETE USING (rls.is_admin());

-- rag_document_chunks  [REFERENCE]
ALTER TABLE "rag_document_chunks" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "rag_document_chunks_select" ON "rag_document_chunks";
CREATE POLICY "rag_document_chunks_select" ON "rag_document_chunks" FOR SELECT USING (EXISTS (SELECT 1 FROM "rag_documents" pp WHERE pp.id = "rag_document_chunks"."documentId" AND (rls.is_authenticated())));
DROP POLICY IF EXISTS "rag_document_chunks_insert" ON "rag_document_chunks";
CREATE POLICY "rag_document_chunks_insert" ON "rag_document_chunks" FOR INSERT WITH CHECK (rls.is_admin());
DROP POLICY IF EXISTS "rag_document_chunks_update" ON "rag_document_chunks";
CREATE POLICY "rag_document_chunks_update" ON "rag_document_chunks" FOR UPDATE USING (rls.is_admin()) WITH CHECK (rls.is_admin());
DROP POLICY IF EXISTS "rag_document_chunks_delete" ON "rag_document_chunks";
CREATE POLICY "rag_document_chunks_delete" ON "rag_document_chunks" FOR DELETE USING (rls.is_admin());

-- rag_ingestion_jobs  [REFERENCE]
ALTER TABLE "rag_ingestion_jobs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "rag_ingestion_jobs_select" ON "rag_ingestion_jobs";
CREATE POLICY "rag_ingestion_jobs_select" ON "rag_ingestion_jobs" FOR SELECT USING (rls.is_admin());
DROP POLICY IF EXISTS "rag_ingestion_jobs_insert" ON "rag_ingestion_jobs";
CREATE POLICY "rag_ingestion_jobs_insert" ON "rag_ingestion_jobs" FOR INSERT WITH CHECK (rls.is_admin());
DROP POLICY IF EXISTS "rag_ingestion_jobs_update" ON "rag_ingestion_jobs";
CREATE POLICY "rag_ingestion_jobs_update" ON "rag_ingestion_jobs" FOR UPDATE USING (rls.is_admin()) WITH CHECK (rls.is_admin());
DROP POLICY IF EXISTS "rag_ingestion_jobs_delete" ON "rag_ingestion_jobs";
CREATE POLICY "rag_ingestion_jobs_delete" ON "rag_ingestion_jobs" FOR DELETE USING (rls.is_admin());

-- hr_policy_config  [REFERENCE]
ALTER TABLE "hr_policy_config" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_policy_config_select" ON "hr_policy_config";
CREATE POLICY "hr_policy_config_select" ON "hr_policy_config" FOR SELECT USING (rls.is_authenticated());
DROP POLICY IF EXISTS "hr_policy_config_insert" ON "hr_policy_config";
CREATE POLICY "hr_policy_config_insert" ON "hr_policy_config" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_policy_config_update" ON "hr_policy_config";
CREATE POLICY "hr_policy_config_update" ON "hr_policy_config" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_policy_config_delete" ON "hr_policy_config";
CREATE POLICY "hr_policy_config_delete" ON "hr_policy_config" FOR DELETE USING (rls.is_hr());

-- hr_policy_documents  [REFERENCE]
ALTER TABLE "hr_policy_documents" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_policy_documents_select" ON "hr_policy_documents";
CREATE POLICY "hr_policy_documents_select" ON "hr_policy_documents" FOR SELECT USING (rls.is_authenticated());
DROP POLICY IF EXISTS "hr_policy_documents_insert" ON "hr_policy_documents";
CREATE POLICY "hr_policy_documents_insert" ON "hr_policy_documents" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_policy_documents_update" ON "hr_policy_documents";
CREATE POLICY "hr_policy_documents_update" ON "hr_policy_documents" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_policy_documents_delete" ON "hr_policy_documents";
CREATE POLICY "hr_policy_documents_delete" ON "hr_policy_documents" FOR DELETE USING (rls.is_hr());

-- Department  [REFERENCE]
ALTER TABLE "Department" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Department_select" ON "Department";
CREATE POLICY "Department_select" ON "Department" FOR SELECT USING (rls.is_authenticated());
DROP POLICY IF EXISTS "Department_insert" ON "Department";
CREATE POLICY "Department_insert" ON "Department" FOR INSERT WITH CHECK (rls.is_admin());
DROP POLICY IF EXISTS "Department_update" ON "Department";
CREATE POLICY "Department_update" ON "Department" FOR UPDATE USING (rls.is_admin()) WITH CHECK (rls.is_admin());
DROP POLICY IF EXISTS "Department_delete" ON "Department";
CREATE POLICY "Department_delete" ON "Department" FOR DELETE USING (rls.is_admin());

-- vendor_sequence  [SYSTEM]
ALTER TABLE "vendor_sequence" ENABLE ROW LEVEL SECURITY;
-- deny-all: RLS on, no policy (only a BYPASSRLS role touches this)

-- inquiry_reference_sequences  [SYSTEM]
ALTER TABLE "inquiry_reference_sequences" ENABLE ROW LEVEL SECURITY;
-- deny-all: RLS on, no policy (only a BYPASSRLS role touches this)

-- User  [SYSTEM]
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "User_select" ON "User";
CREATE POLICY "User_select" ON "User" FOR SELECT USING (employee_id = rls.empno() OR email = rls.email() OR rls.is_hr() OR rls.is_admin());
DROP POLICY IF EXISTS "User_insert" ON "User";
CREATE POLICY "User_insert" ON "User" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "User_update" ON "User";
CREATE POLICY "User_update" ON "User" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "User_delete" ON "User";
CREATE POLICY "User_delete" ON "User" FOR DELETE USING (rls.is_hr());

-- RefreshToken  [SYSTEM  //  auth path only, pre-JWT, on the global client]
ALTER TABLE "RefreshToken" ENABLE ROW LEVEL SECURITY;
-- deny-all: RLS on, no policy (only a BYPASSRLS role touches this)

-- Personalization  [SYSTEM]
ALTER TABLE "Personalization" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Personalization_select" ON "Personalization";
CREATE POLICY "Personalization_select" ON "Personalization" FOR SELECT USING (EXISTS (SELECT 1 FROM "User" u WHERE u.id = "Personalization".user_id AND (u.employee_id = rls.empno() OR u.email = rls.email())));
DROP POLICY IF EXISTS "Personalization_insert" ON "Personalization";
CREATE POLICY "Personalization_insert" ON "Personalization" FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM "User" u WHERE u.id = "Personalization".user_id AND (u.employee_id = rls.empno() OR u.email = rls.email())));
DROP POLICY IF EXISTS "Personalization_update" ON "Personalization";
CREATE POLICY "Personalization_update" ON "Personalization" FOR UPDATE USING (EXISTS (SELECT 1 FROM "User" u WHERE u.id = "Personalization".user_id AND (u.employee_id = rls.empno() OR u.email = rls.email()))) WITH CHECK (EXISTS (SELECT 1 FROM "User" u WHERE u.id = "Personalization".user_id AND (u.employee_id = rls.empno() OR u.email = rls.email())));
DROP POLICY IF EXISTS "Personalization_delete" ON "Personalization";
CREATE POLICY "Personalization_delete" ON "Personalization" FOR DELETE USING (EXISTS (SELECT 1 FROM "User" u WHERE u.id = "Personalization".user_id AND (u.employee_id = rls.empno() OR u.email = rls.email())));

-- ChatSession  [SYSTEM]
ALTER TABLE "ChatSession" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ChatSession_select" ON "ChatSession";
CREATE POLICY "ChatSession_select" ON "ChatSession" FOR SELECT USING (EXISTS (SELECT 1 FROM "User" u WHERE u.id = "ChatSession".user_id AND (u.employee_id = rls.empno() OR u.email = rls.email())) OR rls.is_admin());
DROP POLICY IF EXISTS "ChatSession_insert" ON "ChatSession";
CREATE POLICY "ChatSession_insert" ON "ChatSession" FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM "User" u WHERE u.id = "ChatSession".user_id AND (u.employee_id = rls.empno() OR u.email = rls.email())) OR rls.is_admin());
DROP POLICY IF EXISTS "ChatSession_update" ON "ChatSession";
CREATE POLICY "ChatSession_update" ON "ChatSession" FOR UPDATE USING (EXISTS (SELECT 1 FROM "User" u WHERE u.id = "ChatSession".user_id AND (u.employee_id = rls.empno() OR u.email = rls.email())) OR rls.is_admin()) WITH CHECK (EXISTS (SELECT 1 FROM "User" u WHERE u.id = "ChatSession".user_id AND (u.employee_id = rls.empno() OR u.email = rls.email())) OR rls.is_admin());
DROP POLICY IF EXISTS "ChatSession_delete" ON "ChatSession";
CREATE POLICY "ChatSession_delete" ON "ChatSession" FOR DELETE USING (EXISTS (SELECT 1 FROM "User" u WHERE u.id = "ChatSession".user_id AND (u.employee_id = rls.empno() OR u.email = rls.email())) OR rls.is_admin());

-- Message  [SYSTEM]
ALTER TABLE "Message" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Message_select" ON "Message";
CREATE POLICY "Message_select" ON "Message" FOR SELECT USING (EXISTS (SELECT 1 FROM "ChatSession" pp WHERE pp.id = "Message".session_id AND (EXISTS (SELECT 1 FROM "User" u WHERE u.id = pp.user_id AND (u.employee_id = rls.empno() OR u.email = rls.email())) OR rls.is_admin())));
DROP POLICY IF EXISTS "Message_insert" ON "Message";
CREATE POLICY "Message_insert" ON "Message" FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM "ChatSession" pp WHERE pp.id = "Message".session_id AND (EXISTS (SELECT 1 FROM "User" u WHERE u.id = pp.user_id AND (u.employee_id = rls.empno() OR u.email = rls.email())) OR rls.is_admin())));
DROP POLICY IF EXISTS "Message_update" ON "Message";
CREATE POLICY "Message_update" ON "Message" FOR UPDATE USING (EXISTS (SELECT 1 FROM "ChatSession" pp WHERE pp.id = "Message".session_id AND (EXISTS (SELECT 1 FROM "User" u WHERE u.id = pp.user_id AND (u.employee_id = rls.empno() OR u.email = rls.email())) OR rls.is_admin()))) WITH CHECK (EXISTS (SELECT 1 FROM "ChatSession" pp WHERE pp.id = "Message".session_id AND (EXISTS (SELECT 1 FROM "User" u WHERE u.id = pp.user_id AND (u.employee_id = rls.empno() OR u.email = rls.email())) OR rls.is_admin())));
DROP POLICY IF EXISTS "Message_delete" ON "Message";
CREATE POLICY "Message_delete" ON "Message" FOR DELETE USING (EXISTS (SELECT 1 FROM "ChatSession" pp WHERE pp.id = "Message".session_id AND (EXISTS (SELECT 1 FROM "User" u WHERE u.id = pp.user_id AND (u.employee_id = rls.empno() OR u.email = rls.email())) OR rls.is_admin())));

-- audit_logs  [SYSTEM]
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "audit_logs_select" ON "audit_logs";
CREATE POLICY "audit_logs_select" ON "audit_logs" FOR SELECT USING (rls.is_admin() OR rls.is_hr());
DROP POLICY IF EXISTS "audit_logs_insert" ON "audit_logs";
CREATE POLICY "audit_logs_insert" ON "audit_logs" FOR INSERT WITH CHECK (rls.is_authenticated());

