-- Three working levels (Junior / Manager / Senior):
--  * Senior management (directors, senior managers, management) can read the audit log.
--  * HR is itself a manager: a manager-level login in the HR department counts as HR.
-- Idempotent.

CREATE OR REPLACE FUNCTION rls.is_senior() RETURNS boolean
  LANGUAGE sql STABLE AS
$$ SELECT rls.claim('role') IN ('DIRECTOR', 'MANAGEMENT', 'SENIOR_MANAGER') $$;

CREATE OR REPLACE FUNCTION rls.is_hr() RETURNS boolean
  LANGUAGE sql STABLE AS
$$ SELECT rls.claim('role') IN ('HR', 'TEAM_LEADER', 'SENIOR_MANAGER') AND rls.claim('department_id') = 'dept-hr' $$;

DROP POLICY IF EXISTS "audit_logs_select" ON "audit_logs";
CREATE POLICY "audit_logs_select" ON "audit_logs" FOR SELECT USING (rls.is_admin() OR rls.is_hr() OR rls.is_senior());
