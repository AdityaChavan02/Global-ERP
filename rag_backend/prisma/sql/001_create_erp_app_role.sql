-- Phase 1 / Step 3 of the project-centric RBAC rollout.
--
-- Creates `erp_app`: the least-privilege role the application will
-- connect as once the RLS client lands (Phase 4). It is deliberately NOT a
-- superuser, NOT a table owner, and NOT BYPASSRLS, so Row-Level Security
-- policies actually apply to it (the current `postgres` connection has
-- rolbypassrls = true and ignores RLS entirely).
--
-- Idempotent. Run as `postgres` (or any role with CREATEROLE).
-- Password is supplied as the psql variable :'apppw' — do not hardcode it.
--
--   psql "$DIRECT_URL" -v apppw="<generated-password>" \
--        -f prisma/sql/001_create_erp_app_role.sql

\set ON_ERROR_STOP on

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_app') THEN
    CREATE ROLE erp_app LOGIN
      NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
END
$$;

-- Enforce the intended attributes even if the role already existed, and
-- (re)set the password.
ALTER ROLE erp_app WITH LOGIN
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
  PASSWORD :'apppw';

-- DML only. No CREATE on the schema, no TRUNCATE / REFERENCES / TRIGGER,
-- no DDL. RLS policies (added in later phases) do the row-level filtering.
GRANT USAGE ON SCHEMA public TO erp_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO erp_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO erp_app;

-- Tables/sequences created later by `postgres` (Prisma migrations run as
-- postgres) are granted automatically, so future-phase migrations don't
-- silently leave the app unable to read its own new tables.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO erp_app;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO erp_app;

COMMIT;
