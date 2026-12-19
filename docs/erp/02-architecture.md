# ERP — Target architecture (end to end)

Provenance: first-principles + master plan §2 + existing product. Carbon docs informed *what layers exist*
(app server, database as source of truth, background jobs, optional heavy-compute service); every choice below
is ours and fits the stack already running ClusterHR.

## 1. Constraints we inherit (do not re-litigate; plan §2.1)

React + Vite + TypeScript frontend; Node/Express + Prisma backend; PostgreSQL with `organization_id` + RLS;
Postgres-native queue (pg-boss class) before Redis; Cloud Run + Supabase Postgres today; self-host Docker
as the alternate delivery; Action Registry as the single execution boundary (plan §2.2.1) so click, CLI and
voice are the same call.

## 2. Shape: a modular monolith with hard seams

One deployable backend, one database, **modules with typed interfaces** (plan §2.3c). Never table access across
modules; modules call each other's service interface or react to events.

```
                       ┌────────────── Web app (React) / Phone PWA / Shop-floor PWA (offline queue) ──────────────┐
                       └───────────────────────────────┬───────────────────────────────────────────────────────────┘
                                                       │ HTTPS (JWT)
                          ┌────────────────────────────▼─────────────────────────────┐
                          │ API edge: auth → tenant resolve → entitlement → RBAC →    │
                          │ rate limit → Action Registry (typed, versioned, idempotent)│
                          └───────┬───────────────┬───────────────┬──────────────────┘
                                  │               │               │
        ┌──────────── Domain modules (each: service interface + tables + events) ────────────┐
        │ platform │ master │ sales │ purchase │ inventory │ production │ quality │ finance │ ... │
        └───────┬───────────────────────────┬──────────────────────────┬───────────────────────┘
                │ in-transaction calls       │ outbox events            │ read models
        ┌───────▼────────┐          ┌────────▼────────┐         ┌───────▼────────┐
        │ Posting engine │          │ Event outbox +  │         │ Search / reports│
        │ (ledgers)      │          │ job queue (pgq) │         │ (SQL views +    │
        └───────┬────────┘          └────────┬────────┘         │  FTS + pgvector)│
                │                            │ workers          └────────────────┘
        ┌───────▼────────────────────────────▼──────────────────────────────────┐
        │ PostgreSQL: org_id + RLS on every table; append-only ledgers; audit    │
        └───────────────────────────────────────────────────────────────────────┘
   Side services (optional, isolated): file store (S3 API), PDF renderer, India tax gateway
   (e-invoice/e-way via GSP), Tally bridge agent (existing), CAD converter (P2), OCR/AI (plan §2.13).
```

## 3. The seven cross-cutting engines (build once, every feature uses them)

| Engine | Job | Why one engine |
|---|---|---|
| **Posting engine** | Turns a posted document into ledger entries (money and stock) in one transaction, idempotent on `(document_type, document_id, version)`. Account determination from configurable *posting profiles*. | Debits/credits decided in one place = auditable, testable, replayable |
| **Numbering** (F02) | Gap-free-capable, per-series, per-FY sequences with advisory locking | GST invoices must be sequential; one implementation |
| **Guard-rule engine** (F19) | Condition tree → block/warn on any document surface | Replaces separate sales/stock/purchase rule systems |
| **Approval engine** (F04) | Amount/role tiers → pending state → decision log | Same screen and audit for POs, quotes, quality docs, journals |
| **Event outbox + automations** (F05) | At-least-once events, versioned envelope, consumer idempotency | Peer-sync with HRMS/Tally, webhooks, notifications |
| **Document engine** (F06) | Templates → PDF, attachments, e-sign hook | One place for GST-compliant print formats |
| **Audit engine** (F07) | Row-change journal for all financial/stock/master tables, tamper-evident chain | Legal audit trail; cannot be switched off |

## 4. Request lifecycle (one write, all the way down)

1. **Edge:** verify JWT → derive `organization_id` from token only → set RLS session variable with `SET LOCAL`
   inside the request transaction (plan §2.3a contract).
2. **Entitlement + RBAC:** `requireModule(system)` then `requireArea(area, level)`; deny is 403 with distinct codes.
3. **Action:** typed input schema (zod); idempotency key required on anything that creates money/stock;
   `riskClass` decides confirm-step for voice/agent callers.
4. **Service:** business rules + guard rules; locks the rows it needs in a fixed order (see §6).
5. **Persist:** document rows. If the action is a *posting*, call the posting engine in the same transaction.
6. **Outbox:** write events in the same transaction (never publish before commit).
7. **Respond** with the resulting document and its derived status. Slow side effects (PDF, search index,
   notifications, webhooks, e-invoice call) run from the queue, never inside the request.
8. **UI refresh:** server returns changed entities; client revalidates affected lists. Optimistic UI only for
   non-financial edits.

## 5. Tenancy, access and entitlements

- Tenant = `organization`; plants/sites are `erp_site` rows inside it (a tenant can run several plants, and
  several legal entities — see F50). RLS tier 1 default; tier 2/3 per plan §2.3a, unchanged.
