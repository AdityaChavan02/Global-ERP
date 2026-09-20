-- F0.5: bottom-to-top audit-log visibility. Idempotent - safe to re-run.
-- Mirrors prisma/rls/generated/00_helpers.sql + 04_reference_system.sql
-- after the prisma/rls/config.ts + helpers.sql edit for this feature.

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

GRANT EXECUTE ON FUNCTION rls.audit_visible(text) TO erp_app;

ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "audit_logs_select" ON "audit_logs";
CREATE POLICY "audit_logs_select" ON "audit_logs" FOR SELECT USING (rls.audit_visible("targetEmpno"));
DROP POLICY IF EXISTS "audit_logs_insert" ON "audit_logs";
CREATE POLICY "audit_logs_insert" ON "audit_logs" FOR INSERT WITH CHECK (rls.is_authenticated());
