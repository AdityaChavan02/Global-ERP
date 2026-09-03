-- Verifies the H2 fix: a user who self-assigns to a task they can only SEE
-- (here via the Finance department's company-wide project visibility) gains
-- the ability to move it through its workflow, but NOT to rewrite its
-- structural fields. Non-destructive - wraps everything in a rollback.
--
--   PGPASSWORD=test psql -h localhost -p 55432 -U postgres -d hrms_test \
--     -v ON_ERROR_STOP=1 -f prisma/rls/verify_task_edit_guard.sql
--
-- Expected: a run of "PASS ..." NOTICEs and "ALL CHECKS PASSED" at the end.
-- Any "FAIL ..." raises and aborts.

\set ON_ERROR_STOP on
BEGIN;

-- ---- fixtures (as the superuser / bypass role) ----
INSERT INTO pmg_projects (id, "srNo", "projectId", "projectName", updated_at)
VALUES ('guard_proj', 9999, 'GUARD-P1', 'Guard Test Project', now());

INSERT INTO tasks (id, title, description, status, priority, order_key,
                   created_by, project_id, due_date, created_at, updated_at)
VALUES ('guard_task', 'original title', 'original body', 'TO_DO', 'NONE', 0,
        'EMP_OWNER', 'GUARD-P1', '2026-12-01', now(), now());

-- ---- switch into an RLS-bound session as a Finance junior (NOT a manager) ----
SELECT set_config('request.jwt.claims',
  '{"empno":"EMP_FIN","role":"JUNIOR","department_id":"dept-fin","email":"fin@test.local"}', true);
SET LOCAL ROLE erp_app;

DO $$
BEGIN
  -- 1. the task is visible (Finance sees every project) so self-assignment works
  INSERT INTO task_assignees (task_id, employee_id) VALUES ('guard_task', 'EMP_FIN');
  RAISE NOTICE 'PASS: non-manager self-assigned to a project-visible task';

  -- 2. a workflow move is allowed for a pure assignee
  UPDATE tasks SET status = 'IN_PROGRESS', priority = 'HIGH', order_key = 5
   WHERE id = 'guard_task';
  RAISE NOTICE 'PASS: assignee moved status / priority / order';

  -- 3. rewriting the title must be blocked
  BEGIN
    UPDATE tasks SET title = 'hijacked' WHERE id = 'guard_task';
    RAISE EXCEPTION 'FAIL: assignee was allowed to change the title';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: title change blocked';
  END;

  -- 4. moving the task to another project must be blocked
  BEGIN
    UPDATE tasks SET project_id = NULL WHERE id = 'guard_task';
    RAISE EXCEPTION 'FAIL: assignee was allowed to change the project';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: project change blocked';
  END;

  -- 5. changing the due date must be blocked
  BEGIN
    UPDATE tasks SET due_date = '2099-01-01' WHERE id = 'guard_task';
    RAISE EXCEPTION 'FAIL: assignee was allowed to change the due date';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: due-date change blocked';
  END;
END $$;

-- ---- the task owner is unaffected ----
SELECT set_config('request.jwt.claims',
  '{"empno":"EMP_OWNER","role":"JUNIOR","department_id":"dept-structural","email":"owner@test.local"}', true);
DO $$
BEGIN
  UPDATE tasks SET title = 'owner renamed it' WHERE id = 'guard_task';
  RAISE NOTICE 'PASS: the task creator can still rename it';
END $$;

-- ---- the bypass client (no JWT claims) is unaffected ----
RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);
DO $$
BEGIN
  UPDATE tasks SET title = 'bypass renamed it', project_id = NULL WHERE id = 'guard_task';
  RAISE NOTICE 'PASS: the bypass client (scheduled jobs / auto-tasks) is not restricted';
END $$;

DO $$ BEGIN RAISE NOTICE 'ALL CHECKS PASSED'; END $$;

ROLLBACK;
