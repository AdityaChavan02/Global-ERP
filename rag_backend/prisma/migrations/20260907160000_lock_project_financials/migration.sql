-- Lock project financial data to PMG + Finance + CEO + senior management.
--
-- Before: rls.project_visible(pid, 'Financials') was true for all PMG, all
-- Delivery, the Finance department, EVERY department head, and EVERY employee
-- staffed on the project, plus anyone holding a per-person 'Financials'
-- pmg_project_access grant. So billing, collections and contract/order values
-- leaked far past the people who should see them.
--
-- After: the 'Financials' tier is true only for the PMG and Finance
-- departments, the CEO (User.is_ceo), and senior management roles
-- (SENIOR_MANAGER / MANAGEMENT). Delivery, department heads, staffed members,
-- ADMIN, and per-person 'Financials' grants no longer inherit it. The 'Basic'
-- and 'Full' tiers (all non-financial project data) are unchanged.
--
-- rls.project_financial_editable() (writes to the billing / collections /
-- finance-record tables) is likewise narrowed to Finance + PMG only.
--
-- These are the SELECT/INSERT/UPDATE/DELETE gates for:
--   pmg_billing_collection_entries, pmg_billing_collection_months,
--   project_finance_records
-- (the only callers of project_visible(_, 'Financials') / project_financial_editable).
--
-- No schema change. Idempotent (CREATE OR REPLACE). Apply MANUALLY per
-- RUNBOOK section 5:
--   psql "$PROD_DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f migration.sql

CREATE OR REPLACE FUNCTION rls.project_visible(pid text, min_level text DEFAULT 'Basic')
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$
  SELECT CASE min_level
    -- Project financials: PMG + Finance departments, the CEO, and senior
    -- management (SENIOR_MANAGER / MANAGEMENT) only.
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

CREATE OR REPLACE FUNCTION rls.project_financial_editable(pid text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT rls.is_finance() OR rls.is_pmg() $$;

GRANT EXECUTE ON FUNCTION rls.project_visible(text, text) TO erp_app;
GRANT EXECUTE ON FUNCTION rls.project_financial_editable(text) TO erp_app;
