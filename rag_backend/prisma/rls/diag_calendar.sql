-- Diagnostic for the calendar_events insert 500 (run against prod, read-only:
-- the write attempt is wrapped in a transaction that is ROLLED BACK).
\set ON_ERROR_STOP off

\echo '=== 1. triggers on calendar_events ==='
SELECT tgname,
       tgenabled,
       pg_get_triggerdef(oid) AS def
FROM   pg_trigger
WHERE  tgrelid = 'public.calendar_events'::regclass
  AND  NOT tgisinternal;

\echo '=== 2. triggers on tasks (for comparison) ==='
SELECT tgname, tgenabled, pg_get_triggerdef(oid) AS def
FROM   pg_trigger
WHERE  tgrelid = 'public.tasks'::regclass
  AND  NOT tgisinternal;

\echo '=== 3. constraints on calendar_events ==='
SELECT conname, contype, pg_get_constraintdef(oid) AS def
FROM   pg_constraint
WHERE  conrelid = 'public.calendar_events'::regclass;

\echo '=== 4. columns of calendar_events ==='
SELECT column_name, data_type, is_nullable, column_default
FROM   information_schema.columns
WHERE  table_schema = 'public' AND table_name = 'calendar_events'
ORDER  BY ordinal_position;

\echo '=== 5. RLS state + policies on calendar_events ==='
SELECT relrowsecurity, relforcerowsecurity
FROM   pg_class WHERE oid = 'public.calendar_events'::regclass;
SELECT polname, polcmd, polpermissive,
       pg_get_expr(polqual, polrelid)      AS using_expr,
       pg_get_expr(polwithcheck, polrelid) AS check_expr
FROM   pg_policy WHERE polrelid = 'public.calendar_events'::regclass
ORDER  BY polname;

\echo '=== 6. live insert as erp_app with claims set (ROLLED BACK) ==='
BEGIN;
SET LOCAL ROLE erp_app;
SELECT set_config(
  'request.jwt.claims',
  '{"role":"EMPLOYEE","empno":"AS9005","department_id":"dept-mechanical","email":"karan@example.com"}',
  true);
SELECT rls.empno() AS claims_empno, rls.is_hr() AS is_hr;
INSERT INTO calendar_events (id, title, date, all_day, created_by, created_at, updated_at)
VALUES (gen_random_uuid()::text, '[DIAG] delete me', '2026-09-19', true, 'AS9005', now(), now());
ROLLBACK;

\echo '=== done (all changes rolled back) ==='
