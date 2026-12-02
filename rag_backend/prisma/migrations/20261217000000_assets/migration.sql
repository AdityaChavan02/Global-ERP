-- Asset register, its history, and consumable stock. Safe to run twice.
CREATE TABLE IF NOT EXISTS hr_assets (
    id text PRIMARY KEY,
    code text NOT NULL UNIQUE,
    barcode text UNIQUE,
    name text NOT NULL,
    category text NOT NULL DEFAULT 'OTHER',
    department text,
    assigned_to text,
    status text NOT NULL DEFAULT 'HEALTHY',
    purchase_date text,
    issue_date text,
    return_date text,
    details jsonb NOT NULL DEFAULT '{}',
    source_type text NOT NULL DEFAULT 'VENDOR',
    vendor_name text,
    vendor_contact text,
    order_ref text,
    purchase_cost double precision,
    warranty_until text,
    service_contact text,
    service_phone text,
    maintenance_days integer,
    last_maintenance_on text,
    next_maintenance_on text,
    maintenance_cost double precision,
    life_years double precision,
    replacement_cost double precision,
    legacy_id text UNIQUE,
    created_by text,
    created_at timestamp(3) NOT NULL DEFAULT now(),
    updated_at timestamp(3) NOT NULL DEFAULT now(),
    deleted_at timestamp(3)
);
CREATE INDEX IF NOT EXISTS hr_assets_department_idx ON hr_assets (department);
CREATE INDEX IF NOT EXISTS hr_assets_assigned_to_idx ON hr_assets (assigned_to);
CREATE TABLE IF NOT EXISTS hr_asset_events (
    id text PRIMARY KEY,
    asset_id text NOT NULL REFERENCES hr_assets(id) ON DELETE CASCADE,
    type text NOT NULL,
    done_on text,
    cost double precision,
    performed_by text,
    from_empno text,
    to_empno text,
    note text,
    by_empno text,
    created_at timestamp(3) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hr_asset_events_asset_idx ON hr_asset_events (asset_id);
CREATE TABLE IF NOT EXISTS hr_consumables (
    id text PRIMARY KEY,
    name text NOT NULL,
    unit text NOT NULL DEFAULT 'pieces',
    department text,
    reorder_level double precision NOT NULL DEFAULT 0,
    stock double precision NOT NULL DEFAULT 0,
    unit_cost double precision,
    supplier text,
    created_at timestamp(3) NOT NULL DEFAULT now(),
    deleted_at timestamp(3)
);
CREATE TABLE IF NOT EXISTS hr_consumable_moves (
    id text PRIMARY KEY,
    consumable_id text NOT NULL REFERENCES hr_consumables(id) ON DELETE CASCADE,
    type text NOT NULL,
    quantity double precision NOT NULL,
    stock_after double precision NOT NULL,
    department text,
    note text,
    cost double precision,
    by_empno text,
    created_at timestamp(3) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hr_consumable_moves_item_idx ON hr_consumable_moves (consumable_id);
ALTER TABLE hr_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE hr_asset_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE hr_consumables ENABLE ROW LEVEL SECURITY;
ALTER TABLE hr_consumable_moves ENABLE ROW LEVEL SECURITY;
