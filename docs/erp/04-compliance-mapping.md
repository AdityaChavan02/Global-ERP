# ERP — Compliance mapping to the owner's register

Source: `docs/official/COMPLIANCE-REGISTER.md` (read 2026-12-13). This is research input for the owner's lawyer and CA, not legal advice.

| Register item | What it means for the ERP | Where handled |
|---|---|---|
| R2 AI scope | No emotion/biometric inference. **No individual operator productivity or attrition scoring** from shop-floor data. Floor events are used for job costing, quality and scheduling, and for *aggregate / work-centre* analytics. Individual time records exist for pay-relevant and quality evidence only; no automatic ranking of people. (The owner's 2026-11-14 amendment covers one deterministic HR formula only, not ERP.) | F33 V7, F40, F09 §4 |
| R3/R4 biometrics, children | ERP has no face/biometric capture. Badge/PIN sign-in on the floor; HRMS attendance link is optional and consented. No minors. | F33 |
| R5 consent | Contact data of customers/suppliers: lawful basis = contract/legitimate interest; WhatsApp/marketing messages need opt-in flag. | F11, F05 |
| R9 hosting region | Tenant data, files and backups pinned to chosen region; external AI/OCR calls off by default and per-tenant opt-in; sub-processor list includes GSP (e-invoice), SMS/WhatsApp, PDF/OCR vendors. | 02 §9, F09, F45 |
| R12 AI-written code | Every AI-assisted change carries provenance; licence scanner in CI; **nobody asks an AI tool to reproduce a named copyleft project's code** — our ERP specs are written from docs and first principles; if a future AI session is asked to implement from these specs it implements from the *spec text only* and must not be pointed at the reference clone. | 00 §3, this table |
| R13 AI duties | AI label, decision log, kill switch per feature; assistant writes are drafts + human confirm; kill switch table per tenant. | F09 |
| R15 messaging | WhatsApp Business forbids open-domain bots; our WhatsApp use is transactional templates only; TRAI DLT for SMS. | F05 |
| R16 contract pack | DPA, sub-processors, security pack must cover ERP data classes. | roadmap |
| Retention/deletion (C7) | Books ≥8 years (Companies Act), production records ≥10 years where customers require; erasure of party contacts without breaking ledgers. | F07, F11, F34 |
| Cybersecurity/CERT-In | Logs retained 180 days in India; incident process; SBOM and licence scan. | 02 §11 |
| Tax statutes | GST, TDS/TCS, e-invoice, e-way rules are data with CA sign-off per FY. | F45 |

## ERP-specific legal notes (flag for CA/lawyer before GA)
1. Audit trail rule (F07) and edit-log non-disableability — confirm exact text with the auditor.
2. E-invoice turnover threshold, e-way thresholds, TDS 194Q/206C(1H) status — verify current notifications at build time; stored as data.
3. Ind AS 116/115/2 treatments in F46/F54/F55 need accountant review.
4. MSME payment-due rules (F11/F44) — confirm current MSMED Act §15/§16 interpretation.
5. Factories Act hour limits (F13) are warnings only.
6. Data-protection roles: customer is controller of their employees'/parties' data; we are processor (DPA).
