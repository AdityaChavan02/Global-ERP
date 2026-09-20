-- job_locks is internal: only the bypass (BYPASSRLS) client ever touches it.
-- Enable RLS with no policy = deny-all for erp_app, and grant it nothing.
-- Apply after migration.sql. Idempotent. Mirrors generated/04_reference_system.sql.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'job_locks') THEN
    RAISE EXCEPTION 'Aborting: run migration.sql first (job_locks missing)';
  END IF;
END $$;

REVOKE ALL ON "job_locks" FROM erp_app;
ALTER TABLE "job_locks" ENABLE ROW LEVEL SECURITY;
