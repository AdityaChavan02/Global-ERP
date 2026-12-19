-- Sending to Tally: what to post (the outbox, with an approval step) and which of the company's ledgers plays which role. Safe to run twice.
CREATE TABLE IF NOT EXISTS erp_tally_mapping (
  organization_id text NOT NULL DEFAULT 'default-org',
  company text NOT NULL,
  role    text NOT NULL,
  ledger  text NOT NULL,
  PRIMARY KEY (organization_id, company, role)
);
CREATE TABLE IF NOT EXISTS erp_tally_outbox (
  id              text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id text NOT NULL DEFAULT 'default-org',
  company         text NOT NULL,
  key             text NOT NULL,
  spec            jsonb NOT NULL,
  total           double precision NOT NULL,
  status          text NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval','approved','sent','failed','rejected')),
  requested_by    integer,
  approved_by     integer,
  tally_guid      text,
  error           text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  decided_at      timestamptz,
  sent_at         timestamptz,
  UNIQUE (organization_id, key)
);
ALTER TABLE erp_tally_mapping ENABLE ROW LEVEL SECURITY;
ALTER TABLE erp_tally_outbox ENABLE ROW LEVEL SECURITY;
