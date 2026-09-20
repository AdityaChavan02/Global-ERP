-- F6: Document Center RLS. Idempotent - safe to re-run.
-- Mirrors prisma/rls/generated/02_employee.sql after the
-- prisma/rls/config.ts edit for this feature.

-- hr_documents  [EMPLOYEE]
ALTER TABLE "hr_documents" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_documents_select" ON "hr_documents";
CREATE POLICY "hr_documents_select" ON "hr_documents" FOR SELECT USING (assigned_to_all OR rls.empno() = ANY(assigned_to) OR rls.is_hr() OR rls.is_admin());
DROP POLICY IF EXISTS "hr_documents_insert" ON "hr_documents";
CREATE POLICY "hr_documents_insert" ON "hr_documents" FOR INSERT WITH CHECK (rls.is_hr() OR rls.is_admin());
DROP POLICY IF EXISTS "hr_documents_update" ON "hr_documents";
CREATE POLICY "hr_documents_update" ON "hr_documents" FOR UPDATE USING (rls.is_hr() OR rls.is_admin()) WITH CHECK (rls.is_hr() OR rls.is_admin());
DROP POLICY IF EXISTS "hr_documents_delete" ON "hr_documents";
CREATE POLICY "hr_documents_delete" ON "hr_documents" FOR DELETE USING (rls.is_hr() OR rls.is_admin());
