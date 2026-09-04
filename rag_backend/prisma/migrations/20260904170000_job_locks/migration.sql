-- Single-run guard for the daily job batch (multi-instance safe). Additive,
-- guarded, idempotent. Apply RLS_apply.sql after this.

CREATE TABLE IF NOT EXISTS "job_locks" (
    "name"      TEXT NOT NULL,
    "locked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_by" TEXT,
    CONSTRAINT "job_locks_pkey" PRIMARY KEY ("name")
);
