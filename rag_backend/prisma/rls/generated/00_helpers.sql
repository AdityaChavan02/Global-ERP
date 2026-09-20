-- RLS helper functions. Stable across the whole rollout; the per-cluster
-- policy files depend on these. Idempotent (CREATE OR REPLACE / IF NOT
-- EXISTS). Applied once, before the first cluster's policies.
--
-- All functions are STABLE (not VOLATILE) so the planner can cache them
-- per statement, and read request.jwt.claims which the RLS Prisma client
-- sets via set_config(..., true) at the top of every transaction.

CREATE SCHEMA IF NOT EXISTS rls;

-- Raw claim accessor. Returns NULL when the GUC is unset (unauthenticated
-- path) or the key is absent.
CREATE OR REPLACE FUNCTION rls.claim(k text) RETURNS text
  LANGUAGE sql STABLE AS
$$ SELECT NULLIF(current_setting('request.jwt.claims', true), '')::json ->> k $$;

CREATE OR REPLACE FUNCTION rls.empno() RETURNS text
  LANGUAGE sql STABLE AS $$ SELECT rls.claim('empno') $$;

CREATE OR REPLACE FUNCTION rls.role() RETURNS text
  LANGUAGE sql STABLE AS $$ SELECT COALESCE(rls.claim('role'), 'EMPLOYEE') $$;

CREATE OR REPLACE FUNCTION rls.dept() RETURNS text
  LANGUAGE sql STABLE AS $$ SELECT rls.claim('department_id') $$;

CREATE OR REPLACE FUNCTION rls.email() RETURNS text
  LANGUAGE sql STABLE AS $$ SELECT rls.claim('email') $$;

CREATE OR REPLACE FUNCTION rls.is_authenticated() RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT rls.claim('empno') IS NOT NULL OR rls.claim('email') IS NOT NULL $$;

CREATE OR REPLACE FUNCTION rls.is_admin() RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT rls.claim('role') = 'ADMIN' $$;

-- Active HR-department user (mirrors rbac.ts isHrDepartmentUser: role=HR
-- AND department_id='dept-hr').
CREATE OR REPLACE FUNCTION rls.is_hr() RETURNS boolean
  LANGUAGE sql STABLE AS
$$ SELECT rls.claim('role') = 'HR' AND rls.claim('department_id') = 'dept-hr' $$;

CREATE OR REPLACE FUNCTION rls.is_admin_dept() RETURNS boolean
  LANGUAGE sql STABLE AS
$$ SELECT rls.claim('role') = 'ADMIN' AND rls.claim('department_id') = 'dept-admin' $$;

-- The CEO: a MANAGEMENT-role user flagged is_ceo. Signs employment
-- agreements and has company-wide visibility above the department scope.
-- DB lookup (no claim) so toggling one User row is enough.
CREATE OR REPLACE FUNCTION rls.is_ceo() RETURNS boolean
  LANGUAGE sql STABLE AS
$$ SELECT EXISTS (SELECT 1 FROM "User" u WHERE u.employee_id = rls.empno() AND u.is_ceo = true) $$;

CREATE OR REPLACE FUNCTION rls.is_pmg() RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT rls.claim('department_id') = 'dept-pmg' $$;

-- Finance department: sees every project's financials and may edit
-- billing / collections / finance records company-wide (they own that
-- data), but not project delivery content (scrum tasks, deliverables...).
CREATE OR REPLACE FUNCTION rls.is_finance() RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT rls.claim('department_id') IN ('dept-fin', 'dept-finance') $$;

-- Delivery Head: sees every project and owns the delivery-head remarks /
-- weekly update content.
CREATE OR REPLACE FUNCTION rls.is_delivery() RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT rls.claim('department_id') = 'dept-delivery' $$;

-- Onboarding role set (User.role). EMPLOYEE is the pre-rollout value and is
-- treated exactly like JUNIOR. A "head" (team leader / senior manager /
-- management) sees every project; a junior sees only the projects they are
-- staffed on (pmg_project_assignments). HR is excluded from project access
-- regardless of role.
CREATE OR REPLACE FUNCTION rls.is_head() RETURNS boolean
  LANGUAGE sql STABLE AS
