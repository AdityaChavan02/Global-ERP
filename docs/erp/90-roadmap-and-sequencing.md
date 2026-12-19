# ERP — Roadmap and build sequencing

Status: proposal. **Needs the owner's go to lift master-plan §0.4 (HRMS-first)** before any code is written. Until then this folder is design only.

## Principle: smallest end-to-end loop first, money correctness before breadth
The riskiest parts are the posting engine, tax, costing and stock ledger. Build them first with golden tests; everything else sits on them.

## Waves
| Wave | Scope | Exit criteria |
|---|---|---|
| **W0 Foundations** (3–4 wks) | F01 access, F02 numbering, F07 audit, F05 outbox/queue, F06 files/templates/import, F03 fields/dimensions, F10 items, F11 parties, tenancy/RLS tests | RLS cross-tenant negative tests; audit chain verified; import of items/parties from sample Tally export |
| **W1 Ledgers** (5–6 wks) | F42 chart/journal/posting engine, F26 stock ledger, F45 GST core (rates, POS, tax ledger), F46 costing core (weighted avg + standard), F47 periods (lock/close minimal) | Fuzz: journals always balance; stock = ledger; golden GST/costing scenarios pass |
| **W2 Trade loop** (6–8 wks) | F16–F18 quote/order/pricing, F20 dispatch+e-way, F43 invoices/bills with e-invoice, F44 payments/bank rec, F22–F25 purchase | Scenario 2 (procure-to-pay) + sales invoice with IRN in sandbox |
| **W3 Make loop** (6–8 wks) | F12 recipe, F13 work centres, F31 WO, F33 floor app (offline), F34 production record, F30 MRP (simple net), F28 traceability, F36/F37 inspection+NCR | Scenario 1 (make-to-order) end to end; offline replay chaos test |
| **W4 Control & integrate** (4–6 wks) | F51 Tally bridge (post + reconcile), F47 full checklist/statements, F04 approvals, F19 guards, F27 counts, F09 search | Month-end close with zero Tally difference in parallel run |
| **W5 Maturity** | F32 scheduling, F29, F35, F38–F41, F48, F49, F08 portals, F21, F15, F14 | per-feature acceptance |
| **W6 Extended** | F50, F52–F55 | on customer demand |

## Team shape (indicative)
2 backend (finance/posting; planning/inventory), 1 full-stack (platform/integrations), 1 front-end/UX (incl. floor app), 0.5 QA automation, CA advisor (part-time), pilot plant contact. Faster with AI-assisted implementation **from spec text only** (see compliance R12).

## Gates per feature (definition of done)
Spec section updated → design gate (ER+flow+wireframe) → schema + RLS + audit coverage → logic with unit tests incl. golden cases → API/Action registered with permission → UI incl. empty/error/loading → self-check job where it touches money/stock → docs + seed data → security checklist → ship behind `ff.erp.<feature>`.

## Risks and mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Scope sprawl versus HRMS-first plan | Delays core product | Owner decision gate; W0–W1 reusable by billing/accounting Systems |
| Tax rule changes | Wrong invoices | Data-driven tables, CA sign-off, scenario sheet tests |
| Costing/posting bugs | Trust loss | Fuzz/invariant tests, nightly self-checks, tie-outs as blockers |
| Plant adoption | No data entered | Floor app simplicity, seeded defaults, import tools, training scenarios |
| Licence contamination | Cannot sell | 00 doc rules, CI scanner, lawyer review, spec-only implementation |
| E-invoice vendor outages | Blocked billing | Queue + retry, post-and-retry mode, GSP abstraction |
| Tally drift | Disputes | Nightly reconciliation, mapping wizard, GUID idempotency |
