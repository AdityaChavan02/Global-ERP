# ERP — Software Requirements Specification (SRS)

Version 0.1 (draft), 2026-12-13. Companion: `06-frs.md` (functional detail), `features/` (per-feature specs), `07-data-model-overview.md`.

## 1. Purpose and scope
Define what the ERP shall do, for whom, under which constraints. Scope: manufacturing-centric ERP for Indian SME/mid-size plants: sales, purchase, inventory, production, quality, maintenance, finance (GST-native), with Tally bridge and HRMS peer-sync. Out of scope: payroll computation (HRMS), POS, e-commerce, CAD authoring, clinical systems.

## 2. Stakeholders and users
Owner/MD, Plant head, Sales exec, Purchase exec, Store keeper, Planner, Shop-floor operator, Supervisor, QC inspector, Maintenance technician, Accountant/CA, Auditor (read-only), External supplier/customer (link users), Integrations (API).

## 3. Product perspective
Multi-tenant SaaS (RLS tier 1; tier 2/3 optional) and self-hosted; web (desktop, phone PWA) + floor PWA; REST+Action Registry API; events/webhooks; Tally agent; GSP adapter. Shares identity with HRMS.

## 4. Assumptions and constraints
- A1 Stack fixed by plan §2.1. A2 INR base currency, FY Apr–Mar default. A3 Internet at office, intermittent at plant (offline-tolerant floor client). A4 Statutory rules change → data-driven tables with CA sign-off. A5 Tenant data region pinned. A6 No third-party red-licence components. A7 Build starts only after owner lifts the HRMS-first constraint (plan §0.4).

## 5. System features (summary → see features/)
Platform F01–F09; Master data F10–F15; Sales F16–F21; Purchase F22–F25; Inventory F26–F29; Production F30–F35; Quality & upkeep F36–F41; Finance F42–F51; Extended F52–F55.

## 6. Non-functional requirements
| ID | Requirement | Measure |
|---|---|---|
| NFR-1 Performance | List screens p95 < 400 ms (50 rows); document post p95 < 800 ms; search p95 < 150 ms; MRP 50k items < 2 min; scheduling 5k ops < 30 s | load tests in CI nightly |
| NFR-2 Scalability | 200 concurrent users/tenant; 5M stock-ledger rows/tenant/yr; partitioned ledgers | benchmark |
| NFR-3 Availability | 99.5% business hours at launch; RPO ≤ 15 min, RTO ≤ 4 h | restore drills |
| NFR-4 Integrity | Journals always balanced; stock balance = Σ ledger; sub-ledgers tie to control accounts | nightly self-checks, zero tolerance |
| NFR-5 Security | RLS on all tables; MFA optional/required by policy; secrets in vault; OWASP ASVS L2; pen-test before GA | security test suite |
| NFR-6 Privacy | Data classification, minimisation, erasure, region pinning | register R-items |
| NFR-7 Auditability | Mandatory tamper-evident audit trail (F07) | chain verification |
| NFR-8 Usability | First invoice in < 30 min from sign-up using seeded defaults; common tasks ≤ 3 clicks; Hindi/Marathi/English | usability tests |
| NFR-9 Accessibility | WCAG 2.2 AA for web; large-touch floor UI | audits |
| NFR-10 Offline | Floor app supports ≥ 1 shift offline with idempotent replay | chaos tests |
| NFR-11 Interop | CSV/XLSX import-export; REST; webhooks; Tally XML; GSTN JSON | contract tests |
| NFR-12 Maintainability | Modular monolith, typed interfaces, ≥ 80% coverage on posting/tax/costing/planning code | CI gates |
| NFR-13 Observability | Trace id end to end; posting/queue metrics; self-check alerts | dashboards |
| NFR-14 Compliance | CA-signed tax tables per FY; licence/SBOM scan | release gate |

## 7. Data requirements
Per `03-data-conventions.md` and `07-data-model-overview.md`. Retention: books/audit ≥ 8 y; production records ≥ 10 y configurable; erasure per party contact.

## 8. External interfaces
Tally (HTTP XML via agent), GSP/IRP/EWB (HTTPS JSON), bank statement files, email/WhatsApp providers, S3-compatible storage, optional barcode/RFID scanners (HID/camera), label printers (ZPL, P2), HRMS (internal events).

## 9. Acceptance
A pilot plant runs one full quote-to-cash and procure-to-pay cycle plus a month-end close with zero reconciliation differences against Tally (parallel run) and passes the self-check suite.

## 10. Traceability
Each FRS requirement id `FR-<feature>-<n>` maps to a feature section and a test id; maintained in `06-frs.md`.