$$ SELECT rls.claim('role') IN ('TEAM_LEADER', 'SENIOR_MANAGER', 'MANAGEMENT')
     AND rls.claim('department_id') <> 'dept-hr' $$;

CREATE OR REPLACE FUNCTION rls.is_junior() RETURNS boolean
  LANGUAGE sql STABLE AS
$$ SELECT rls.claim('role') IN ('JUNIOR', 'EMPLOYEE') $$;

-- Is the caller staffed on this project (pmg_project_assignments)? HR never
-- is for access purposes. SECURITY DEFINER so the lookup is not RLS-filtered.
CREATE OR REPLACE FUNCTION rls.project_assigned(pid text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT NOT rls.is_hr() AND EXISTS (
     SELECT 1 FROM public.pmg_project_assignments a
     WHERE a.project_id = pid AND a.employee_id = rls.empno()
   ) $$;

-- Does the caller hold an active pmg_project_access grant for this project
-- id, at or above min_level? PMG department and ADMIN see every project.
--
-- SECURITY DEFINER (owned by the migration role, which bypasses RLS) so the
-- lookup against pmg_project_access is not itself filtered by that table's
-- own RLS policy -- that would otherwise recurse. search_path is pinned.
CREATE OR REPLACE FUNCTION rls.project_visible(pid text, min_level text DEFAULT 'Basic')
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$
  SELECT CASE min_level
    -- Project financials (billing, collections, contract values, finance
    -- records): locked to the PMG and Finance departments, the CEO, and
    -- senior management (SENIOR_MANAGER / MANAGEMENT). Delivery, department
    -- heads, staffed project members, ADMIN, and per-person 'Financials'
    -- grants no longer inherit financial visibility.
    WHEN 'Financials' THEN
      rls.is_pmg()
      OR rls.is_finance()
      OR rls.is_ceo()
      OR rls.claim('role') IN ('SENIOR_MANAGER', 'MANAGEMENT')

    -- Full project visibility: PMG / ADMIN / Delivery, or an explicit Full
    -- grant. Unchanged.
    WHEN 'Full' THEN
      rls.is_pmg()
      OR rls.is_admin()
      OR rls.is_delivery()
      OR EXISTS (
        SELECT 1 FROM public.pmg_project_access a
        WHERE a.project_id = pid AND a.employee_id = rls.empno()
          AND a.is_active AND a.visibility_level = 'Full'
      )

    -- Basic (non-financial) project data: PMG / ADMIN / Delivery / Finance,
    -- any head, any staffed member, or any active grant. Unchanged.
    ELSE
      rls.is_pmg()
      OR rls.is_admin()
      OR rls.is_delivery()
      OR rls.is_finance()
      OR rls.is_head()
      OR rls.project_assigned(pid)
      OR EXISTS (
        SELECT 1 FROM public.pmg_project_access a
        WHERE a.project_id = pid AND a.employee_id = rls.empno() AND a.is_active
      )
  END
$$;

-- General project-content edits (scrum tasks, deliverables, premortems,
-- www items, assignments): can_edit grant, or PMG/ADMIN. NOT finance,
-- NOT delivery -- those departments own only their own slices (below).
CREATE OR REPLACE FUNCTION rls.project_editable(pid text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$
  SELECT
    rls.is_pmg()
    OR rls.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.pmg_project_access a
      WHERE a.project_id = pid
        AND a.employee_id = rls.empno()
        AND a.is_active
        AND a.can_edit
    )
$$;

-- Billing / collections / finance-record writes: the Finance and PMG
-- departments only. (ADMIN and per-project can_edit grant-holders can no
-- longer write financial rows - matches the 'Financials' read lockdown.)
CREATE OR REPLACE FUNCTION rls.project_financial_editable(pid text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT rls.is_finance() OR rls.is_pmg() $$;

-- Can the caller see this approval request? applicant, any approver in the
-- chain, or HR. SECURITY DEFINER so the hr_approval_requests /
-- hr_approval_steps policies can call it without recursing into each other.
CREATE OR REPLACE FUNCTION rls.approval_visible(req_id text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$
  SELECT rls.is_hr() OR EXISTS (
    SELECT 1 FROM public.hr_approval_requests r
    WHERE r.id = req_id
      AND (
        r.applicant_id = rls.empno()
        OR EXISTS (
          SELECT 1 FROM public.hr_approval_steps s
          WHERE s.approval_request_id = r.id AND s.approver_employee_id = rls.empno()
        )
      )
  )
$$;

-- ── Design Department (drawing register) ─────────────────────────────────
-- Map the caller's department_id claim to the pmg_deliverables.department
-- string. NULL for every non-design department.
CREATE OR REPLACE FUNCTION rls.design_dept_name() RETURNS text
  LANGUAGE sql STABLE AS
$$ SELECT CASE rls.claim('department_id')
     WHEN 'dept-architecture' THEN 'Architecture'
     WHEN 'dept-structural'   THEN 'Structural'
     WHEN 'dept-mechanical'   THEN 'Mechanical'
     WHEN 'dept-electrical'   THEN 'Electrical'
     WHEN 'dept-plumbing'     THEN 'PHE&FF'
     ELSE NULL
   END $$;

-- The caller's own Mechanical sub-discipline band
-- (Employee.design_sub_discipline), or NULL for HODs / generalists /
-- non-Mechanical. SECURITY DEFINER so the Employee lookup is not itself
-- RLS-filtered (and cannot recurse — Employee's policy never calls this).
CREATE OR REPLACE FUNCTION rls.design_sub() RETURNS text
  LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT design_sub_discipline FROM public."Employee" WHERE "EMPNO" = rls.empno() $$;

-- Is the caller a member of design department `dep` allowed to see a
-- register row whose sub-discipline band is `sub`? Mechanical: a banded
-- caller sees only their own band + unbanded rows; an unbanded caller
-- (HOD / generalist) sees every band. Other departments: dept match is enough.
CREATE OR REPLACE FUNCTION rls.is_design_member(dep text, sub text) RETURNS boolean
  LANGUAGE sql STABLE AS
$$ SELECT rls.design_dept_name() = dep
     AND (
       dep <> 'Mechanical'
       OR sub IS NULL
       OR rls.design_sub() IS NULL
       OR rls.design_sub() = sub
     ) $$;

-- Is the caller the HOD / whole-department generalist of design department
-- `dep`? (Write scope: a banded Mechanical member still writes their own
-- band via is_design_member.)
CREATE OR REPLACE FUNCTION rls.is_design_hod(dep text) RETURNS boolean
  LANGUAGE sql STABLE AS
$$ SELECT rls.design_dept_name() = dep AND rls.design_sub() IS NULL $$;

-- Is the CALLER's design department `dep` in scope for project
-- `p_project_id`? PMG picks the scope at project creation and edits it
-- later; a pmg_project_department_scope row present = the department is in
-- scope. For Mechanical, `sub_disciplines` narrows to specific bands and the
-- check is against the CALLER's own band (rls.design_sub()), not any row's
-- sub_discipline -- so a Utility member sees nothing on a project scoped to
-- ELV only, while the Mechanical HOD (design_sub() NULL) and members of an
-- in-scope band still see every row their is_design_member grant allows
-- (banded + unbanded). Empty sub_disciplines = every band.
-- SECURITY DEFINER so the lookup is not itself RLS-filtered (a design caller
-- has no SELECT grant on pmg_project_department_scope). Cannot recurse --
-- that table's own policy never calls this.
CREATE OR REPLACE FUNCTION rls.project_dept_in_scope(p_project_id text, p_department text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT EXISTS (
     SELECT 1 FROM public.pmg_project_department_scope s
     WHERE s.project_id = p_project_id
       AND s.department = p_department
       AND (
         cardinality(s.sub_disciplines) = 0
         OR rls.design_sub() IS NULL
         OR rls.design_sub() = ANY (s.sub_disciplines)
       )
   ) $$;
DROP FUNCTION IF EXISTS rls.project_dept_in_scope(text, text, text);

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

-- Column guard for the general task table. Self-assignment lets anyone who can
-- SEE a task (project members, finance, delivery, project-access grantees) add
-- themselves as an assignee, and the tasks UPDATE policy then grants them a
-- row update via rls.task_assignee_of(). Without this trigger that update is
-- unrestricted - a pure assignee could rewrite the title, move the task to
-- another project, or change its dates. Here a non-manager assignee may only
-- move the task through its own workflow (status / priority / order / tags /
-- time estimate / archive / the auto-task bookkeeping columns).
--
-- Skipped entirely for the bypass client (scheduled jobs, auto-tasks,
-- cross-user writes) which sets no JWT claims, and short-circuited for the
-- task creator / heads / PMG / admin (mirrors rls.task_manageable, inlined so
-- the hot UPDATE path does not re-select the row).
CREATE OR REPLACE FUNCTION rls.tasks_restrict_assignee_edits()
  RETURNS trigger LANGUAGE plpgsql AS
$$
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
$$;

DROP TRIGGER IF EXISTS tasks_restrict_assignee_edits ON public.tasks;
CREATE TRIGGER tasks_restrict_assignee_edits
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION rls.tasks_restrict_assignee_edits();

-- Calendar events (same recursion concern as tasks: events <-> attendees).
CREATE OR REPLACE FUNCTION rls.cal_event_visible(p_id text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT EXISTS (
     SELECT 1 FROM public.calendar_events e WHERE e.id = p_id AND (
       e.created_by = rls.empno() OR rls.is_head() OR rls.is_pmg() OR rls.is_admin()
       OR EXISTS (SELECT 1 FROM public.calendar_event_attendees a WHERE a.event_id = e.id AND a.employee_id = rls.empno())
       OR (e.project_id IS NOT NULL AND rls.project_visible(e.project_id))
     )
   ) $$;

CREATE OR REPLACE FUNCTION rls.cal_event_manageable(p_id text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT EXISTS (
     SELECT 1 FROM public.calendar_events e WHERE e.id = p_id AND (
       e.created_by = rls.empno() OR rls.is_head() OR rls.is_pmg() OR rls.is_admin()
     )
   ) $$;

-- Channels: a channel / DM is visible to its members (and admin); the
-- owner (or admin) manages membership and can archive it. SECURITY DEFINER
-- so the membership lookup is not itself RLS-filtered.
CREATE OR REPLACE FUNCTION rls.channel_member(p_id text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT rls.is_admin() OR EXISTS (
     SELECT 1 FROM public.channel_members m WHERE m.channel_id = p_id AND m.employee_id = rls.empno()
   ) $$;

CREATE OR REPLACE FUNCTION rls.channel_manageable(p_id text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT rls.is_admin() OR EXISTS (
     SELECT 1 FROM public.channels c WHERE c.id = p_id AND c.created_by = rls.empno()
   ) OR EXISTS (
     SELECT 1 FROM public.channel_members m WHERE m.channel_id = p_id AND m.employee_id = rls.empno() AND m.role = 'owner'
   ) $$;

-- F0.5 audit log visibility: can the caller see a row targeting this
-- employee? Bottom-to-top - the employee themself, anyone above them in
-- the reporting chain (recursively, any depth), or HR/ADMIN/CEO. A NULL
-- target (a row not linked to one employee) is HR/ADMIN/CEO only.
-- SECURITY DEFINER so the Employee walk is not itself RLS-filtered -
-- Employee's own policy never calls this, so it cannot recurse.
CREATE OR REPLACE FUNCTION rls.audit_visible(target_empno text) RETURNS boolean
  LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$
  WITH RECURSIVE chain AS (
    SELECT "EMPNO", "reportingManagerId" FROM public."Employee" WHERE "EMPNO" = target_empno
    UNION ALL
    SELECT e."EMPNO", e."reportingManagerId"
    FROM public."Employee" e
    JOIN chain c ON e."EMPNO" = c."reportingManagerId"
  )
  SELECT
    rls.is_admin() OR rls.is_hr() OR rls.is_ceo()
    OR (target_empno IS NOT NULL AND (
      target_empno = rls.empno()
      OR EXISTS (SELECT 1 FROM chain WHERE "EMPNO" = rls.empno())
    ))
$$;

-- Grant EXECUTE to the app role (functions default to PUBLIC EXECUTE, this
-- is explicit belt-and-braces and harmless to re-run).
GRANT USAGE ON SCHEMA rls TO erp_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA rls TO erp_app;
