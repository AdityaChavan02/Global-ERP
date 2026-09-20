-- Let a design HOD / member write the PMG delivery board + weekly-update
-- rows for their own in-scope department.
--
-- Before: pmg_scrum_tasks and pmg_hod_weekly_updates gated every
-- INSERT/UPDATE/DELETE on rls.project_editable(project_id), which is true
-- only for PMG, ADMIN and per-person pmg_project_access grant holders.
-- Design HODs hold no such grant by design, so:
--   * the "Weekly Status & Planning Update" box in every department
--     dashboard silently failed to save (0 rows in prod), and
--   * design HODs could not add a manual scrum task -- only the system
--     auto_deadline sync worked, because it runs on the bypass client.
--
-- After: both tables also allow a caller who is the design HOD
-- (rls.is_design_hod) or a design member (rls.is_design_member, any
-- Mechanical band) of the row's `department`, provided PMG put that
-- department in scope for the project (rls.project_dept_in_scope). This is
-- the same ownership rule pmg_deliverables already uses. The SELECT policy
-- is widened to match so a design HOD can read back the row they just
-- wrote (and Prisma's INSERT ... RETURNING succeeds). PMG / Finance /
-- Delivery / head visibility via rls.project_visible is unchanged.
--
-- No schema change. Idempotent (DROP POLICY IF EXISTS / CREATE POLICY).
-- Prisma wraps this file in a transaction; it is also safe to hand-apply
-- per RUNBOOK section 5:
--   psql "$PROD_DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f migration.sql

-- pmg_scrum_tasks -----------------------------------------------------------
ALTER TABLE "pmg_scrum_tasks" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_scrum_tasks_select" ON "pmg_scrum_tasks";
CREATE POLICY "pmg_scrum_tasks_select" ON "pmg_scrum_tasks" FOR SELECT USING (rls.project_visible(project_id) OR ((rls.is_design_hod(department) OR rls.is_design_member(department, NULL)) AND rls.project_dept_in_scope(project_id, department)));
DROP POLICY IF EXISTS "pmg_scrum_tasks_insert" ON "pmg_scrum_tasks";
CREATE POLICY "pmg_scrum_tasks_insert" ON "pmg_scrum_tasks" FOR INSERT WITH CHECK (rls.project_editable(project_id) OR ((rls.is_design_hod(department) OR rls.is_design_member(department, NULL)) AND rls.project_dept_in_scope(project_id, department)));
DROP POLICY IF EXISTS "pmg_scrum_tasks_update" ON "pmg_scrum_tasks";
CREATE POLICY "pmg_scrum_tasks_update" ON "pmg_scrum_tasks" FOR UPDATE USING (rls.project_editable(project_id) OR ((rls.is_design_hod(department) OR rls.is_design_member(department, NULL)) AND rls.project_dept_in_scope(project_id, department))) WITH CHECK (rls.project_editable(project_id) OR ((rls.is_design_hod(department) OR rls.is_design_member(department, NULL)) AND rls.project_dept_in_scope(project_id, department)));
DROP POLICY IF EXISTS "pmg_scrum_tasks_delete" ON "pmg_scrum_tasks";
CREATE POLICY "pmg_scrum_tasks_delete" ON "pmg_scrum_tasks" FOR DELETE USING (rls.project_editable(project_id) OR ((rls.is_design_hod(department) OR rls.is_design_member(department, NULL)) AND rls.project_dept_in_scope(project_id, department)));

-- pmg_hod_weekly_updates --------------------------------------------------
ALTER TABLE "pmg_hod_weekly_updates" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pmg_hod_weekly_updates_select" ON "pmg_hod_weekly_updates";
CREATE POLICY "pmg_hod_weekly_updates_select" ON "pmg_hod_weekly_updates" FOR SELECT USING (rls.project_visible(project_id) OR ((rls.is_design_hod(department) OR rls.is_design_member(department, NULL)) AND rls.project_dept_in_scope(project_id, department)));
DROP POLICY IF EXISTS "pmg_hod_weekly_updates_insert" ON "pmg_hod_weekly_updates";
CREATE POLICY "pmg_hod_weekly_updates_insert" ON "pmg_hod_weekly_updates" FOR INSERT WITH CHECK (rls.project_editable(project_id) OR ((rls.is_design_hod(department) OR rls.is_design_member(department, NULL)) AND rls.project_dept_in_scope(project_id, department)));
DROP POLICY IF EXISTS "pmg_hod_weekly_updates_update" ON "pmg_hod_weekly_updates";
CREATE POLICY "pmg_hod_weekly_updates_update" ON "pmg_hod_weekly_updates" FOR UPDATE USING (rls.project_editable(project_id) OR ((rls.is_design_hod(department) OR rls.is_design_member(department, NULL)) AND rls.project_dept_in_scope(project_id, department))) WITH CHECK (rls.project_editable(project_id) OR ((rls.is_design_hod(department) OR rls.is_design_member(department, NULL)) AND rls.project_dept_in_scope(project_id, department)));
DROP POLICY IF EXISTS "pmg_hod_weekly_updates_delete" ON "pmg_hod_weekly_updates";
CREATE POLICY "pmg_hod_weekly_updates_delete" ON "pmg_hod_weekly_updates" FOR DELETE USING (rls.project_editable(project_id) OR ((rls.is_design_hod(department) OR rls.is_design_member(department, NULL)) AND rls.project_dept_in_scope(project_id, department)));
