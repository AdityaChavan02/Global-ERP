-- Old audit rows are packed into one compressed row per month so the live table stays small.
CREATE TABLE IF NOT EXISTS "audit_log_archive" (
    "month" TEXT PRIMARY KEY,
    "row_count" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "bytes_before" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
