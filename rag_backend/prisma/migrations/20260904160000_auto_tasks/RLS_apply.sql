-- Auto-task columns need no RLS of their own (they live on "tasks").
-- This migration also widens task_assignees so a user can add / remove
-- THEMSELVES on any task they can see (self-assignment), on top of the
-- existing "task manager" path. Apply after migration.sql.
--   psql -1 -v ON_ERROR_STOP=1 -f this
-- Idempotent. Mirrors prisma/rls/generated/01_project.sql.

DROP POLICY IF EXISTS "task_assignees_insert" ON "task_assignees";
CREATE POLICY "task_assignees_insert" ON "task_assignees" FOR INSERT
  WITH CHECK (rls.task_manageable(task_id) OR (employee_id = rls.empno() AND rls.task_visible(task_id)));

DROP POLICY IF EXISTS "task_assignees_update" ON "task_assignees";
CREATE POLICY "task_assignees_update" ON "task_assignees" FOR UPDATE
  USING (rls.task_manageable(task_id) OR employee_id = rls.empno())
  WITH CHECK (rls.task_manageable(task_id) OR employee_id = rls.empno());

DROP POLICY IF EXISTS "task_assignees_delete" ON "task_assignees";
CREATE POLICY "task_assignees_delete" ON "task_assignees" FOR DELETE
  USING (rls.task_manageable(task_id) OR employee_id = rls.empno());