- Entitlement is by System key. Proposed sellable Systems for this ERP (open decision D-1): `erp` initially one
  System containing all modules; later split into `manufacturing`, `accounting`, `procurement`, `sales`
  (plan §1.1 lists Billing/Collections/CRM/Procurement as separate Systems).
- Access areas follow the existing model (`requireArea`, restricted modules): `erp_sales`, `erp_purchase`,
  `erp_inventory`, `erp_production`, `erp_quality`, `erp_maintenance`, `erp_finance`, `erp_settings`,
  `erp_master`. Existing `erp_modules` (Tally connection screens) stays as the **integrations** area.
- Four access levels per area: none / view / edit / full ("full" = delete, void, reopen, approve own limits).
  Personal overrides allowed, reviewed quarterly (F01).

## 6. Concurrency and correctness rules

- **Lock order** for any multi-row posting: document → stock balances (ordered by item_id, site_id, bin_id) →
  ledger sequences → journal numbering. Fixed order prevents deadlocks.
- **Stock balances** are a cache updated *by the posting engine in the same transaction* as the ledger insert;
  a nightly job recomputes from the ledger and raises a defect if they ever differ (self-checking).
- **Idempotency:** every posting carries a business key; replay returns the first result.
- **Optimistic concurrency** (`row_version`) on every editable document; stale save returns a merge screen,
  not a silent overwrite.
- **Backdating** allowed only inside open periods (F47); the period check runs in the posting engine *and* a
  database trigger on journal tables (belt and braces).
- **Money:** integer paise; quantities decimal(18,4) with unit; rounding rules in F45/F46 only.

## 7. Background work

pg-boss-class queue, one worker deployment, queues by class so a flood of one cannot starve another:
`posting-followups`, `documents`, `notifications`, `integrations` (e-invoice, Tally, webhooks), `planning`
(MRP recalcs, debounced per site), `reports`, `maintenance-schedules`, `nightly-checks`.
Every job: idempotent, retried with backoff, dead-lettered after N tries with an operator screen.

## 8. Files, search, reporting

- Files: S3-compatible API only (R2 or customer S3; packaged SeaweedFS for self-host), signed URLs, virus-scan
  hook, size/type allow-list, content-hash dedupe.
- Search: Postgres full-text + trigram on document numbers, parties, items, free text; pgvector for the assistant
  (F09). One `search_doc` table fed by events; no per-feature search code.
- Reports: SQL views over ledgers; heavy ones materialized by queue; export CSV/XLSX through one exporter.
  Every number is drillable to its source rows (principle 5).

## 9. Integrations

- **HRMS** (same DB, event peer-sync): `PayrollRunCompleted` → journal; employee identity shared; shop-floor
  attendance link optional.
- **Tally bridge** (F51): existing agent; ERP exports vouchers, imports masters, reconciles trial balance nightly.
- **India gateways:** e-invoice IRN and e-way bill via a GSP (swappable adapter); GSTN reconciliation file import.
- **Banks:** statement import (CSV/MT940-like), payment file export (NEFT/RTGS bulk) — adapter per bank.
- **Webhooks and API keys** (F05): scoped keys, HMAC-signed webhooks, replay endpoint.

## 10. Observability, resilience, operations

Trace id from UI → action → SQL → job → event; structured logs; per-tenant cost line; SLOs from plan §2.16
(provisional). Backups and restore drills per plan §2.21. Every posting job emits a metric
(`posting_ms`, `posting_failed`). **Self-check jobs** (nightly): stock balance vs ledger, trial balance zero,
subledger vs control account, orphaned reservations, sequence gaps. Failures open an operator issue; none
auto-fix money.

## 11. Security baseline (applies to every feature file)

RLS on all tables; no raw SQL concatenation; server-side validation; file scanning; signed tokens for any
external link (expiry default 30 days, revocable, rate-limited); secrets never in logs; PII classes and masking
per plan §2.18; voice/agent callers use the same checks and write intent-level audit entries.

## 12. Delivery modes

Hosted SaaS (default) and self-hosted Docker. Licence hygiene per plan §2.10: no red components; a third-party
register and SBOM scan in CI. Feature flags `ff.erp.<feature>` for rollout (never for licensing).

## 13. Decisions recorded here (and the alternative rejected)

| # | Decision | Rejected alternative | Why |
|---|---|---|---|
| A1 | Express + Prisma + raw-SQL migrations, outbox + queue | Database-as-API (auto REST over tables) | We need typed Actions, idempotency and entitlement checks at one boundary |
| A2 | One posting engine, data-driven account determination | Per-document posting code | Auditability and replay |
| A3 | Integer paise | Decimal/float | Rounding disputes in GST invoices |
| A4 | Append-only ledgers; corrections are reversing entries | Editable balances | Audit, Tally reconciliation, period close |
| A5 | Derived statuses | Hand-set statuses | Documents cannot lie |
| A6 | Offline-tolerant floor client with idempotent replay | Always-online floor app | Plant networks are unreliable |
| A7 | Guard-rule engine shared across modules | Per-module rule systems | One UI, one evaluator, one audit |
| A8 | Remove LIFO costing | Support LIFO | Not permitted by Ind AS 2 |
