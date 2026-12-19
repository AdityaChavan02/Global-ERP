# F37 — Non-conformance (NCR), CAPA / 8D and supplier corrective action

Key: `erp.quality.ncr` · P1 · Depends on: F36, F28, F15, F08, F46
Provenance: first-principles (ISO 9001 §8.7, §10.2; 8D method is a public problem-solving standard); Carbon docs (behaviour: issue states Registered/In Progress/Closed, priority and source, workflow templates, required action categories containment/corrective/preventive/verification/communication, material review board gating closure, disposition per affected item, supplier link response, containment status derived).

## 1. Purpose and 5 whys
Contain bad material, find the root cause, stop recurrence, and settle the cost. Why disposition per item? One NCR can cover several lots with different fates. Why gate closure on dispositions? Open decisions leave stock in limbo. Why derive containment status? It must follow the work, not opinion.

## 2. Model
- `erp_ncr` (org, number, title, description, type_id, source internal|external, origin inspection|floor|customer_complaint|audit|supplier|other, priority low|medium|high|critical, status registered|in_progress|closed, site_id, owner, open_date, due_date, close_date, workflow_id, containment_status (derived view), cost_of_quality_paise, supplier_id, customer_id, ecn_id, closed_by)
- `erp_ncr_item` (ncr_id, item_id, lot/serial links, qty, uom, disposition pending|return_to_supplier|rework|scrap|use_as_is, disposition_by/at, cost, linked_wo/po/so/receipt/inspection refs)
- `erp_ncr_action` (ncr_id, required_action_id, system_type containment|corrective|preventive|verification|communication|custom, title, assignee, supplier_assignee, due, status pending|in_progress|completed|skipped, notes, completed_at, evidence)
- `erp_ncr_approval` (ncr_id, kind mrb, reviewers jsonb [{title, user_id, decision, at, comment}])
- `erp_ncr_workflow` (templates: name, initial text, priority, source, required actions[], approvals[], document_template, 8D layout).
- `erp_root_cause` (ncr_id, method five_why|fishbone|is_is_not, content jsonb, verified bool).

## 3. State machine
`registered → in_progress → closed`; `reopen` to registered. First note typed on a pending action auto-advances NCR to in_progress. Closed = locked (assignments and edits blocked).

## 4. Rules
- V1 closing preflight: every affected item has non-pending disposition, linked quantities sum to the row quantity, no consumed/missing lots; MRB approvals complete if required; verification action done where workflow requires.
- V2 dispositions post stock/financial effects at close: scrap and return-to-supplier relieve cost layers (Dr scrap/cost-of-quality, Cr inventory); use-as-is/rework release holds if setting "hold units" on; rework creates rework WO (F31); RTV creates supplier return (F25); costs accrued onto `cost_of_quality`.
- V3 containment action seeded; containment status derived: *Contained* (a containment action in progress/completed), *Uncontained* (exists but not started), *N/A*.
- V4 five system actions seeded per org and protected (cannot delete or change type); custom actions free.
- V5 supplier response (SCAR) via F08 link: supplier updates only status/notes of actions assigned to them; issue internals not exposed; link dies when NCR closes.
- V6 a "Hold units" setting places `erp_hold` on linked serials/lots at creation and releases per disposition.
- V7 recurrence detection: same item+supplier+defect category in 90 days raises "repeat" flag and suggests escalating to 8D.
- V8 NCR can spawn ECN (F15) carrying itself as source; release links back.
- V9 supplier quality metrics are **views** computed from NCRs, inspections, returns, OTIF (no separate manually-edited score).
- F1 cost_of_quality = scrap value + rework cost + sorting labour + returns freight + customer credits linked.

## 5. UI
NCR board by status/priority; NCR page: header chips, affected material table with disposition dropdown, action checklist with 8D discipline labels, MRB approval card, evidence gallery, cost card. Create in two taps from floor app with photo.

## 6. Tests
Preflight failures; disposition postings; containment derivation; SCAR token scope; recurrence flag; cost-of-quality totals.
