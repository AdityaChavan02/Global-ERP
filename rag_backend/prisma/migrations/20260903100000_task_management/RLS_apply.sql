-- =========================================================================
-- Task management -- RLS.
--
-- Apply MANUALLY, after migration.sql. NOT run by prisma migrate deploy.
--   psql "$DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f RLS_apply.sql
--
-- A task is visible to its creator, its assignees, anyone who can see the
-- project it hangs off, and heads / PMG / admin. HR cannot create tasks.
-- Idempotent (DROP IF EXISTS + CREATE).
-- =========================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'tasks') THEN
    RAISE EXCEPTION 'Aborting: run migration.sql first (tasks table missing)';
  END IF;
END $$;

-- tasks  [PROJECT  //  general task system (List/Board/Calendar/Gantt); separate from pmg_scrum_tasks]
ALTER TABLE "tasks" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tasks_select" ON "tasks";
CREATE POLICY "tasks_select" ON "tasks" FOR SELECT USING (created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = tasks.id AND ta.employee_id = rls.empno()) OR (project_id IS NOT NULL AND rls.project_visible(project_id)));
DROP POLICY IF EXISTS "tasks_insert" ON "tasks";
CREATE POLICY "tasks_insert" ON "tasks" FOR INSERT WITH CHECK (created_by = rls.empno() AND NOT rls.is_hr());
DROP POLICY IF EXISTS "tasks_update" ON "tasks";
CREATE POLICY "tasks_update" ON "tasks" FOR UPDATE USING (created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = tasks.id AND ta.employee_id = rls.empno())) WITH CHECK (created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = tasks.id AND ta.employee_id = rls.empno()));
DROP POLICY IF EXISTS "tasks_delete" ON "tasks";
CREATE POLICY "tasks_delete" ON "tasks" FOR DELETE USING (created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head());

-- task_assignees  [PROJECT  //  task <-> employee; managed by the task creator / heads / PMG / admin]
ALTER TABLE "task_assignees" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "task_assignees_select" ON "task_assignees";
CREATE POLICY "task_assignees_select" ON "task_assignees" FOR SELECT USING (EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_assignees.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.employee_id = rls.empno()) OR (t.project_id IS NOT NULL AND rls.project_visible(t.project_id)))));
DROP POLICY IF EXISTS "task_assignees_insert" ON "task_assignees";
CREATE POLICY "task_assignees_insert" ON "task_assignees" FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_assignees.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head())));
DROP POLICY IF EXISTS "task_assignees_update" ON "task_assignees";
CREATE POLICY "task_assignees_update" ON "task_assignees" FOR UPDATE USING (EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_assignees.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head()))) WITH CHECK (EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_assignees.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head())));
DROP POLICY IF EXISTS "task_assignees_delete" ON "task_assignees";
CREATE POLICY "task_assignees_delete" ON "task_assignees" FOR DELETE USING (EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_assignees.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head())));

-- task_checklist_items  [PROJECT  //  checklist items inherit the task's edit scope (creator + assignees + heads)]
ALTER TABLE "task_checklist_items" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "task_checklist_items_select" ON "task_checklist_items";
CREATE POLICY "task_checklist_items_select" ON "task_checklist_items" FOR SELECT USING (EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_checklist_items.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.employee_id = rls.empno()) OR (t.project_id IS NOT NULL AND rls.project_visible(t.project_id)))));
DROP POLICY IF EXISTS "task_checklist_items_insert" ON "task_checklist_items";
CREATE POLICY "task_checklist_items_insert" ON "task_checklist_items" FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_checklist_items.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.employee_id = rls.empno()))));
DROP POLICY IF EXISTS "task_checklist_items_update" ON "task_checklist_items";
CREATE POLICY "task_checklist_items_update" ON "task_checklist_items" FOR UPDATE USING (EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_checklist_items.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.employee_id = rls.empno())))) WITH CHECK (EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_checklist_items.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.employee_id = rls.empno()))));
DROP POLICY IF EXISTS "task_checklist_items_delete" ON "task_checklist_items";
CREATE POLICY "task_checklist_items_delete" ON "task_checklist_items" FOR DELETE USING (EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_checklist_items.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.employee_id = rls.empno()))));

-- task_comments  [PROJECT  //  comment thread; author writes their own, heads may delete]
ALTER TABLE "task_comments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "task_comments_select" ON "task_comments";
CREATE POLICY "task_comments_select" ON "task_comments" FOR SELECT USING (EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_comments.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.employee_id = rls.empno()) OR (t.project_id IS NOT NULL AND rls.project_visible(t.project_id)))));
DROP POLICY IF EXISTS "task_comments_insert" ON "task_comments";
CREATE POLICY "task_comments_insert" ON "task_comments" FOR INSERT WITH CHECK (author_empno = rls.empno() AND EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_comments.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.employee_id = rls.empno()) OR (t.project_id IS NOT NULL AND rls.project_visible(t.project_id)))));
DROP POLICY IF EXISTS "task_comments_update" ON "task_comments";
CREATE POLICY "task_comments_update" ON "task_comments" FOR UPDATE USING (author_empno = rls.empno()) WITH CHECK (author_empno = rls.empno());
DROP POLICY IF EXISTS "task_comments_delete" ON "task_comments";
CREATE POLICY "task_comments_delete" ON "task_comments" FOR DELETE USING (author_empno = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head());

-- task_activity  [PROJECT  //  append-only activity feed]
ALTER TABLE "task_activity" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "task_activity_select" ON "task_activity";
CREATE POLICY "task_activity_select" ON "task_activity" FOR SELECT USING (EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_activity.task_id AND (t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.employee_id = rls.empno()) OR (t.project_id IS NOT NULL AND rls.project_visible(t.project_id)))));
DROP POLICY IF EXISTS "task_activity_insert" ON "task_activity";
CREATE POLICY "task_activity_insert" ON "task_activity" FOR INSERT WITH CHECK (actor_empno = rls.empno());

