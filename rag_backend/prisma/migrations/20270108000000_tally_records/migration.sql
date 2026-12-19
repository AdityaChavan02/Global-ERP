-- The cloud copy of what the Tally agent reads: one row per Tally object, replaced only when it changed. Safe to run twice.
CREATE TABLE IF NOT EXISTS erp_tally_record (
  organization_id text NOT NULL DEFAULT 'default-org',
  company     text NOT NULL,
  kind        text NOT NULL,
  guid        text NOT NULL,
  name        text,
  voucher_date date,
  hash        text NOT NULL,
  payload     jsonb NOT NULL,
  first_seen  timestamptz NOT NULL DEFAULT now(),
  last_seen   timestamptz NOT NULL DEFAULT now(),
  changed_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz,
  PRIMARY KEY (organization_id, company, kind, guid)
);
CREATE INDEX IF NOT EXISTS erp_tally_record_kind_date ON erp_tally_record (organization_id, company, kind, voucher_date);
CREATE INDEX IF NOT EXISTS erp_tally_record_name ON erp_tally_record (organization_id, company, kind, name);
ALTER TABLE erp_tally_record ENABLE ROW LEVEL SECURITY;
