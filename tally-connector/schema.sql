-- Staging mirror of TallyPrime. One row per Tally object, keyed on Tally's GUID. The payload keeps the whole object so
-- every company's own usage is captured; the typed columns are only for lookup. Deleted rows are soft-deleted.
create schema if not exists tally;
create table if not exists tally.record (
  company text not null, kind text not null, guid text not null,
  alter_id bigint, master_id bigint, name text, voucher_date date,
  hash text not null, payload jsonb not null,
  first_seen timestamptz not null default now(), last_seen timestamptz not null default now(),
  changed_at timestamptz not null default now(), deleted_at timestamptz,
  primary key (company, kind, guid));
create index if not exists record_kind_date on tally.record (company, kind, voucher_date);
create index if not exists record_name on tally.record (company, kind, name);
create table if not exists tally.sync_run (
  id bigserial primary key, company text not null, kind text not null, window_from date, window_to date,
  started_at timestamptz not null default now(), finished_at timestamptz,
  fetched int, new int, changed int, deleted int, error text);

-- Write-back queue. One row per intended change to Tally; the key makes a retry or double click harmless.
create table if not exists tally.outbox (
  key text primary key, company text not null, kind text not null, payload jsonb not null,
  status text not null default 'preview' check (status in ('preview','pending','sent','failed')),
  tally_guid text, error text, created_at timestamptz not null default now(), sent_at timestamptz);
-- Which of the company's own Tally ledgers plays which role (salary expense, PF payable...). Roles are ours, names are theirs.
create table if not exists tally.mapping (
  company text not null, role text not null, ledger text not null, primary key (company, role));
