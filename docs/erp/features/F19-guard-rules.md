# F19 — Guard rules (one rule engine for sales, purchase, stock and production)

Key: `erp.platform.guards` · P1 (core), P2 (UI builder) · Depends on: F01, F05
Provenance: first-principles; Carbon docs (behaviour: condition trees with error/warn severity at line checks and document gates — one builder reused for sales and for storage/work-centre transactions). We make it one engine everywhere.

## 1. Purpose and 5 whys
Encode company policy ("no steel items to this customer without advance", "can't issue below minimum shelf life") without code. Why one engine? Four separate rule UIs means four bug sets and four audits. Why error vs warn? Some policies block, some inform. Why test mode? A wrong rule can halt a plant.

## 2. Model
- `erp_guard_rule` (org, name, applies_to `document_type|transaction_type`, hook line_save|document_confirm|post|release, condition jsonb tree, severity error|warn, message text (with {tokens}), owner_role, enabled, shadow_mode bool, valid_from/to, priority)
- `erp_guard_hit` (rule_id, entity, entity_id, at, user, outcome blocked|warned|overridden, override_reason, override_by)
Condition tree: AND/OR groups of `field op value` with ops `= ≠ > ≥ < ≤ in not_in contains empty not_empty`, field paths across the document, its lines, the party, the item, the site, and a small function set (`days_between`, `sum(lines.field)`, `stock_available(item, site)`, `exposure(party)`).
Operations evaluated on a **snapshot view** (read-only), never raw tables.

## 3. Rules
- V1 `error` blocks the hook; `warn` shows and logs; overriding a warn needs no reason, overriding an `error` needs a user with `full` level in the area **and** a reason (logged in hits).
- V2 shadow mode records would-have-blocked hits without blocking, to trial a rule for a week.
- V3 evaluation order by priority; all matching rules evaluated and **all messages shown together** (no whack-a-mole).
- V4 rules cannot call external systems or mutate data; 50 ms budget per hook, cached lookups; breach logs and fails open for warn rules, fails closed for error rules flagged `critical`.
- V5 rule changes are versioned and audited; effective-dated.
- V6 posting hooks run inside the posting transaction (no race between check and post).
- V7 seeded templates: credit limit, minimum margin, MOQ, below-cost sale, expired batch issue, blocked supplier, missing HSN, quarantine stock issue, closed-period date, negative stock, customer PO duplicate, over-receipt tolerance.

## 4. UI
Settings → Guard rules: sentence-style builder ("When [a sales order is confirmed] and [margin < 8%] then [block] with message ___"), test panel with a real document id, hit log with override counts (spot abusive overrides).

## 5. Tests
Tree evaluation truth tables; all-messages aggregation; shadow mode no-block; error override authority; in-transaction posting race; budget fail-open/closed.
