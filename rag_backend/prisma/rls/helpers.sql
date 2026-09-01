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

CREATE OR REPLACE FUNCTION rls.is_pmg() RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT rls.claim('department_id') = 'dept-pmg' $$;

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
  SELECT
    rls.claim('department_id') = 'dept-pmg'
    OR rls.claim('role') = 'ADMIN'
    OR EXISTS (
      SELECT 1 FROM public.pmg_project_access a
      WHERE a.project_id = pid
        AND a.employee_id = rls.empno()
        AND a.is_active
        AND CASE min_level
              WHEN 'Basic'      THEN true
              WHEN 'Financials' THEN a.visibility_level IN ('Financials', 'Full')
              WHEN 'Full'       THEN a.visibility_level = 'Full'
              ELSE false
            END
    )
$$;

-- Can the caller edit rows for this project? (can_edit grant, or PMG/ADMIN)
CREATE OR REPLACE FUNCTION rls.project_editable(pid text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$
  SELECT
    rls.claim('department_id') = 'dept-pmg'
    OR rls.claim('role') = 'ADMIN'
    OR EXISTS (
      SELECT 1 FROM public.pmg_project_access a
      WHERE a.project_id = pid
        AND a.employee_id = rls.empno()
        AND a.is_active
        AND a.can_edit
    )
$$;

-- Grant EXECUTE to the app role (functions default to PUBLIC EXECUTE, this
-- is explicit belt-and-braces and harmless to re-run).
GRANT USAGE ON SCHEMA rls TO erp_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA rls TO erp_app;
