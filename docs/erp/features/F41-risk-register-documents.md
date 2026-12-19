# F41 — Risk register and controlled quality documents

Key: `erp.quality.qms` · P2 · Depends on: F04, F35, F37
Provenance: first-principles (ISO 9001 §6.1 risk-based thinking, §7.5 documented information; FMEA is a public method); Carbon docs (behaviour: risk entries with severity/likelihood 1–5, status Open/Closed/Accepted, linked to entities; controlled documents with Draft/Active/Archived, exactly one Active per name, new version copies, approval before active).

## 1. Risk register
`erp_risk` (org, number, title, description, kind risk|opportunity, category, entity_type/id (item, supplier, customer, job, quote line, equipment, process), severity 1–5, likelihood 1–5, detectability 1–5 (optional, FMEA), score (derived), residual_severity/likelihood, owner, status open|mitigating|accepted|closed, mitigation text, due, review_date, source)
- F1 risk score = severity × likelihood (× detectability → RPN when FMEA mode); bands: 1–6 low, 8–12 medium, 15–25 high (configurable).
- V1 high risks require mitigation plan and owner; acceptance of high risk needs approval (F04).
- V2 review dates trigger reminders; closed risks keep history.
- V3 creating a risk from any record screen pre-links it; register shows heat-map 5×5.
- V4 FMEA table view per process/item (P3).

## 2. Controlled documents
Same mechanism as F35 procedures but for SOPs, policies, formats: `erp_qdoc` (name, version, status, body, owner, category, review_cycle_months, effective_from, approvals).
- V5 exactly one Active version per name (DB unique partial index); publishing archives previous.
- V6 editing Active in place is impossible: *New version* copies to draft.
- V7 publish needs approval if rule exists (F04); reverting a version with pending approval only by requester/approver.
- V8 read-and-understood acknowledgement by assigned groups (links to F40); overdue ack list.
- V9 distribution list and obsolete-copy control: printed documents carry version + "uncontrolled when printed".

## 3. UI
Risk heat-map and list; document library with version drop-down, change summary; acknowledgement tracker.

## 4. Tests
Score bands; one-active constraint; copy-on-new-version; ack coverage.
