# F09 — Global search, command bar and assistant

Key: `erp.platform.assistant` · P1 search / P2 assistant · Depends on: F01, F05, plan §2.2.1 Action Registry, §2.13 AI rules
Provenance: first-principles; plan (CLI/voice/Action Registry); Carbon docs (behaviour only: docs-only in-app helper; separate chat-app integration). We go further but inside plan §2.22/R2 AI limits.

## 1. Purpose and 5 whys
Find anything in two keystrokes and do common things without menus. Why? Plant staff are not trained in 300 screens.
Why same engine for typing and talking? Plan principle: one Action Registry, three callers.

## 2. Search
`erp_search_doc` (org, entity, entity_id, title, subtitle, body tsvector, trigram text, site_id, area, status, updated_at, acl_hint) fed by outbox events (F05); one indexer worker.
- V1 results filtered by the caller's area/site access **before** ranking; no result leaks existence (count, snippet).
- V2 ranks: exact number match > prefix > fuzzy name > body; recents and "mine" boosted.
- V3 ≤150 ms p95 for 1M docs per org (index budget).
UI: Ctrl/⌘-K bar: type `PO 1042`, `acme`, `bearing 6204`, jump; also verbs (below).

## 3. Command layer
Commands resolve to registered Actions with typed params: "create PO for Shree Steels", "stock of 6204", "receive PO 1042", "show overdue invoices". Parser = rules first (cheap, deterministic), model only for ambiguous phrases. Every command shows a **confirm card** with the exact action and values before execution; read-only commands run immediately. Risky classes (post, void, pay, approve) always need explicit confirm, never voice-only (plan R2).

## 4. Assistant (P2)
- Retrieval over *our docs and the tenant's own data the user can access*; answers cite records; never invents numbers (numbers only from query results shown with their source).
- Capabilities: explain a figure ("why is this item short?" → pegging from F30), draft documents (as drafts), summarise NCRs, suggest next actions on exceptions.
- Forbidden (register R2): autonomous posting, employment/credit decisions about people, emotion inference. All assistant writes are drafts + audit entry with prompt text.
- Cost control: per-org monthly token budget, cached answers, small model first.
- Data handling: no tenant data used to train; prompts redacted of PII classes where possible; EU/US model calls only if tenant permits (plan §2.18).

## 5. Tests
ACL leak (search a document the user can't see → 0 hits, same latency profile); confirm-card required; hallucination guard (numeric claims must match query result); budget stop.
