# F07 — Audit trail

Key: `erp.platform.audit` · P1 · Depends on: F01
Provenance: statute (Companies (Accounts) Rules 2014 Rule 3(1) as amended: accounting software must keep an audit trail of every edit, not disableable, from 1 April 2023); Carbon docs (behaviour: opt-in per-entity change log with actor and changed fields — we make it mandatory).

## 1. Purpose and 5 whys
Prove who changed what, when, from what. Why mandatory? Indian law requires it for books. Why tamper-evident? A log the DBA can edit proves nothing.
Why entity-level not table-level? Auditors read "Item X cost changed", not rows of five tables.

## 2. Model
`erp_audit_entry` (append-only; partitioned monthly)
`id, org, seq (per-org monotonic), at, actor_user_id, actor_kind user|api|system|agent, session/trace id, entity, entity_id, action create|update|delete|post|void|approve|login|export|permission_change, changes jsonb [{field, old, new}], reason, ip, prev_hash, hash`
- hash = SHA-256(prev_hash ‖ canonical JSON of the entry): a chain per org; a nightly job re-verifies the chain and the latest hash is also written to external storage weekly (V1).
- `erp_audit_scope` (entity → covered tables map) is code-owned: **financial, stock, master, access and settings entities are always covered**; other entities (e.g. notes) configurable.

## 3. Rules
- V1 written in the same transaction as the change by a database trigger (not app code) for covered tables, so scripts and consoles are captured too.
- V2 no UPDATE/DELETE grants on the table; retention ≥8 years (books), partitions archived to cold storage, never dropped inside retention.
- V3 sensitive fields masked in `changes` (bank numbers, tokens) with a "changed" marker only.
- V4 reason required for posting-date changes, voids, reopen of periods, permission changes (UI prompts).
- V5 reading the log needs `settings` area `view`; exporting it is itself audited.
- V6 system/agent actions record the initiating user and the instruction text (for voice/AI) in `reason`.

## 4. UI
On every record: History tab (field diff timeline). Global Audit page: filter by user, entity, date, action; "Compare version"; export. Integrity badge ("chain verified 02:00 today").

## 5. Tests
Console UPDATE is captured; chain verify detects a tampered row; masking; partition rollover; trigger overhead < 3 ms per row (budget).
