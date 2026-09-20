-- #7b: attendance regularisation RLS. Idempotent - safe to re-run.
-- Mirrors the prisma/rls/config.ts entry for this table.

-- hr_attendance_regularisations  [EMPLOYEE // self files it; the reporting manager decides it; HR/Admin read every row]
ALTER TABLE "hr_attendance_regularisations" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_attendance_regularisations_select" ON "hr_attendance_regularisations";
CREATE POLICY "hr_attendance_regularisations_select" ON "hr_attendance_regularisations" FOR SELECT USING (employee_id = rls.empno() OR approver_empno = rls.empno() OR rls.is_hr() OR rls.is_admin());
DROP POLICY IF EXISTS "hr_attendance_regularisations_insert" ON "hr_attendance_regularisations";
CREATE POLICY "hr_attendance_regularisations_insert" ON "hr_attendance_regularisations" FOR INSERT WITH CHECK (employee_id = rls.empno());
DROP POLICY IF EXISTS "hr_attendance_regularisations_update" ON "hr_attendance_regularisations";
CREATE POLICY "hr_attendance_regularisations_update" ON "hr_attendance_regularisations" FOR UPDATE USING (approver_empno = rls.empno() OR rls.is_hr() OR rls.is_admin()) WITH CHECK (approver_empno = rls.empno() OR rls.is_hr() OR rls.is_admin());
DROP POLICY IF EXISTS "hr_attendance_regularisations_delete" ON "hr_attendance_regularisations";
CREATE POLICY "hr_attendance_regularisations_delete" ON "hr_attendance_regularisations" FOR DELETE USING (rls.is_hr() OR rls.is_admin());
