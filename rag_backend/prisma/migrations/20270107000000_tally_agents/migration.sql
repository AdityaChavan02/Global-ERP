-- Tally connection: a small agent on the customer's PC pairs once with a code, then reports in. Safe to run twice.
CREATE TABLE IF NOT EXISTS erp_tally_pairing (
  id              text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id text NOT NULL DEFAULT 'default-org',
  code_hash       text NOT NULL,
  created_by      integer,
  expires_at      timestamptz NOT NULL,
  used_at         timestamptz
);
CREATE INDEX IF NOT EXISTS erp_tally_pairing_code ON erp_tally_pairing (code_hash);
CREATE TABLE IF NOT EXISTS erp_tally_agent (
  id              text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id text NOT NULL DEFAULT 'default-org',
  name            text NOT NULL,
  key_hash        text NOT NULL UNIQUE,
  created_at      timestamptz NOT NULL DEFAULT now(),
  last_seen_at    timestamptz,
  revoked_at      timestamptz,
  status          jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS erp_tally_agent_org ON erp_tally_agent (organization_id);
ALTER TABLE erp_tally_pairing ENABLE ROW LEVEL SECURITY;
ALTER TABLE erp_tally_agent ENABLE ROW LEVEL SECURITY;
