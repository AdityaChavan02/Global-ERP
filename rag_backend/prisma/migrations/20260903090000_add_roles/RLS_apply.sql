-- ═══════════════════════════════════════════════════════════════════════════
-- Onboarding roles + project-access model — RLS helpers.
--
-- Apply MANUALLY (after the two role migrations have run). NOT run by
-- `prisma migrate deploy`.
--   pg_dump -Fc "$DIRECT_URL" -f backup_before_roles.dump   # first!
--   psql "$DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f RLS_apply.sql
--
-- Adds rls.is_head() / rls.is_junior() / rls.project_assigned() and widens
-- rls.project_visible(): every department except HR now reaches a project's
-- content -- a head (TEAM_LEADER / SENIOR_MANAGER / MANAGEMENT) sees every
-- project, a junior sees the projects they are staffed on
-- (pmg_project_assignments). 'Full' visibility still needs an explicit
-- pmg_project_access grant. Purely additive: no caller loses access.
--
-- No policy needs re-creating -- every policy calls these by name.
-- CREATE OR REPLACE throughout, so re-running is a no-op.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION rls.is_head() RETURNS boolean
  LANGUAGE sql STABLE AS
$$ SELECT rls.claim('role') IN ('TEAM_LEADER', 'SENIOR_MANAGER', 'MANAGEMENT')
     AND rls.claim('department_id') <> 'dept-hr' $$;

CREATE OR REPLACE FUNCTION rls.is_junior() RETURNS boolean
  LANGUAGE sql STABLE AS
$$ SELECT rls.claim('role') IN ('JUNIOR', 'EMPLOYEE') $$;

CREATE OR REPLACE FUNCTION rls.project_assigned(pid text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT NOT rls.is_hr() AND EXISTS (
     SELECT 1 FROM public.pmg_project_assignments a
     WHERE a.project_id = pid AND a.employee_id = rls.empno()
   ) $$;

CREATE OR REPLACE FUNCTION rls.project_visible(pid text, min_level text DEFAULT 'Basic')
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$
  SELECT
    rls.is_pmg()
    OR rls.is_admin()
    OR rls.is_delivery()
    OR (rls.is_finance() AND min_level IN ('Basic', 'Financials'))
    OR (min_level IN ('Basic', 'Financials') AND (rls.is_head() OR rls.project_assigned(pid)))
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

GRANT EXECUTE ON FUNCTION rls.is_head() TO erp_app;
GRANT EXECUTE ON FUNCTION rls.is_junior() TO erp_app;
GRANT EXECUTE ON FUNCTION rls.project_assigned(text) TO erp_app;
GRANT EXECUTE ON FUNCTION rls.project_visible(text, text) TO erp_app;
