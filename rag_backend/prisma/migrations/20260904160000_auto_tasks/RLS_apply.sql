-- Auto-task columns need no RLS of their own (they live on "tasks").
-- This migration also widens task_assignees so a user can add / remove
-- THEMSELVES on any task they can see (self-assignment), on top of the
-- existing "task manager" path, and adds a BEFORE UPDATE trigger on "tasks"
-- so a pure assignee gained that way cannot rewrite structural fields.
-- Apply after migration.sql.
--   psql -1 -v ON_ERROR_STOP=1 -f this
-- Idempotent. Mirrors prisma/rls/generated/00_helpers.sql + 01_project.sql.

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

-- Structural-column guard: a non-manager assignee may only move a task through
-- its own workflow, never rewrite title / description / project / parent /
-- dates. Skipped for the bypass client (no JWT claims). See helpers.sql.
CREATE OR REPLACE FUNCTION rls.tasks_restrict_assignee_edits()
  RETURNS trigger LANGUAGE plpgsql AS
$fn$
BEGIN
  IF NULLIF(current_setting('request.jwt.claims', true), '') IS NULL THEN
    RETURN NEW;
  END IF;
  IF OLD.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() THEN
    RETURN NEW;
  END IF;
  IF ROW(NEW.title, NEW.description, NEW.project_id, NEW.parent_task_id,
         NEW.created_by, NEW.due_date, NEW.start_date)
     IS DISTINCT FROM
     ROW(OLD.title, OLD.description, OLD.project_id, OLD.parent_task_id,
         OLD.created_by, OLD.due_date, OLD.start_date)
  THEN
    RAISE EXCEPTION 'Only the task owner can change its title, description, project, parent or dates.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS tasks_restrict_assignee_edits ON public.tasks;
CREATE TRIGGER tasks_restrict_assignee_edits
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION rls.tasks_restrict_assignee_edits();
