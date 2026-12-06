-- Parts inside assets, their invoices, breakdowns, and how critical a machine is. Safe to run twice.
ALTER TABLE hr_assets ADD COLUMN IF NOT EXISTS parent_id text REFERENCES hr_assets(id) ON DELETE SET NULL;
ALTER TABLE hr_assets ADD COLUMN IF NOT EXISTS placement text NOT NULL DEFAULT 'IN_USE';
ALTER TABLE hr_assets ADD COLUMN IF NOT EXISTS criticality text;
ALTER TABLE hr_assets ADD COLUMN IF NOT EXISTS spare_on_hand boolean;
ALTER TABLE hr_assets ADD COLUMN IF NOT EXISTS lead_time_days integer;
ALTER TABLE hr_assets ADD COLUMN IF NOT EXISTS standby text;
CREATE INDEX IF NOT EXISTS hr_assets_parent_idx ON hr_assets (parent_id);
-- The machine a cost was spent on at the time, so it stays in that machine's total after a part is taken out.
ALTER TABLE hr_asset_events ADD COLUMN IF NOT EXISTS machine_id text;
CREATE INDEX IF NOT EXISTS hr_asset_events_machine_idx ON hr_asset_events (machine_id);
ALTER TABLE hr_consumable_moves ADD COLUMN IF NOT EXISTS asset_id text;
CREATE TABLE IF NOT EXISTS hr_asset_files (
    id text PRIMARY KEY,
    asset_id text NOT NULL REFERENCES hr_assets(id) ON DELETE CASCADE,
    kind text NOT NULL DEFAULT 'INVOICE',
    filename text NOT NULL,
    storage_path text NOT NULL,
    mime_type text,
    size integer NOT NULL DEFAULT 0,
    amount double precision,
    doc_date text,
    note text,
    uploaded_by text,
    created_at timestamp(3) NOT NULL DEFAULT now(),
    deleted_at timestamp(3)
);
CREATE INDEX IF NOT EXISTS hr_asset_files_asset_idx ON hr_asset_files (asset_id);
CREATE TABLE IF NOT EXISTS hr_asset_breakdowns (
    id text PRIMARY KEY,
    asset_id text NOT NULL REFERENCES hr_assets(id) ON DELETE CASCADE,
    stopped_at timestamp(3) NOT NULL,
    restored_at timestamp(3),
    problem text NOT NULL,
    cause text,
    action text,
    stopped_work boolean NOT NULL DEFAULT true,
    cost double precision,
    performed_by text,
    reported_by text,
    closed_by text,
    created_at timestamp(3) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hr_asset_breakdowns_asset_idx ON hr_asset_breakdowns (asset_id);
ALTER TABLE hr_asset_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE hr_asset_breakdowns ENABLE ROW LEVEL SECURITY;
