# ERP — Vision, scope and first-principles analysis

## 1. What we are building

An ERP for **Indian discrete and job-shop manufacturers (50–500 people)** that joins, in one data model:
quote-to-cash, procure-to-pay, plan-to-produce, quality, maintenance and the books — with GST, TDS, e-invoice and
e-way bill built in, and a **two-way bridge to Tally** (already built: the connector) because most customers keep
Tally as their book of record for years.

It sits beside HRMS (same tenant, same login, same employee identity). It is sold as Systems per master plan §1.1.

## 2. First principles: what an ERP actually is

An ERP is a machine for answering four questions reliably, and nothing else:

| Q | Truth source | Everything else is |
|---|---|---|
| What do we **owe / are owed**? | Double-entry ledger | reports on the ledger |
| What do we **have, where**? | Stock-movement ledger | balances derived from it |
| What did we **promise, and can we keep it**? | Demand and supply documents + capacity | plans derived from them |
| What did we **make, how, and was it right**? | Production + quality records | evidence derived from them |

Consequences that shape every design below:

1. **Append-only ledgers, derived balances.** Money and stock are never "edited"; a correction is an opposite
   entry. This is what makes audits, period close and Tally reconciliation possible. (India: the Companies Act
   audit-trail rule means accounting software must keep an un-disableable edit log, so this is law, not taste.)
2. **Documents are intent; posting is fact.** A purchase order or draft invoice moves no ledger. Posting is one
   atomic, idempotent step owned by one engine.
3. **One engine decides debits and credits** (account determination), configured by data, not scattered in code.
4. **Status is derived from lines** (received, invoiced, shipped), never typed by hand, so documents cannot lie.
5. **Planning is arithmetic on dates and quantities** (net requirements, lead times, capacity). It must be
   explainable: every suggestion shows its inputs ("why").
6. **Evidence beats memory.** Every decision that matters (approval, disposition, price override) stores who,
   when, on what data.

## 3. Five whys — why build this at all

1. *Why an ERP?* Customers run on Tally + Excel + WhatsApp; shop-floor facts reach the books late and wrong.
2. *Why is it late and wrong?* No single record links the order, the material, the machine time and the invoice.
3. *Why no link?* Tally is an accounting system, not an operations system; ops tools don't post to books.
4. *Why not buy an existing ERP?* Foreign ERPs lack GST/e-way/TDS depth and Indian price points; Indian ones are
   heavy to configure; none offers a Tally-compatible migration path with a safe parallel run.
5. *Why us?* We already have HRMS/payroll, the Tally connector and tenant plumbing; the gap is operations +
   books, which this folder specifies. **Therefore:** design ERP as the system of record for operations first,
   books second, with Tally as a first-class peer during transition.

## 4. Where we beat the reference (concrete, not slogans)

| Area | Typical reference behaviour | Our design |
|---|---|---|
| Tax | Generic tax codes; US style | **India-native**: GST (place of supply, HSN, RCM, ITC), TDS/TCS sections, e-invoice IRN, e-way bill, GSTR reconciliation |
| Audit trail | Optional, off by default | **Always on** for financial and stock tables (legal need) |
| Costing | Standard/Average/FIFO/LIFO | Standard/Weighted-average/FIFO; **LIFO excluded** (not permitted under Ind AS 2) |
| Shop floor | Needs live network | **Offline-tolerant** capture with replay (Indian plants have weak links) |
| Negative stock | Allowed silently | Configurable per plant; default **allow but queue for review**, blocked at period close |
| Rules | Separate rule systems per area | **One guard-rule engine** across sales, stock, purchasing, production |
| External links | URL is the only secret | Signed token, **expiry by default, revocable, rate-limited**, optional OTP |
| Transition | Replace the books | **Tally bridge**: run parallel, reconcile nightly, cut over per module |
| Planning | Suggestions | Suggestions **with pegging** (which order drove this) and explanations |
| Languages | English | English / Hindi / Marathi UI (plan §2.5) |
| Money precision | Float risk | **Integer paise** end to end, explicit rounding rules |

## 5. Scope map — Systems and features

Phase tags: **P1** minimum to run a plant end to end, **P2** completes a mature plant, **P3** specialist/optional.

| Group | Features (file ids) | Phase |
|---|---|---|
| Platform | F01 tenancy & access, F02 numbering, F03 custom fields & dimensions, F04 approvals, F05 automations/events/webhooks/notifications, F06 documents/files/templates/import-export, F07 audit, F08 external share links & portals, F09 AI assistant | P1/P2 |
| Master data | F10 items, F11 parties, F12 BOM & routing, F13 work centres/shifts/processes, F14 configurator, F15 engineering change | P1/P2 |
| Sales | F16 enquiries & quotes, F17 sales orders, F18 pricing, F19 guard rules, F20 dispatch & e-way bill, F21 sales returns | P1/P2 |
| Purchase | F22 requisitions & RFQ, F23 purchase orders & job work, F24 goods receipt, F25 purchase returns | P1/P2 |
| Inventory | F26 stock ledger & locations, F27 transfers/adjustments/counts, F28 tracking & traceability, F29 picking & kanban | P1/P2 |
| Production | F30 planning (MRP), F31 work orders, F32 scheduling, F33 shop floor, F34 production record/scrap/rework, F35 batching & work instructions | P1/P2 |
| Quality & upkeep | F36 inspection, F37 NCR/CAPA, F38 gauges & calibration, F39 maintenance, F40 training & skills, F41 risk register | P1/P2 |
| Finance | F42 chart & journals & posting engine, F43 sales invoices & purchase bills, F44 payments & notes, F45 India tax engine, F46 costing, F47 period close & statements, F48 fixed assets, F49 multi-currency, F50 multi-company & consolidation, F51 Tally bridge | P1/P2 |
| Extended | F52 projects, F53 service & installed base, F54 contracts & recurring billing, F55 rentals & leases | P3 |

## 6. Principles every feature must obey (from plan §1.3, applied)

1. System prepares, person confirms. 2. Exceptions first, not lists. 3. One primary action per screen.
4. Pre-filled Indian defaults (chart of accounts, GST rates, units, numbering) so first value needs no setup.
5. Every number opens its "why". 6. Plain business language. 7. Undo over "are you sure".
8. Same result by click, command or voice. 9. Fewer steps than Excel/Tally today. 10. No required field
without default or automatic source.

## 7. Explicit non-goals (so scope does not creep)

- Not a payroll engine (HRMS owns it; ERP receives payroll postings by peer-sync, plan §2.3b).
- Not a POS, not an e-commerce store, not a CAD tool (we store and link drawings; viewing is a library, P2).
- Not a hospital/clinical or regulated-money product (plan §1.1 liability gate).
- No US-style tax, ASC 842 lease accounting, or US government contracting (DCAA) in P1/P2; leases/rentals
  follow **Ind AS 116** in P3 only if a customer needs it.
