# ERP — Functional Requirements Specification (FRS)

Index of functional requirements. Detail lives in each feature file; this table gives IDs, one-line statement, priority (M must / S should / C could), phase, and the section that defines the rule. Test ids are `T-<id>` and are written with each feature's build.

| ID | Requirement | Pri | Phase | Spec |
|---|---|---|---|---|
| FR-01 | Roles with per-area levels, site scope, overrides with expiry, API keys; "why" explain | M | P1 | F01 |
| FR-02 | Gapless numbering per series/site/FY for statutory documents, concurrency-safe | M | P1 | F02 |
| FR-03 | Typed custom fields; 6 indexed dimensions on ledger lines | M | P1 | F03 |
| FR-04 | Rule-based approvals with delegation, escalation, void-on-edit | M | P1 | F04 |
| FR-05 | Transactional outbox, webhooks (HMAC), notifications, automations (no auto-posting) | M | P1/P2 | F05 |
| FR-06 | File store, GST-compliant templates, frozen print snapshots, guided import, filtered export | M | P1 | F06 |
| FR-07 | Mandatory tamper-evident audit trail | M | P1 | F07 |
| FR-08 | Expiring revocable external links; quote acceptance; supplier RFQ response; portals | S | P2 | F08 |
| FR-09 | Global search with ACL; command bar; draft-only assistant | S | P1/P2 | F09 |
| FR-10 | Item master incl. tracking, UoM, revisions, taxonomy, HSN, merge | M | P1 | F10 |
| FR-11 | Parties with GSTIN validation, supplier approval, bank-change gate, credit control, MSME | M | P1 | F11 |
| FR-12 | Versioned BOM + routing, explode, costing roll-up, co-products, phantom | M | P1 | F12 |
| FR-13 | Work centres, processes, shifts, downtime-aware capacity, rates by date | M | P1 | F13 |
| FR-14 | Parameter configurator with safe expression rules and frozen resolution | C | P2 | F14 |
| FR-15 | ECN with staged drafts, impact, atomic release, supersession | S | P2 | F15 |
| FR-16 | Enquiry → quote with qty breaks, margin, versions, acceptance, conversion | M | P1 | F16 |
| FR-17 | Sales orders with derived status, feasibility check, amendments, reservations | M | P1 | F17 |
| FR-18 | Deterministic pricing with trace | M | P1 | F18 |
| FR-19 | Single guard-rule engine across modules | S | P1/P2 | F19 |
| FR-20 | Dispatch, challan, e-way bill, lot/serial, POD | M | P1 | F20 |
| FR-21 | Returns/credit notes with disposition and statutory-date guard | S | P2 | F21 |
| FR-22 | Requisition, RFQ, landed-cost comparison | S | P1/P2 | F22 |
| FR-23 | PO incl. outside processing/job-work challan tracking | M | P1 | F23 |
| FR-24 | GRN with inspection hold, put-away, landed cost | M | P1 | F24 |
| FR-25 | Supplier returns with debit note and ITC reversal | S | P2 | F25 |
| FR-26 | Append-only stock ledger, locations, ATP, valuation tie-out | M | P1 | F26 |
| FR-27 | Transfers, adjustments, scrap, frozen-snapshot counts | M | P1 | F27 |
| FR-28 | Lot/serial genealogy, holds, recall simulation | M | P1 | F28 |
| FR-29 | Picking, kanban, reorder policies | S | P2 | F29 |
| FR-30 | MRP with pegging and action messages | M | P1/P2 | F30 |
| FR-31 | Work orders with recipe copy, backflush, variance close | M | P1 | F31 |
| FR-32 | Finite-capacity scheduling with explanations | S | P2 | F32 |
| FR-33 | Offline-tolerant shop-floor app | M | P1 | F33 |
| FR-34 | Versioned production record, scrap/rework/yield | M | P1 | F34 |
| FR-35 | Procedures, batching, work instructions | S | P2 | F35 |
| FR-36 | Sampling-based inspection with drawing grid and calibration gate | M | P1 | F36 |
| FR-37 | NCR/CAPA/8D with dispositions posting stock/cost | M | P1 | F37 |
| FR-38 | Gauge calibration with look-back | S | P2 | F38 |
| FR-39 | Maintenance PM/breakdown linked to capacity | S | P2 | F39 |
| FR-40 | Skills/training gating work | S | P2 | F40 |
| FR-41 | Risk register and controlled documents | C | P2 | F41 |
| FR-42 | Chart, balanced journals, posting engine, period triggers | M | P1 | F42 |
| FR-43 | Tax invoices and bills with three-way match, e-invoice | M | P1 | F43/F45 |
| FR-44 | Payments, settlements, bank reconciliation, TDS handling | M | P1 | F44 |
| FR-45 | GST/TDS/TCS/e-invoice/e-way engine, data-driven | M | P1 | F45 |
| FR-46 | Costing (standard/avg/FIFO), WIP, variances, recost | M | P1 | F46 |
| FR-47 | Period lock/close with checklist; statements; drill-down | M | P1 | F47 |
| FR-48 | Fixed assets, dual depreciation | S | P2 | F48 |
| FR-49 | Multi-currency with revaluation | S | P2 | F49 |
| FR-50 | Multi-entity, IC, consolidation | C | P3 | F50 |
| FR-51 | Tally two-way bridge with nightly reconciliation | M | P1/P2 | F51 |
| FR-52 | Projects and billing methods | C | P3 | F52 |
| FR-53 | Service jobs, installed base | C | P3 | F53 |
| FR-54 | Contracts, recurring billing, deferred revenue | C | P3 | F54 |
| FR-55 | Rentals/leases (Ind AS 116) | C | P3 | F55 |

## Cross-feature acceptance scenarios (end-to-end)
1. **Make-to-order**: quote → SO → MRP/WO → issue → operations on floor → inspection → completion into stock → dispatch + e-way → invoice with IRN → receipt → close. Journals: balanced; stock = ledger; AR tie-out.
2. **Procure-to-pay with job work**: requisition → RFQ → PO → send material out (challan) → receive processed goods with inspection → bill three-way matched with TDS → payment batch → bank reconciliation.
3. **Quality escape**: customer return → NCR → containment → recall simulation by lot → supplier SCAR → ECN → release → supersession.
4. **Month-end**: checklist all green → lock → close → statements → Tally reconciliation zero difference.
