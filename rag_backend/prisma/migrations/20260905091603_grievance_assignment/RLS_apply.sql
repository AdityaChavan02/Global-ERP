-- F7: Issue Management assignment RLS. Idempotent - safe to re-run.
-- Mirrors prisma/rls/generated/02_employee.sql after the
-- prisma/rls/config.ts edit for this feature.

-- hr_grievances  [EMPLOYEE]
ALTER TABLE "hr_grievances" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_grievances_select" ON "hr_grievances";
CREATE POLICY "hr_grievances_select" ON "hr_grievances" FOR SELECT USING (employee_id = rls.empno() OR assignee_empno = rls.empno() OR rls.is_hr() OR rls.is_admin());
DROP POLICY IF EXISTS "hr_grievances_insert" ON "hr_grievances";
CREATE POLICY "hr_grievances_insert" ON "hr_grievances" FOR INSERT WITH CHECK (employee_id = rls.empno() OR rls.is_hr());
DROP POLICY IF EXISTS "hr_grievances_update" ON "hr_grievances";
CREATE POLICY "hr_grievances_update" ON "hr_grievances" FOR UPDATE USING (assignee_empno = rls.empno() OR rls.is_hr() OR rls.is_admin()) WITH CHECK (assignee_empno = rls.empno() OR rls.is_hr() OR rls.is_admin());
DROP POLICY IF EXISTS "hr_grievances_delete" ON "hr_grievances";
CREATE POLICY "hr_grievances_delete" ON "hr_grievances" FOR DELETE USING (rls.is_hr() OR rls.is_admin());
