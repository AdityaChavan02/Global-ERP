-- F2: Reimbursements RLS. Idempotent - safe to re-run.
-- Mirrors prisma/rls/generated/02_employee.sql after the
-- prisma/rls/config.ts edit for this feature.

-- hr_reimbursements  [EMPLOYEE  //  self files it; the chosen approver decides it; HR/Admin/Finance read every row read-only]
ALTER TABLE "hr_reimbursements" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_reimbursements_select" ON "hr_reimbursements";
CREATE POLICY "hr_reimbursements_select" ON "hr_reimbursements" FOR SELECT USING (employee_id = rls.empno() OR approver_empno = rls.empno() OR rls.is_hr() OR rls.is_admin() OR rls.is_finance());
DROP POLICY IF EXISTS "hr_reimbursements_insert" ON "hr_reimbursements";
CREATE POLICY "hr_reimbursements_insert" ON "hr_reimbursements" FOR INSERT WITH CHECK (employee_id = rls.empno());
DROP POLICY IF EXISTS "hr_reimbursements_update" ON "hr_reimbursements";
CREATE POLICY "hr_reimbursements_update" ON "hr_reimbursements" FOR UPDATE USING (employee_id = rls.empno() OR approver_empno = rls.empno() OR rls.is_hr() OR rls.is_admin()) WITH CHECK (employee_id = rls.empno() OR approver_empno = rls.empno() OR rls.is_hr() OR rls.is_admin());
DROP POLICY IF EXISTS "hr_reimbursements_delete" ON "hr_reimbursements";
CREATE POLICY "hr_reimbursements_delete" ON "hr_reimbursements" FOR DELETE USING (rls.is_hr() OR rls.is_admin());

-- hr_reimbursement_files  [EMPLOYEE]
ALTER TABLE "hr_reimbursement_files" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_reimbursement_files_select" ON "hr_reimbursement_files";
CREATE POLICY "hr_reimbursement_files_select" ON "hr_reimbursement_files" FOR SELECT USING (EXISTS (SELECT 1 FROM "hr_reimbursements" pp WHERE pp.id = "hr_reimbursement_files".reimbursement_id AND (employee_id = rls.empno() OR approver_empno = rls.empno() OR rls.is_hr() OR rls.is_admin() OR rls.is_finance())));
DROP POLICY IF EXISTS "hr_reimbursement_files_insert" ON "hr_reimbursement_files";
CREATE POLICY "hr_reimbursement_files_insert" ON "hr_reimbursement_files" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_reimbursement_files_update" ON "hr_reimbursement_files";
CREATE POLICY "hr_reimbursement_files_update" ON "hr_reimbursement_files" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_reimbursement_files_delete" ON "hr_reimbursement_files";
CREATE POLICY "hr_reimbursement_files_delete" ON "hr_reimbursement_files" FOR DELETE USING (rls.is_hr());
