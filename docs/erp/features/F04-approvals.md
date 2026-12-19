# F04 — Approvals

Key: `erp.platform.approvals` · P1 · Depends on: F01, F05
Provenance: first-principles (maker–checker, delegation of authority); Carbon docs (behaviour: per-document-type rules, pending status, amount tiers on POs); existing product (Tally send-to-Tally maker/checker above ₹1,00,000).

## 1. Purpose and 5 whys
Stop one person committing the company. Why rules by data? Limits change. Why a decision log? Auditors ask "who allowed it".
Why delegation and expiry? People take leave; blocked approvals stall plants. Why same engine for all documents? One inbox, one audit.

## 2. Model
- `erp_approval_rule` (org, document_type, site_id null, condition jsonb (amount ≥, party group, item class…), steps jsonb[], active, priority)
  step = `{kind: user|role|manager-of-requester, min_approvers, order|parallel}`
- `erp_approval_request` (document_type, document_id, document_version, rule_id, requested_by, status pending|approved|rejected|withdrawn|expired, requested_at, decided_at)
- `erp_approval_step_instance` (request_id, step_no, assignee, status, decided_by, decided_at, comment)
- `erp_delegation` (from_user, to_user, valid_from, valid_to, areas[], limit_paise)

## 3. State machine
Document: `draft → pending_approval → approved|rejected`; rejected returns to `draft` with comment. Approved document is frozen at the approved `document_version`; **any edit of a material field after approval voids the approval** and re-routes (V3).

## 4. Rules
- V1 requester ≠ approver for the same step (no self-approval) unless Owner and rule allows.
- V2 first matching rule by priority wins; if none, document needs no approval.
- V3 approval binds to a hash of material fields (amount, party, lines); mismatch at posting blocks it.
- V4 unanswered steps escalate after N hours to the next level (job in F05); max escalation then notifies the Owner.
- V5 delegation honours limits; approving as delegate is logged "on behalf of".
- V6 rejection needs a comment.
- V7 amounts compared in base currency.
Seeded rule templates: PO above ₹X, quote above margin floor, journal above ₹Y, payment above ₹Z, customer credit-limit override, stock adjustment above value, quality-document publish.

## 5. Actions & UI
`approval.submit`, `approval.decide(approve|reject, comment)`, `approval.withdraw`, `approval.inbox`. One inbox page grouped by age; each item shows the document summary, what changed since last version, and a one-click approve/reject; mobile-friendly; WhatsApp/email notification via F05.

## 6. Tests
Self-approval blocked; edit after approval voids; escalation timing; delegation expiry; parallel step needs all.
