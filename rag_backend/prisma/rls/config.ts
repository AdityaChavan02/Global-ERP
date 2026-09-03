/**
 * Machine-readable form of prisma/rls/TAXONOMY.md. Drives generate.ts.
 * One entry per physical table (68 total). Reviewed as data, not code.
 */

export type Cluster = 1 | 2 | 3 | 4;

export interface TableRule {
  /** physical (mapped) table name */
  table: string;
  cluster: Cluster;
  category: "PROJECT" | "PROJECT_FINANCIAL" | "EMPLOYEE" | "DOMAIN" | "REFERENCE" | "SYSTEM";

  /** PROJECT / PROJECT_FINANCIAL: column holding the pmg_projects.projectId string */
  projectCol?: string;

  /** EMPLOYEE: column holding the owning EMPNO */
  empCol?: string;
  /** EMPLOYEE: also allow INSERT of a row the caller owns (empCol = rls.empno()) */
  selfInsert?: boolean;
  /** EMPLOYEE: also allow the owner to UPDATE their own row */
  selfUpdate?: boolean;

  /** child table: inherit the parent row's visibility via EXISTS(parent) */
  parent?: { table: string; localKey: string; parentKey: string; minLevel?: "Basic" | "Financials" | "Full" };

  /** DOMAIN: owning department_id */
  dept?: string;

  /** REFERENCE: any authenticated caller may SELECT */
  readAllAuth?: boolean;

  /** who may write (INSERT/UPDATE/DELETE). "NONE" => no write policy at all. */
  write?: "HR" | "ADMIN" | "ADMIN_DEPT" | "PMG" | "PROJECT_EDIT" | "PROJECT_FIN_EDIT" | "DEPT" | "OWNER" | "AUTH" | "NONE";

  /** append-only: emit SELECT/INSERT policies but never UPDATE/DELETE */
  immutable?: boolean;

  /** enable RLS, emit NO policies (deny-all except a BYPASSRLS role) */
  rlsOnly?: boolean;

  /** escape hatch: raw boolean SQL expressions, override the generated ones */
  raw?: { select?: string; insert?: string; update?: string; delete?: string };

  note?: string;
}

