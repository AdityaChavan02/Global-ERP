-- F10/F3.6: any authenticated employee reads the holiday calendar; only
-- HR writes it. Idempotent - safe to re-run.
ALTER TABLE "hr_holidays" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hr_holidays_select" ON "hr_holidays";
CREATE POLICY "hr_holidays_select" ON "hr_holidays" FOR SELECT USING (rls.is_authenticated());
DROP POLICY IF EXISTS "hr_holidays_insert" ON "hr_holidays";
CREATE POLICY "hr_holidays_insert" ON "hr_holidays" FOR INSERT WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_holidays_update" ON "hr_holidays";
CREATE POLICY "hr_holidays_update" ON "hr_holidays" FOR UPDATE USING (rls.is_hr()) WITH CHECK (rls.is_hr());
DROP POLICY IF EXISTS "hr_holidays_delete" ON "hr_holidays";
CREATE POLICY "hr_holidays_delete" ON "hr_holidays" FOR DELETE USING (rls.is_hr());
