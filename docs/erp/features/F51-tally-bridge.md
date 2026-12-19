# F51 — Tally bridge (parallel run, import, export, reconciliation)

Key: `erp.integrations.tally` · P1 (exists for HRMS payroll) · P2 for ERP books · Depends on: F42, F43, F44, existing `tally-connector`
Provenance: our own built connector (deployed; see docs/tally-connection-design.md). TallyPrime's XML/HTTP interface is documented by its vendor; no third-party source used.

## 1. Purpose and 5 whys
Let customers adopt this ERP without abandoning Tally on day one. Why? Auditors, CAs and habits live in Tally. Why two-way? Masters come in, vouchers go out (or vice-versa) per phase. Why reconcile nightly? Two books drift; the only safe state is proven agreement.

## 2. Modes (per legal entity, per module)
1. **Mirror-in** (today): Tally is the book; ERP reads and shows (existing).
2. **Operational ERP, Tally book**: ERP posts sales/purchase/receipt/payment/journal vouchers **to Tally** through the maker/checker outbox (existing for salary vouchers) — ledger masters pulled in from Tally first so names map 1:1.
3. **ERP is the book, Tally shadow**: ERP exports full voucher stream to Tally for CA convenience; Tally edits are blocked by reconciliation alerts.
4. **Cut-over**: freeze Tally at date, load closing balances as ERP opening journal (F42 cutover), run last reconciliation, retire the bridge.

## 3. Data flow
- Masters: Tally ledger/group/stock item/unit/godown/cost centre → ERP accounts, items, locations, dimensions via mapping table `erp_tally_map` (entity, tally_type, tally_name, tally_guid, erp_entity, erp_id, direction, confirmed_by).
- Vouchers out: F43/F44/F42 posted documents → voucher XML (sales, purchase, receipt, payment, journal, credit/debit note, stock journal) with GUID = deterministic idempotency key; one outbox row per doc; retries; error mapping to human text.
- Vouchers in (mode 3/migration): Tally day-book pulled by date window → staged → mapped → optionally created as historical posted documents (source=`tally`).
- **Reconciliation** (nightly): compare per ledger closing balance, per stock item quantity/value, per party outstanding bill list between ERP and Tally (company-scoped) → differences become `erp_tally_diff` rows with probable cause (missing voucher, rate, date, deleted in Tally, cancelled) and a "fix" suggestion; zero diff required for F47 close blocker when bridge on.
- Deleted/altered in Tally detection through AlterID watermark.

## 4. Rules
- V1 only the **test company** is writable in non-production; production writes need explicit entity enablement and approver.
- V2 amount above limit needs second approver (existing ₹1,00,000 rule, configurable).
- V3 GUID-based idempotency: re-send never duplicates; found-existing returns its id.
- V4 voucher number mapping: ERP number is Tally reference; Tally's own auto numbering can be used per voucher type setting.
- V5 per-document status chip: not sent / queued / sent / failed / diverged.
- V6 secret handling: agent pairing code, device key hashed, outbound HTTPS only; Tally port bound to localhost.
- V7 GST fields (HSN, tax ledgers, party GSTIN, place of supply) map to Tally's GST voucher structure; unsupported cases sent as journal with narration and flagged.
- V8 bridge never auto-creates Tally masters in production without approval (mapping wizard).

## 5. UI
Integrations → Tally: connection health, mapping wizard (auto-match by name with confidence), outbox with filters, reconciliation dashboard (green = zero diff), "explain this difference".

## 6. Tests
Idempotent resend; AlterID delete detection; mapping auto-match accuracy on the generated datasets (tally-connector/datasets); reconciliation on seeded diffs; limit gate.
