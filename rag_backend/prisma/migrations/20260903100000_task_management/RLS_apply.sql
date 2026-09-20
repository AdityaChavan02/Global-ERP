-- =========================================================================
-- Task management -- RLS (v2: SECURITY DEFINER helpers, no policy recursion).
--
-- Apply MANUALLY, after migration.sql. psql -1 -v ON_ERROR_STOP=1 -f this.
-- v1 had tasks <-> task_assignees policies referencing each other inline,
-- which Postgres rejected as 'infinite recursion detected in policy'. v2
-- routes every cross-table check through rls.task_visible / task_editable /
-- task_manageable / task_assignee_of, all SECURITY DEFINER (they read the
-- tables directly and never re-enter RLS). Idempotent.
-- =========================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'tasks') THEN
    RAISE EXCEPTION 'Aborting: run migration.sql first (tasks table missing)';
  END IF;
END $$;

-- 1. helpers
-- ── Tasks ────────────────────────────────────────────────────────────────
-- The tasks / task_assignees policies reference each other, so the checks
-- run as SECURITY DEFINER helpers that read the tables directly and never
-- re-enter RLS (which would recurse). One task is:
--   visible    - to its creator, its assignees, heads / PMG / admin, and
--                anyone who can see its project
--   editable   - status / checklist / comments: creator + assignees + heads
--   manageable - assignee list + delete: creator + heads
CREATE OR REPLACE FUNCTION rls.task_assignee_of(p_task_id text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT EXISTS (SELECT 1 FROM public.task_assignees a WHERE a.task_id = p_task_id AND a.employee_id = rls.empno()) $$;

CREATE OR REPLACE FUNCTION rls.task_visible(p_task_id text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT EXISTS (
     SELECT 1 FROM public.tasks t WHERE t.id = p_task_id AND (
       t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head()
       OR EXISTS (SELECT 1 FROM public.task_assignees a WHERE a.task_id = t.id AND a.employee_id = rls.empno())
       OR (t.project_id IS NOT NULL AND rls.project_visible(t.project_id))
     )
   ) $$;

CREATE OR REPLACE FUNCTION rls.task_editable(p_task_id text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT EXISTS (
     SELECT 1 FROM public.tasks t WHERE t.id = p_task_id AND (
       t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head()
       OR EXISTS (SELECT 1 FROM public.task_assignees a WHERE a.task_id = t.id AND a.employee_id = rls.empno())
     )
   ) $$;

CREATE OR REPLACE FUNCTION rls.task_manageable(p_task_id text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT EXISTS (
     SELECT 1 FROM public.tasks t WHERE t.id = p_task_id AND (
       t.created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head()
     )
   ) $$;
GRANT EXECUTE ON FUNCTION rls.task_assignee_of(text) TO erp_app;
GRANT EXECUTE ON FUNCTION rls.task_visible(text) TO erp_app;
GRANT EXECUTE ON FUNCTION rls.task_editable(text) TO erp_app;
GRANT EXECUTE ON FUNCTION rls.task_manageable(text) TO erp_app;

-- 2. policies
-- tasks  [PROJECT  //  general task system (List/Board/Calendar/Gantt); separate from pmg_scrum_tasks. Cross-table checks use SECURITY DEFINER helpers to avoid policy recursion]
ALTER TABLE "tasks" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tasks_select" ON "tasks";
CREATE POLICY "tasks_select" ON "tasks" FOR SELECT USING (created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR rls.task_assignee_of(id) OR (project_id IS NOT NULL AND rls.project_visible(project_id)));
DROP POLICY IF EXISTS "tasks_insert" ON "tasks";
CREATE POLICY "tasks_insert" ON "tasks" FOR INSERT WITH CHECK (created_by = rls.empno() AND NOT rls.is_hr());
DROP POLICY IF EXISTS "tasks_update" ON "tasks";
CREATE POLICY "tasks_update" ON "tasks" FOR UPDATE USING (created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR rls.task_assignee_of(id)) WITH CHECK (created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head() OR rls.task_assignee_of(id));
DROP POLICY IF EXISTS "tasks_delete" ON "tasks";
CREATE POLICY "tasks_delete" ON "tasks" FOR DELETE USING (created_by = rls.empno() OR rls.is_pmg() OR rls.is_admin() OR rls.is_head());

-- task_assignees  [PROJECT  //  task <-> employee; managed by the task creator / heads / PMG / admin]
ALTER TABLE "task_assignees" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "task_assignees_select" ON "task_assignees";
CREATE POLICY "task_assignees_select" ON "task_assignees" FOR SELECT USING (rls.task_visible(task_id));
DROP POLICY IF EXISTS "task_assignees_insert" ON "task_assignees";
CREATE POLICY "task_assignees_insert" ON "task_assignees" FOR INSERT WITH CHECK (rls.task_manageable(task_id));
DROP POLICY IF EXISTS "task_assignees_update" ON "task_assignees";
CREATE POLICY "task_assignees_update" ON "task_assignees" FOR UPDATE USING (rls.task_manageable(task_id)) WITH CHECK (rls.task_manageable(task_id));
DROP POLICY IF EXISTS "task_assignees_delete" ON "task_assignees";
CREATE POLICY "task_assignees_delete" ON "task_assignees" FOR DELETE USING (rls.task_manageable(task_id));

-- task_checklist_items  [PROJECT  //  checklist items inherit the task's edit scope (creator + assignees + heads)]
ALTER TABLE "task_checklist_items" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "task_checklist_items_select" ON "task_checklist_items";
CREATE POLICY "task_checklist_items_select" ON "task_checklist_items" FOR SELECT USING (rls.task_visible(task_id));
DROP POLICY IF EXISTS "task_checklist_items_insert" ON "task_checklist_items";
CREATE POLICY "task_checklist_items_insert" ON "task_checklist_items" FOR INSERT WITH CHECK (rls.task_editable(task_id));
DROP POLICY IF EXISTS "task_checklist_items_update" ON "task_checklist_items";
CREATE POLICY "task_checklist_items_update" ON "task_checklist_items" FOR UPDATE USING (rls.task_editable(task_id)) WITH CHECK (rls.task_editable(task_id));
DROP POLICY IF EXISTS "task_checklist_items_delete" ON "task_checklist_items";
CREATE POLICY "task_checklist_items_delete" ON "task_checklist_items" FOR DELETE USING (rls.task_editable(task_id));

-- task_comments  [PROJECT  //  comment thread; author writes their own, heads may delete]
ALTER TABLE "task_comments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "task_comments_select" ON "task_comments";
CREATE POLICY "task_comments_select" ON "task_comments" FOR SELECT USING (rls.task_visible(task_id));
DROP POLICY IF EXISTS "task_comments_insert" ON "task_comments";
CREATE POLICY "task_comments_insert" ON "task_comments" FOR INSERT WITH CHECK (author_empno = rls.empno() AND rls.task_visible(task_id));
DROP POLICY IF EXISTS "task_comments_update" ON "task_comments";
CREATE POLICY "task_comments_update" ON "task_comments" FOR UPDATE USING (author_empno = rls.empno()) WITH CHECK (author_empno = rls.empno());
DROP POLICY IF EXISTS "task_comments_delete" ON "task_comments";
CREATE POLICY "task_comments_delete" ON "task_comments" FOR DELETE USING (author_empno = rls.empno() OR rls.task_manageable(task_id));

-- task_activity  [PROJECT  //  append-only activity feed]
ALTER TABLE "task_activity" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "task_activity_select" ON "task_activity";
CREATE POLICY "task_activity_select" ON "task_activity" FOR SELECT USING (rls.task_visible(task_id));
DROP POLICY IF EXISTS "task_activity_insert" ON "task_activity";
CREATE POLICY "task_activity_insert" ON "task_activity" FOR INSERT WITH CHECK (actor_empno = rls.empno());

