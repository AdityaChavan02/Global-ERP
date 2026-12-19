# Tally connection: how the live product reaches TallyPrime

Status: design, 12 Dec 2026. Working prototype of the pull, change detection, reconcile and write-back exists in `tally-connector/` (local test database, test company only). Nothing here is wired into the live product yet.

## Fit with the master plan (read first)
- The master plan's current focus is **HRMS only** (Start here, §0.4). Tally is named there only as an import source (§4.1b, company setup). This connector is the owner's explicit request and is the base for the later Accounting/ERP/CRM Systems, so it is **ahead of the plan, not in it**. Per the plan's standing rule: decision for the owner, nothing is blocked; build it as an add-on that cannot affect HRMS.
- Rules we follow from the plan: every table carries `organizationId` + RLS (§2.3); background work on the Postgres-native queue, no Redis (§2.1); writes go through the Action boundary with `requireModule`/role checks once (§2.2); licences per §2.10 (we read MIT/Apache/ISC repos for ideas only and wrote our own code; the unlicensed TallyConnector was not copied); personal data stays out of the mirror unless a module needs it (§2.18, compliance register).

## The problem
Tally runs on the customer's PC or office server and answers on `localhost:9000` with **no password**. Our cloud cannot reach it, and it must never be put on the internet. A browser page cannot call it either (mixed content, CORS).

## Options considered
| Option | Verdict |
|---|---|
| **A. Small local agent that dials out** (Windows service next to Tally; outbound HTTPS only) | **Chosen.** No open ports, no VPN, works behind any router, one install per site. |
| B. Expose Tally via tunnel / port-forward | Rejected: unauthenticated API on the internet. |
| C. Tally's own cloud / remote access products | Paid, not an API we can drive, ties us to Tally's roadmap. Keep as a customer option only. |
| D. Browser calls localhost:9000 | Blocked by browsers; also needs the user's PC online. |
| E. Manual XML/Excel file exchange | Keep as the fallback screen ("import a Tally export"). |

## Shape
```
 TallyPrime (127.0.0.1:9000)  <--XML-->  Agent (Windows service)  --HTTPS, outbound only-->  Cloud API
                                           pulls, writes, validates                          queue + staging (Postgres)
                                                                                              Access & Roles, audit
```
- **Agent** = our `tally-connector` code in a service: reads a company month by month, writes vouchers, never listens on a port. Stores its credential in Windows Credential Manager (DPAPI).
- **Pairing:** an admin with the `tally_connector` grant opens "Tally connection", gets a one-time code (10 min), types it into the agent; the agent receives a per-device key bound to one organization and can be revoked from the same screen.
- **Transport:** the agent polls every 30 s (backs off to 5 min when idle) and posts results. No long-lived connections, so no extra cloud cost; do not raise Cloud Run min instances.
- **Heartbeat:** every poll reports Tally reachable yes/no, company open, last AlterID, agent version. The screen shows "last synced", "last error", and a plain red/green status.

## Cloud side
Tables (all with `organization_id`, RLS, composite indexes led by it):
- `tally_connection` (org, device, status, last_seen, tally company names, which Tally companies are linked).
- `tally_record` = the staging mirror already prototyped (company, kind, GUID, AlterID, hash, JSONB payload, deleted_at). Re-pull only changes what changed.
- `tally_outbox` = the write-back queue already prototyped (unique key, status preview/pending/approved/sent/failed, Tally GUID, error). Adds `requested_by`, `approved_by`.
- `tally_mapping` (per org + Tally company): which Tally ledger plays which role (salary expense, PF payable, ESI payable, salary payable, bank, GST...). Roles are ours; ledger names are the customer's, so every company can use Tally its own way.

Jobs on pg-boss: scheduled incremental pull (every 15 min on request, nightly full month check), nightly reconcile (trial balance and party balances against Tally's own totals), deletion sweep (what is absent in a scanned window is soft-deleted).

## Writes (product -> Tally)
1. A module (first: Payroll) asks for a voucher through an Action, with an idempotency key (e.g. `salary:2026-12`).
2. **Preview:** validates balance, ledgers exist via the mapping, period not locked; shows the voucher in plain words.
3. **Approve:** a second person (maker-checker) for anything above a threshold; both names are audited.
4. **Send:** the agent looks in Tally for the key first, posts once, reads the voucher back, returns its GUID. A retry, double click or crash cannot create a duplicate (proved in the prototype).
5. The next pull confirms it; any difference raises an alert, not a silent fix.

First write path: monthly salary journal (department totals, PF/ESI/PT payables, net salary payable). Then payment and receipt vouchers (bank-side), then masters (new party ledger from CRM).

## Access and privacy
- New restricted module `tally_connector` (like `work_modules`): only people granted it in Access & Roles see "Tally connection", the mirror, or can approve sends.
- Mirror stores what each module needs: Tally parties and ledgers carry business contacts and GSTINs; personal data is excluded or masked until a module needs it. Employee-level payroll is never pushed, only department totals.
- Disconnect = access mode `export_only`: the customer can export what we hold, then we delete it on request.
- Threat points: agent key theft (per-device, revocable, DPAPI), Tally port open on all interfaces (the agent warns and links the fix: bind to localhost or firewall it), malicious job (agent only runs our fixed job types, never arbitrary XML from the cloud).

## What Tally refuses over XML (found in testing)
Works: masters (ledgers, groups, stock, godowns, units, cost centres, currencies, categories, voucher types, budget, pay heads as payroll ledgers), 14 voucher types, company feature switches (F11) and books-beginning date through a company "Alter".
Refused: sales/purchase orders ("Bad Order Number"), foreign-currency sales, TDS entries (once TDS is on), attendance types, creating a *company* from scratch. None of the six public connectors we read does these either. Plan: try (1) a small TDL add-on loaded in Tally, (2) cloning a template company folder. Until then the product does not offer these writes.

## Phases
| Phase | What | Needs |
|---|---|---|
| 0 (done) | Prototype: pull, change/delete detection, reconcile (173 of 174 ledgers match; the last is Tally's own computed P&L), write-back with idempotency | local test DB |
| 1 | Agent skeleton, pairing, heartbeat, "Tally connection" status screen (read-only) | new module grant, cloud tables, RLS tests |
| 2 | Ingest into org-scoped staging, nightly reconcile and alerts | pg-boss jobs |
| 3 | Write-back with approval: salary journal, then payments/receipts | mapping screen, Payroll hook (approved data only) |
| 4 | Customer-specific mapping wizard, multi-company, installers, auto-update | signed installer |
| 5 | Company creation (TDL or template), orders/forex/TDS if solved | Tally research |

## Costs
Mostly build time. Cloud: no new service; polling every 30 s is a few thousand tiny requests a day. Installer code-signing certificate (about one yearly fee) so Windows does not warn. Customers need a licensed Tally for dates outside the 1st, 2nd and last day of a month; the agent needs no licence of its own.

## Open questions for the owner
1. Ahead-of-plan: build now, or park until HRMS proof of concept is done?
2. Is the first real customer on Tally Silver (one PC) or Gold (server)? This decides where the agent runs.
3. Which companies' Tally data may we test with, and under what consent?
4. Who approves a send (the payroll approver, or an accounts role)?
