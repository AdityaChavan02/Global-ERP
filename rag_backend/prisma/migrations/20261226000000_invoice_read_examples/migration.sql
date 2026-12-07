CREATE TABLE IF NOT EXISTS hr_asset_invoice_reads (
    id           TEXT PRIMARY KEY,
    created_at   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    by_empno     TEXT,
    read_with    TEXT NOT NULL,
    server_text  TEXT NOT NULL DEFAULT '',
    browser_text TEXT NOT NULL DEFAULT '',
    proposed     JSONB NOT NULL,
    final        JSONB,
    confirmed_at TIMESTAMP(3)
);
ALTER TABLE hr_asset_invoice_reads ENABLE ROW LEVEL SECURITY;