export const RULES: TableRule[] = [
  // ---------------------------------------------------------------------
  // Cluster 1 — PROJECT + PROJECT_FINANCIAL (pilot)
  // ---------------------------------------------------------------------
  { table: "pmg_projects", cluster: 1, category: "PROJECT", projectCol: "\"projectId\"",
    raw: { select: "rls.is_authenticated()" }, write: "PMG",
    note: "project list (name/id) is not secret; access control is on the children (deliverables, tasks, billing, ...) and the per-view queries (my-projects, task master view)" },
  { table: "pmg_project_access", cluster: 1, category: "PROJECT", projectCol: "project_id",
    raw: {
      // No project_visible() here: that function reads this same table.
      select: "employee_id = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR EXISTS (SELECT 1 FROM \"Employee\" e WHERE e.\"EMPNO\" = pmg_project_access.employee_id AND e.\"reportingManagerId\" = rls.empno())",
      insert: "rls.is_pmg() OR rls.is_admin()",
      update: "rls.is_pmg() OR rls.is_admin() OR EXISTS (SELECT 1 FROM \"Employee\" e WHERE e.\"EMPNO\" = pmg_project_access.employee_id AND e.\"reportingManagerId\" = rls.empno())",
      delete: "rls.is_pmg() OR rls.is_admin()",
    },
    note: "PMG grants; the grantee's reporting manager (HOD) may toggle is_active" },
  { table: "pmg_project_department_scope", cluster: 1, category: "PROJECT", projectCol: "project_id",
    raw: {
      // rls.project_dept_in_scope() reads this table as SECURITY DEFINER, so
      // it works regardless of this policy. Direct reads: PMG / admin /
      // delivery, plus a design caller for their own department's rows.
      select: "rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() = department",
      insert: "rls.is_pmg() OR rls.is_admin()",
      update: "rls.is_pmg() OR rls.is_admin()",
      delete: "rls.is_pmg() OR rls.is_admin()",
    },
    note: "which design departments a project is in scope for; PMG-managed" },
  { table: "pmg_project_assignments", cluster: 1, category: "PROJECT", projectCol: "project_id", write: "PMG" },
  { table: "pmg_scrum_tasks", cluster: 1, category: "PROJECT", projectCol: "project_id", write: "PROJECT_EDIT" },
  { table: "pmg_premortems", cluster: 1, category: "PROJECT", projectCol: "project_id", write: "PROJECT_EDIT" },
  { table: "pmg_www_items", cluster: 1, category: "PROJECT", projectCol: "project_id", write: "PROJECT_EDIT" },
  { table: "pmg_deliverables", cluster: 1, category: "PROJECT", projectCol: "project_id", write: "PROJECT_EDIT",
    raw: {
      // The drawing register is OWNED by the engineering department, but only
      // for the projects PMG put the department in scope for
      // (pmg_project_department_scope -> rls.project_dept_in_scope). A design
      // member/HOD sees and edits their own department's rows on every
      // in-scope project (Mechanical further banded by the caller's
      // sub-discipline), no pmg_project_access grant needed. The PMG side
      // keeps its project-access gate -- PMG/admin/delivery, or a non-design
      // caller (design_dept_name() IS NULL) with a grant on the project.
      select: "((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL))",
      insert: "((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))",
      update: "((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))",
      delete: "(rls.is_design_hod(department) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))",
    },
    note: "drawing register: owned by the in-scope design department; PMG side keeps project-access gate" },
  { table: "pmg_drawing_revisions", cluster: 1, category: "PROJECT",
    raw: {
      select: "EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND (((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) AND rls.project_dept_in_scope(d.project_id, d.department)) OR (rls.project_visible(d.project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL))))",
      insert: "EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND (((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) AND rls.project_dept_in_scope(d.project_id, d.department)) OR (rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin()))))",
      update: "EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND (((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) AND rls.project_dept_in_scope(d.project_id, d.department)) OR (rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin()))))",
      delete: "EXISTS (SELECT 1 FROM pmg_deliverables d WHERE d.id = pmg_drawing_revisions.drawing_id AND (((rls.is_design_hod(d.department) OR rls.is_design_member(d.department, d.sub_discipline)) AND rls.project_dept_in_scope(d.project_id, d.department)) OR (rls.project_editable(d.project_id) AND (rls.is_pmg() OR rls.is_admin()))))",
    },
    note: "a revision inherits its drawing's project + design-department visibility" },
  // Design sub-department records: same predicate as pmg_deliverables (project
  // access + owning design sub-dept / Mechanical band). bim/spec have no
  // sub_discipline column -> is_design_member(department, NULL).
  { table: "pmg_design_inspections", cluster: 1, category: "PROJECT", projectCol: "project_id",
    raw: {
      select: "((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL))",
      insert: "((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))",
      update: "((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))",
      delete: "(rls.is_design_hod(department) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))",
    },
    note: "QA/QC log" },
  { table: "pmg_design_materials", cluster: 1, category: "PROJECT", projectCol: "project_id",
    raw: {
      select: "((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.dept() = 'dept-procurement' OR rls.design_dept_name() IS NULL))",
      insert: "((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))",
      update: "((rls.is_design_hod(department) OR rls.is_design_member(department, sub_discipline)) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))",
      delete: "(rls.is_design_hod(department) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))",
    },
    note: "procurement pipeline; Procurement dept may also read (material demand)" },
  { table: "pmg_design_bim_models", cluster: 1, category: "PROJECT", projectCol: "project_id",
    raw: {
      select: "(rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL))",
      insert: "(rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))",
      update: "(rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))",
      delete: "(rls.is_design_hod(department) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))",
    },
    note: "Architecture BIM/model register" },
  { table: "pmg_design_specs", cluster: 1, category: "PROJECT", projectCol: "project_id",
    raw: {
      select: "(rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_visible(project_id) AND (rls.is_pmg() OR rls.is_admin() OR rls.is_delivery() OR rls.design_dept_name() IS NULL))",
      insert: "(rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))",
      update: "(rls.is_design_member(department, NULL) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))",
      delete: "(rls.is_design_hod(department) AND rls.project_dept_in_scope(project_id, department)) OR (rls.project_editable(project_id) AND (rls.is_pmg() OR rls.is_admin()))",
    },
    note: "Architecture design-spec tracker" },
  { table: "pmg_hod_weekly_updates", cluster: 1, category: "PROJECT", projectCol: "project_id", write: "PROJECT_EDIT" },
  { table: "pmg_delivery_head_remarks", cluster: 1, category: "PROJECT", projectCol: "project_id",
    raw: {
      insert: "rls.is_delivery() OR rls.project_editable(project_id)",
      update: "rls.is_delivery() OR rls.project_editable(project_id)",
      delete: "rls.is_delivery() OR rls.project_editable(project_id)",
    },
    note: "delivery head owns these remarks" },
  { table: "pmg_billing_collection_entries", cluster: 1, category: "PROJECT_FINANCIAL", projectCol: "project_id", write: "PROJECT_FIN_EDIT" },
  { table: "pmg_billing_collection_months", cluster: 1, category: "PROJECT_FINANCIAL",
    parent: { table: "pmg_billing_collection_entries", localKey: "entry_id", parentKey: "id", minLevel: "Financials" }, write: "PROJECT_FIN_EDIT" },
  { table: "project_finance_records", cluster: 1, category: "PROJECT_FINANCIAL", projectCol: "project_id", write: "PROJECT_FIN_EDIT" },
  { table: "data_flags", cluster: 1, category: "PROJECT",
    raw: { select: "rls.is_authenticated()", insert: "rls.is_authenticated()", update: "rls.is_pmg() OR rls.is_admin() OR \"flaggedBy\" = rls.empno()", delete: "rls.is_pmg() OR rls.is_admin()" },
    note: "polymorphic entityType/entityId; coarse until entity resolution added" },
  { table: "travel_claims", cluster: 1, category: "PROJECT_FINANCIAL", projectCol: "project_code",
    write: "NONE", rlsOnly: true, note: "seed data / no real project FK yet; deny-all until Finance phase remaps it" },

  // ── Task management ────────────────────────────────────────────────────
  // A task is visible to its creator, its assignees, anyone who can see the
  // project it hangs off (rls.project_visible), and heads / PMG / admin.
  // Assignees may edit (status, checklist, comments); the creator / heads /
  // PMG / admin additionally manage the assignee list and can delete.
  { table: "tasks", cluster: 1, category: "PROJECT",
    raw: {
      select: "created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = tasks.id AND ta.employee_id = rls.empno()) OR (project_id IS NOT NULL AND rls.project_visible(project_id))",
      insert: "created_by = rls.empno() AND NOT rls.is_hr()",
      update: "created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = tasks.id AND ta.employee_id = rls.empno())",
      delete: "created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head()",
    },
    note: "general task system (List/Board/Calendar/Gantt); separate from pmg_scrum_tasks" },
  { table: "task_assignees", cluster: 1, category: "PROJECT",
    raw: {
      select: "EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_assignees.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.employee_id = rls.empno()) OR (t.project_id IS NOT NULL AND rls.project_visible(t.project_id))))",
      insert: "EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_assignees.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head()))",
      update: "EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_assignees.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head()))",
      delete: "EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_assignees.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head()))",
    },
    note: "task <-> employee; managed by the task creator / heads / PMG / admin" },
  { table: "task_checklist_items", cluster: 1, category: "PROJECT",
    raw: {
      select: "EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_checklist_items.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.employee_id = rls.empno()) OR (t.project_id IS NOT NULL AND rls.project_visible(t.project_id))))",
      insert: "EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_checklist_items.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.employee_id = rls.empno())))",
      update: "EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_checklist_items.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.employee_id = rls.empno())))",
      delete: "EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_checklist_items.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.employee_id = rls.empno())))",
    },
    note: "checklist items inherit the task's edit scope (creator + assignees + heads)" },
  { table: "task_comments", cluster: 1, category: "PROJECT",
    raw: {
      select: "EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_comments.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.employee_id = rls.empno()) OR (t.project_id IS NOT NULL AND rls.project_visible(t.project_id))))",
      insert: "author_empno = rls.empno() AND EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_comments.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.employee_id = rls.empno()) OR (t.project_id IS NOT NULL AND rls.project_visible(t.project_id))))",
      update: "author_empno = rls.empno()",
      delete: "author_empno = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head()",
    },
    note: "comment thread; author writes their own, heads may delete" },
  { table: "task_activity", cluster: 1, category: "PROJECT", immutable: true,
    raw: {
      select: "EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_activity.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.employee_id = rls.empno()) OR (t.project_id IS NOT NULL AND rls.project_visible(t.project_id))))",
      insert: "actor_empno = rls.empno()",
    },
    note: "append-only activity feed" },

  // ---------------------------------------------------------------------
  // Cluster 2 — EMPLOYEE (HR)
  // ---------------------------------------------------------------------
  { table: "Employee", cluster: 2, category: "EMPLOYEE", empCol: "\"EMPNO\"", write: "HR",
    raw: { select: "\"EMPNO\" = rls.empno() OR rls.is_hr() OR rls.is_admin_dept()" } },
  { table: "payslips", cluster: 2, category: "EMPLOYEE", empCol: "\"empNo\"", write: "HR" },
  { table: "hr_salary_structures", cluster: 2, category: "EMPLOYEE", empCol: "employee_id", write: "HR" },
  { table: "hr_leave_balances", cluster: 2, category: "EMPLOYEE", empCol: "employee_id", write: "HR" },
  { table: "hr_leave_applications", cluster: 2, category: "EMPLOYEE", empCol: "employee_id", selfInsert: true, write: "HR" },
  { table: "hr_leave_accrual_logs", cluster: 2, category: "EMPLOYEE", empCol: "employee_id", write: "HR", immutable: true },
  { table: "hr_comp_off_credits", cluster: 2, category: "EMPLOYEE", empCol: "employee_id", write: "HR" },
  { table: "hr_attendance_records", cluster: 2, category: "EMPLOYEE", empCol: "employee_id", selfInsert: true, selfUpdate: true, write: "HR" },
  { table: "hr_employee_documents", cluster: 2, category: "EMPLOYEE", empCol: "employee_id", write: "HR" },
  { table: "hr_grievances", cluster: 2, category: "EMPLOYEE", empCol: "employee_id", selfInsert: true, write: "HR" },
  { table: "hr_notifications", cluster: 2, category: "EMPLOYEE", empCol: "recipient_employee_id", write: "HR" },
  { table: "hr_policy_acknowledgments", cluster: 2, category: "EMPLOYEE", empCol: "employee_id", selfInsert: true, write: "HR", immutable: true },
  { table: "hr_approval_requests", cluster: 2, category: "EMPLOYEE", empCol: "applicant_id", write: "HR",
    raw: { select: "rls.approval_visible(id)" } },
  { table: "hr_approval_steps", cluster: 2, category: "EMPLOYEE", write: "HR",
    raw: { select: "rls.approval_visible(approval_request_id)" } },
  { table: "OnboardingSubmission", cluster: 2, category: "EMPLOYEE", write: "HR", raw: { select: "rls.is_hr()" } },
  { table: "ESISubmission", cluster: 2, category: "EMPLOYEE", write: "HR", raw: { select: "rls.is_hr()" } },
  { table: "EPFSubmission", cluster: 2, category: "EMPLOYEE", write: "HR", raw: { select: "rls.is_hr()" } },
  { table: "NominationSubmission", cluster: 2, category: "EMPLOYEE", write: "HR", raw: { select: "rls.is_hr()" } },
  { table: "ExitClearance", cluster: 2, category: "EMPLOYEE", empCol: "\"empNo\"", write: "HR" },
  { table: "ExitFeedback", cluster: 2, category: "EMPLOYEE", empCol: "\"empNo\"", selfInsert: true, write: "HR" },
  { table: "OfferLetter", cluster: 2, category: "EMPLOYEE", write: "HR", raw: { select: "rls.is_hr()" } },
  { table: "AssetAssignment", cluster: 2, category: "EMPLOYEE", empCol: "\"employeeId\"", write: "ADMIN_DEPT" },
  { table: "ITAssetDetail", cluster: 2, category: "EMPLOYEE",
    parent: { table: "AssetAssignment", localKey: "\"assetAssignmentId\"", parentKey: "id" }, write: "ADMIN_DEPT" },
  { table: "VendorAssetRecord", cluster: 2, category: "EMPLOYEE", write: "ADMIN_DEPT", raw: { select: "rls.is_admin_dept() OR rls.is_admin()" } },
  { table: "GeneralAssetDetail", cluster: 2, category: "EMPLOYEE",
    parent: { table: "VendorAssetRecord", localKey: "\"vendorAssetRecordId\"", parentKey: "id" }, write: "ADMIN_DEPT" },

  // ---------------------------------------------------------------------
  // Cluster 3 — DOMAIN (procurement / export)
  // ---------------------------------------------------------------------
  { table: "vendors", cluster: 3, category: "DOMAIN", dept: "dept-procurement", write: "DEPT" },
  { table: "vendor_registration_requests", cluster: 3, category: "DOMAIN", dept: "dept-procurement", write: "DEPT" },
  { table: "vendor_registration_data", cluster: 3, category: "DOMAIN",
    parent: { table: "vendor_registration_requests", localKey: "registration_request_id", parentKey: "id" }, dept: "dept-procurement", write: "DEPT" },
  { table: "vendor_documents", cluster: 3, category: "DOMAIN",
    parent: { table: "vendor_registration_requests", localKey: "registration_request_id", parentKey: "id" }, dept: "dept-procurement", write: "DEPT" },
  { table: "vendor_escalation_contacts", cluster: 3, category: "DOMAIN",
    parent: { table: "vendor_registration_requests", localKey: "registration_request_id", parentKey: "id" }, dept: "dept-procurement", write: "DEPT" },
  { table: "vendor_audit_logs", cluster: 3, category: "DOMAIN", dept: "dept-procurement", write: "DEPT", immutable: true },
  { table: "vendor_document_types", cluster: 3, category: "REFERENCE", readAllAuth: true, write: "DEPT", dept: "dept-procurement" },
  { table: "export_vendors", cluster: 3, category: "DOMAIN", dept: "dept-export", write: "DEPT" },
  { table: "export_vendor_submissions", cluster: 3, category: "DOMAIN", dept: "dept-export", write: "DEPT" },
  { table: "export_vendor_submission_revisions", cluster: 3, category: "DOMAIN",
    parent: { table: "export_vendor_submissions", localKey: "\"submissionId\"", parentKey: "id" }, dept: "dept-export", write: "DEPT" },
  { table: "export_inquiries", cluster: 3, category: "DOMAIN", dept: "dept-export", write: "DEPT" },
  { table: "inquiry_vendor_assignments", cluster: 3, category: "DOMAIN",
    parent: { table: "export_inquiries", localKey: "\"inquiryId\"", parentKey: "id" }, dept: "dept-export", write: "DEPT" },
  { table: "inquiry_submissions", cluster: 3, category: "DOMAIN", dept: "dept-export", write: "DEPT",
    // two-hop chain (assignment -> inquiry); flat so the generator's
    // single "pp" alias doesn't collide across nesting levels.
    raw: { select: "rls.dept() = 'dept-export' OR rls.is_admin()" } },
  { table: "approved_inquiry_archives", cluster: 3, category: "DOMAIN", dept: "dept-export", write: "DEPT", immutable: true },
  { table: "inquiry_audit_logs", cluster: 3, category: "DOMAIN", dept: "dept-export", write: "DEPT", immutable: true },

  // ---------------------------------------------------------------------
  // Cluster 4 — REFERENCE + SYSTEM
  // ---------------------------------------------------------------------
  { table: "rag_documents", cluster: 4, category: "REFERENCE", readAllAuth: true, write: "ADMIN" },
  { table: "rag_document_chunks", cluster: 4, category: "REFERENCE",
    parent: { table: "rag_documents", localKey: "\"documentId\"", parentKey: "id" }, write: "ADMIN" },
  { table: "rag_ingestion_jobs", cluster: 4, category: "REFERENCE", write: "ADMIN", raw: { select: "rls.is_admin()" } },
  { table: "hr_policy_config", cluster: 4, category: "REFERENCE", readAllAuth: true, write: "HR" },
  { table: "hr_policy_documents", cluster: 4, category: "REFERENCE", readAllAuth: true, write: "HR" },
  { table: "Department", cluster: 4, category: "REFERENCE", readAllAuth: true, write: "ADMIN" },
  { table: "design_sub_departments", cluster: 4, category: "REFERENCE", readAllAuth: true, write: "ADMIN",
    raw: { insert: "rls.is_admin() OR rls.is_pmg()", update: "rls.is_admin() OR rls.is_pmg()", delete: "rls.is_admin()" },
    note: "the 5 design register sub-departments; PMG/ADMIN configurable" },
  { table: "vendor_sequence", cluster: 4, category: "SYSTEM", rlsOnly: true },
  { table: "inquiry_reference_sequences", cluster: 4, category: "SYSTEM", rlsOnly: true },
  { table: "User", cluster: 4, category: "SYSTEM", write: "HR",
    raw: { select: "employee_id = rls.empno() OR email = rls.email() OR rls.is_hr() OR rls.is_admin()" } },
  { table: "RefreshToken", cluster: 4, category: "SYSTEM", rlsOnly: true, note: "auth path only, pre-JWT, on the global client" },
  { table: "Personalization", cluster: 4, category: "SYSTEM", write: "OWNER",
    raw: {
      select: "EXISTS (SELECT 1 FROM \"User\" u WHERE u.id = \"Personalization\".user_id AND (u.employee_id = rls.empno() OR u.email = rls.email()))",
    } },
  { table: "ChatSession", cluster: 4, category: "SYSTEM", write: "OWNER",
    raw: { select: "EXISTS (SELECT 1 FROM \"User\" u WHERE u.id = \"ChatSession\".user_id AND (u.employee_id = rls.empno() OR u.email = rls.email())) OR rls.is_admin()" } },
  { table: "Message", cluster: 4, category: "SYSTEM",
    parent: { table: "ChatSession", localKey: "session_id", parentKey: "id" }, write: "OWNER" },
  { table: "audit_logs", cluster: 4, category: "SYSTEM", immutable: true,
    raw: { select: "rls.is_admin() OR rls.is_hr()", insert: "rls.is_authenticated()" } },
];
