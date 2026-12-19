-- ERP wave 1 ledgers (docs/erp F42 accounts/journals, F26 stock ledger, F45 GST core, F46 costing, F47 periods). Safe to run twice.
-- Money is integer paise. Posted rows are never edited: mistakes are fixed by a reversing row.

ALTER TABLE erp_site ADD COLUMN IF NOT EXISTS allow_negative text NOT NULL DEFAULT 'never' CHECK (allow_negative IN ('never','review','always'));

CREATE TABLE IF NOT EXISTS erp_account (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id text NOT NULL,
  code text NOT NULL, name text NOT NULL,
  class text NOT NULL CHECK (class IN ('asset','liability','equity','income','expense')),
  parent_id text REFERENCES erp_account(id), is_group boolean NOT NULL DEFAULT false,
  control_for text CHECK (control_for IN ('ar','ap','stock')),   -- only sub-ledger documents may post here (F42 V3)
  system_account boolean NOT NULL DEFAULT false,
  allow_manual_posting boolean NOT NULL DEFAULT true,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);
-- role -> account, so posting code never names an account (F42 §2)
CREATE TABLE IF NOT EXISTS erp_default_account (
  organization_id text NOT NULL, role text NOT NULL, account_id text NOT NULL REFERENCES erp_account(id),
  PRIMARY KEY (organization_id, role)
);

CREATE TABLE IF NOT EXISTS erp_period (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id text NOT NULL,
  fy_label text NOT NULL, month_no integer NOT NULL CHECK (month_no BETWEEN 1 AND 12),
  start_date date NOT NULL, end_date date NOT NULL CHECK (end_date >= start_date),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','locked','closed')),
  changed_by text, changed_at timestamptz,
  UNIQUE (organization_id, start_date)
);

CREATE TABLE IF NOT EXISTS erp_journal (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id text NOT NULL,
  number text NOT NULL,
  posting_date date NOT NULL,
  status text NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','reversed')),
  source_type text NOT NULL, source_id text NOT NULL, source_version integer NOT NULL DEFAULT 1,
  reverses_id text REFERENCES erp_journal(id), reversed_by_id text,
  adjustment boolean NOT NULL DEFAULT false,         -- allowed in a locked period (F47 V2)
  narrative text, total_paise bigint NOT NULL CHECK (total_paise > 0),
  posted_by text, posted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, source_type, source_id, source_version),   -- posting twice returns the first journal
  UNIQUE (organization_id, number)
);
CREATE TABLE IF NOT EXISTS erp_journal_line (
  journal_id text NOT NULL REFERENCES erp_journal(id),
  line_no integer NOT NULL,
  organization_id text NOT NULL,
  account_id text NOT NULL REFERENCES erp_account(id),
  dr_paise bigint NOT NULL DEFAULT 0 CHECK (dr_paise >= 0),
  cr_paise bigint NOT NULL DEFAULT 0 CHECK (cr_paise >= 0),
  party_id text, narrative text, dims jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (journal_id, line_no),
  CHECK ((dr_paise = 0) <> (cr_paise = 0))            -- a line is a debit or a credit, never both or neither
);
CREATE INDEX IF NOT EXISTS erp_journal_line_account ON erp_journal_line (organization_id, account_id);

CREATE TABLE IF NOT EXISTS erp_stock_ledger (
  id bigserial PRIMARY KEY,
  organization_id text NOT NULL,
  site_id text NOT NULL REFERENCES erp_site(id),
  item_id text NOT NULL REFERENCES erp_item(id),
  doc_date date NOT NULL, posted_at timestamptz NOT NULL DEFAULT now(),
  entry_type text NOT NULL CHECK (entry_type IN ('opening','receipt','issue','sale','return_in','return_out','adjust_plus','adjust_minus','scrap','production_in','consumption')),
  qty numeric(18,4) NOT NULL CHECK (qty <> 0),                 -- signed: + in, - out
  value_paise bigint NOT NULL,                                  -- signed, same sign as qty
  source_type text NOT NULL, source_id text NOT NULL, source_version integer NOT NULL DEFAULT 1,
  reverses_id bigint REFERENCES erp_stock_ledger(id),
  journal_id text REFERENCES erp_journal(id),
  review boolean NOT NULL DEFAULT false,                        -- went negative under policy 'review' (F47 blocker)
  posted_by text,
  CHECK ((qty > 0) = (value_paise >= 0) OR value_paise = 0),
  CHECK ((entry_type IN ('opening','receipt','return_in','adjust_plus','production_in') AND qty > 0) OR (entry_type IN ('issue','sale','return_out','adjust_minus','scrap','consumption') AND qty < 0)),
  UNIQUE (organization_id, source_type, source_id, source_version, item_id, site_id)
);
CREATE INDEX IF NOT EXISTS erp_stock_ledger_item ON erp_stock_ledger (organization_id, item_id, site_id);
-- cache, updated in the same transaction as the ledger row; the nightly check recomputes it from the ledger (F26 V7)
CREATE TABLE IF NOT EXISTS erp_stock_balance (
  organization_id text NOT NULL, item_id text NOT NULL, site_id text NOT NULL,
  qty numeric(18,4) NOT NULL DEFAULT 0, value_paise bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (organization_id, item_id, site_id)
);

