-- ERP wave 0 foundation (docs/erp F01 sites, F02 numbering, F05 outbox, F07 audit, F10 items, F11 parties). Safe to run twice.
-- organization_id has no default here on purpose: code passes it from the signed-in user, never from the client.

CREATE TABLE IF NOT EXISTS erp_site (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id text NOT NULL,
  code text NOT NULL, name text NOT NULL,
  state_code text CHECK (state_code ~ '^[0-9]{2}$'),
  gstin text, address text, active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);

-- F02: one row per series. Gapless series are allocated inside the posting transaction (row lock), others at creation.
CREATE TABLE IF NOT EXISTS erp_numbering_series (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id text NOT NULL,
  document_type text NOT NULL,
  site_id text, fy_label text NOT NULL,           -- e.g. 2627
  pattern text NOT NULL,                          -- e.g. INV/{SITE}/{FY}/{N:5}
  step integer NOT NULL DEFAULT 1 CHECK (step > 0),
  next_value bigint NOT NULL DEFAULT 1,
  gapless boolean NOT NULL DEFAULT false,
  max_length integer NOT NULL DEFAULT 16,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS erp_numbering_series_one_active
  ON erp_numbering_series (organization_id, document_type, coalesce(site_id, ''), fy_label) WHERE active;
CREATE TABLE IF NOT EXISTS erp_numbering_issued (
  series_id text NOT NULL REFERENCES erp_numbering_series(id),
  value bigint NOT NULL, rendered text NOT NULL,
  document_id text, issued_at timestamptz NOT NULL DEFAULT now(),
  voided boolean NOT NULL DEFAULT false, void_reason text,
  PRIMARY KEY (series_id, value)
);

-- F05: events are written in the same transaction as the change; a worker publishes them later.
CREATE TABLE IF NOT EXISTS erp_event_outbox (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id text NOT NULL,
  name text NOT NULL, schema_version integer NOT NULL DEFAULT 1,
  producer text NOT NULL, entity text, entity_id text,
  payload jsonb NOT NULL DEFAULT '{}',
  idempotency_key text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz, attempts integer NOT NULL DEFAULT 0, next_try_at timestamptz NOT NULL DEFAULT now(), error text,
  UNIQUE (organization_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS erp_event_outbox_pending ON erp_event_outbox (next_try_at) WHERE published_at IS NULL;

-- F07: append-only, hash-chained per organization. The trigger (not app code) fills seq, prev_hash and hash.
CREATE TABLE IF NOT EXISTS erp_audit_entry (
  id bigserial PRIMARY KEY,
  organization_id text NOT NULL,
  seq bigint NOT NULL, at timestamptz NOT NULL DEFAULT now(),
  actor text, actor_kind text NOT NULL DEFAULT 'user',
  entity text NOT NULL, entity_id text, action text NOT NULL,
  changes jsonb, reason text,
  prev_hash text NOT NULL DEFAULT '', hash text NOT NULL DEFAULT '',
  UNIQUE (organization_id, seq)
);
CREATE OR REPLACE FUNCTION erp_audit_chain() RETURNS trigger AS $$
DECLARE last_seq bigint; last_hash text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('erp_audit:' || NEW.organization_id));
  SELECT seq, hash INTO last_seq, last_hash FROM erp_audit_entry WHERE organization_id = NEW.organization_id ORDER BY seq DESC LIMIT 1;
  NEW.seq := coalesce(last_seq, 0) + 1;
  NEW.prev_hash := coalesce(last_hash, '');
  NEW.at := coalesce(NEW.at, now());
  NEW.hash := encode(sha256(convert_to(
    NEW.prev_hash || '|' || NEW.organization_id || '|' || NEW.seq || '|' || coalesce(NEW.actor,'') || '|' || NEW.entity || '|' ||
    coalesce(NEW.entity_id,'') || '|' || NEW.action || '|' || coalesce(NEW.changes::text,'') || '|' || coalesce(NEW.reason,''), 'UTF8')), 'hex');
  RETURN NEW;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS erp_audit_chain_t ON erp_audit_entry;
CREATE TRIGGER erp_audit_chain_t BEFORE INSERT ON erp_audit_entry FOR EACH ROW EXECUTE FUNCTION erp_audit_chain();
CREATE OR REPLACE FUNCTION erp_append_only() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION '% is append-only (% blocked)', TG_TABLE_NAME, TG_OP; END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS erp_audit_no_edit ON erp_audit_entry;
CREATE TRIGGER erp_audit_no_edit BEFORE UPDATE OR DELETE ON erp_audit_entry FOR EACH ROW EXECUTE FUNCTION erp_append_only();

-- Attach to any covered table: captures inserts, updates and deletes even from a console. Actor comes from the request claims.
CREATE OR REPLACE FUNCTION erp_audit_row() RETURNS trigger AS $$
DECLARE who text; rec jsonb; oldrec jsonb; diff jsonb; id_text text; org text;
BEGIN
  BEGIN who := coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'empno', current_setting('request.jwt.claims', true)::jsonb ->> 'email'); EXCEPTION WHEN others THEN who := NULL; END;
  IF TG_OP = 'DELETE' THEN rec := to_jsonb(OLD); ELSE rec := to_jsonb(NEW); END IF;
  id_text := rec ->> 'id'; org := rec ->> 'organization_id';
  IF TG_OP = 'UPDATE' THEN
    oldrec := to_jsonb(OLD);
    SELECT jsonb_agg(jsonb_build_object('field', k, 'old', oldrec -> k, 'new', rec -> k)) INTO diff FROM jsonb_object_keys(rec) k
      WHERE k NOT IN ('updated_at') AND (oldrec -> k) IS DISTINCT FROM (rec -> k);
    IF diff IS NULL THEN RETURN NEW; END IF;
  ELSIF TG_OP = 'INSERT' THEN diff := jsonb_build_array(jsonb_build_object('new', rec));
  ELSE diff := jsonb_build_array(jsonb_build_object('old', rec)); END IF;
  INSERT INTO erp_audit_entry (organization_id, actor, entity, entity_id, action, changes)
    VALUES (org, who, TG_TABLE_NAME, id_text, lower(TG_OP), diff);
  RETURN coalesce(NEW, OLD);
END $$ LANGUAGE plpgsql;

-- F10: units and items
CREATE TABLE IF NOT EXISTS erp_unit (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id text NOT NULL,
  code text NOT NULL, name text NOT NULL,
  dimension text NOT NULL,                        -- mass, length, volume, count, time, area ...
  to_base numeric(24,10) NOT NULL CHECK (to_base > 0), -- how many dimension-base units one of these is
  decimals integer NOT NULL DEFAULT 3,
  UNIQUE (organization_id, code)
);
CREATE TABLE IF NOT EXISTS erp_item (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id text NOT NULL,
  code text NOT NULL, name text NOT NULL, description text,
  kind text NOT NULL CHECK (kind IN ('part','material','tool','consumable','service','fixture')),
  base_unit_id text NOT NULL REFERENCES erp_unit(id),
  replenishment text NOT NULL DEFAULT 'buy' CHECK (replenishment IN ('buy','make','both')),
  tracking text NOT NULL DEFAULT 'none' CHECK (tracking IN ('none','lot','serial')),
  costing_method text NOT NULL DEFAULT 'weighted_avg' CHECK (costing_method IN ('standard','weighted_avg','fifo')),
  standard_cost_paise bigint NOT NULL DEFAULT 0 CHECK (standard_cost_paise >= 0),
  hsn_sac text, gst_rate_bp integer CHECK (gst_rate_bp BETWEEN 0 AND 10000),
  scrap_bp integer NOT NULL DEFAULT 0 CHECK (scrap_bp BETWEEN 0 AND 10000),
  lead_time_days integer NOT NULL DEFAULT 0 CHECK (lead_time_days >= 0),
  revision text NOT NULL DEFAULT 'A', revision_of_id text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','obsolete')),
  attributes jsonb NOT NULL DEFAULT '{}', custom jsonb NOT NULL DEFAULT '{}',
  row_version integer NOT NULL DEFAULT 1,
  created_by integer, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);
CREATE INDEX IF NOT EXISTS erp_item_name_trgm ON erp_item (organization_id, lower(name));

-- F11: parties
CREATE TABLE IF NOT EXISTS erp_party (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id text NOT NULL,
  code text NOT NULL, legal_name text NOT NULL, trade_name text,
  is_customer boolean NOT NULL DEFAULT false, is_supplier boolean NOT NULL DEFAULT false,
  pan text CHECK (pan IS NULL OR pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),
  gstin text CHECK (gstin IS NULL OR gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  tax_regime text NOT NULL DEFAULT 'registered' CHECK (tax_regime IN ('registered','composition','unregistered','sez','overseas')),
  msme_class text CHECK (msme_class IS NULL OR msme_class IN ('micro','small','medium')),
  currency text NOT NULL DEFAULT 'INR',
  credit_limit_paise bigint NOT NULL DEFAULT 0 CHECK (credit_limit_paise >= 0),
  credit_days integer NOT NULL DEFAULT 0 CHECK (credit_days >= 0),
  supplier_status text NOT NULL DEFAULT 'pending' CHECK (supplier_status IN ('pending','active','inactive','rejected')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  custom jsonb NOT NULL DEFAULT '{}', row_version integer NOT NULL DEFAULT 1,
  created_by integer, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code),
  CHECK (is_customer OR is_supplier)
);
CREATE UNIQUE INDEX IF NOT EXISTS erp_party_gstin_unique ON erp_party (organization_id, gstin) WHERE gstin IS NOT NULL AND status = 'active';
CREATE TABLE IF NOT EXISTS erp_party_address (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id text NOT NULL,
  party_id text NOT NULL REFERENCES erp_party(id),
  kind text NOT NULL DEFAULT 'bill' CHECK (kind IN ('bill','ship','registered','work')),
  line1 text NOT NULL, line2 text, city text, state_code text CHECK (state_code ~ '^[0-9]{2}$'), pin text, country text NOT NULL DEFAULT 'IN',
  is_default boolean NOT NULL DEFAULT false
);

-- Covered tables get the audit trigger; every table is locked by row-level security like the other erp_ tables.
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['erp_site','erp_numbering_series','erp_unit','erp_item','erp_party','erp_party_address'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_audit', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION erp_audit_row()', t || '_audit', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['erp_site','erp_numbering_series','erp_numbering_issued','erp_event_outbox','erp_audit_entry','erp_unit','erp_item','erp_party','erp_party_address'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;
