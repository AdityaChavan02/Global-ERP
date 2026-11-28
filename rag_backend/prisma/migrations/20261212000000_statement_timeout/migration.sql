-- No single database request may run for more than a minute, so one bad query cannot hold the product.
-- (Backups and restores set their own limit of none.) Takes effect for new connections.
DO $$
BEGIN
  EXECUTE format('ALTER DATABASE %I SET statement_timeout = %L', current_database(), '60s');
  EXECUTE format('ALTER DATABASE %I SET idle_in_transaction_session_timeout = %L', current_database(), '120s');
END $$;