-- GST rates are data, effective-dated, matched by longest HSN prefix (F45)
CREATE TABLE IF NOT EXISTS erp_tax_rate (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  organization_id text NOT NULL,
  hsn_prefix text NOT NULL, gst_rate_bp integer NOT NULL CHECK (gst_rate_bp BETWEEN 0 AND 10000),
  cess_bp integer NOT NULL DEFAULT 0,
  effective_from date NOT NULL, effective_to date, notification_ref text,
  CHECK (effective_to IS NULL OR effective_to >= effective_from)
);
CREATE TABLE IF NOT EXISTS erp_tax_ledger (
  id bigserial PRIMARY KEY,
  organization_id text NOT NULL,
  journal_id text REFERENCES erp_journal(id),
  doc_type text NOT NULL, doc_id text NOT NULL, line_no integer NOT NULL,
  direction text NOT NULL CHECK (direction IN ('output','input')),
  head text NOT NULL CHECK (head IN ('cgst','sgst','igst','cess')),
  supply text NOT NULL CHECK (supply IN ('intra','inter','export','sez')),
  rate_bp integer NOT NULL, taxable_paise bigint NOT NULL, tax_paise bigint NOT NULL,
  party_gstin text, doc_date date NOT NULL, rate_row_id text
);

-- ---- guards ----
-- every journal balances to the paisa, checked when the transaction commits
CREATE OR REPLACE FUNCTION erp_journal_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE d bigint; c bigint; t bigint;
BEGIN
  SELECT coalesce(sum(dr_paise),0), coalesce(sum(cr_paise),0) INTO d, c FROM erp_journal_line WHERE journal_id = NEW.journal_id;
  SELECT total_paise INTO t FROM erp_journal WHERE id = NEW.journal_id;
  IF d <> c OR d <> t THEN RAISE EXCEPTION 'journal % is not balanced (dr %, cr %, total %)', NEW.journal_id, d, c, t USING ERRCODE = '23514'; END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS erp_journal_line_balanced ON erp_journal_line;
CREATE CONSTRAINT TRIGGER erp_journal_line_balanced AFTER INSERT ON erp_journal_line DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION erp_journal_balanced();

-- nothing posts into a closed period, and a locked one takes adjustment journals only (F47 V2). No period row = open.
CREATE OR REPLACE FUNCTION erp_period_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s text;
BEGIN
  SELECT status INTO s FROM erp_period WHERE organization_id = NEW.organization_id AND NEW.posting_date BETWEEN start_date AND end_date;
  IF s = 'closed' OR (s = 'locked' AND NOT NEW.adjustment) THEN RAISE EXCEPTION 'the period containing % is %', NEW.posting_date, s USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS erp_journal_period ON erp_journal;
CREATE TRIGGER erp_journal_period BEFORE INSERT ON erp_journal FOR EACH ROW EXECUTE FUNCTION erp_period_guard();

-- ledgers are append-only; the one allowed change to a journal header is posted -> reversed
CREATE OR REPLACE FUNCTION erp_journal_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'posted journals cannot be deleted; reverse them' USING ERRCODE = '23514'; END IF;
  IF OLD.status = 'posted' AND NEW.status = 'reversed' AND (to_jsonb(NEW) - 'status' - 'reversed_by_id') = (to_jsonb(OLD) - 'status' - 'reversed_by_id') THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'posted journals cannot be edited; reverse them' USING ERRCODE = '23514';
END $$;
DROP TRIGGER IF EXISTS erp_journal_immutable ON erp_journal;
CREATE TRIGGER erp_journal_immutable BEFORE UPDATE OR DELETE ON erp_journal FOR EACH ROW EXECUTE FUNCTION erp_journal_guard();
DROP TRIGGER IF EXISTS erp_journal_line_immutable ON erp_journal_line;
CREATE TRIGGER erp_journal_line_immutable BEFORE UPDATE OR DELETE ON erp_journal_line FOR EACH ROW EXECUTE FUNCTION erp_append_only();
DROP TRIGGER IF EXISTS erp_stock_ledger_immutable ON erp_stock_ledger;
CREATE TRIGGER erp_stock_ledger_immutable BEFORE UPDATE OR DELETE ON erp_stock_ledger FOR EACH ROW EXECUTE FUNCTION erp_append_only();
DROP TRIGGER IF EXISTS erp_tax_ledger_immutable ON erp_tax_ledger;
CREATE TRIGGER erp_tax_ledger_immutable BEFORE UPDATE OR DELETE ON erp_tax_ledger FOR EACH ROW EXECUTE FUNCTION erp_append_only();

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['erp_account','erp_default_account','erp_period','erp_journal','erp_journal_line','erp_stock_ledger','erp_stock_balance','erp_tax_rate','erp_tax_ledger'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['erp_account','erp_period','erp_tax_rate'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_audit', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION erp_audit_row()', t || '_audit', t);
  END LOOP;
END $$;
