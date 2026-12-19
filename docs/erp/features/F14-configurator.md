# F14 — Product configurator (variants by parameters)

Key: `erp.master.configurator` · P2 · Depends on: F10, F12, F16/F17
Provenance: first-principles; Carbon docs (behaviour: item flagged "requires configuration" whose stored recipe is a template; parameters with keys/types; rules resolve a per-line recipe and cost at order time).

## 1. Purpose and 5 whys
Sell "a flange, 150 mm OD, 12 holes, SS304" without creating 400 item codes. Why? Engineer-to-order shops quote 50 variants a day.
Why rules as data? Sales engineers, not developers, own them. Why per-line resolved recipe? The job must build exactly what was ordered.

## 2. Model
- `erp_config_parameter` (item_id, key snake_case, label, type number|text|select|bool|dimension, unit, min, max, step, options jsonb, default, required, order)
- `erp_config_rule` (item_id, seq, when_expr, then_actions jsonb[], note)
  actions: `include_component(item, qty_expr)`, `set_qty(line, expr)`, `exclude_line(line)`, `set_op_time(op, expr)`, `add_cost(amount_expr, label)`, `set_attribute(key, value)`, `reject(message)`, `price_surcharge(expr)`.
- `erp_config_resolution` (org, source_type quote_line|so_line|work_order, source_id, item_id, inputs jsonb, resolved_recipe jsonb (frozen), resolved_cost, resolved_price_adj, resolver_version, created_at)
Expression language: small, safe (numbers, + − × ÷, comparisons, and/or, `if()`, `min/max/round/ceil`, parameter references). **No user code execution** (V1).

## 3. Rules
- V1 expressions parsed to an AST, evaluated in a sandbox with step limit; no I/O, no loops.
- V2 key charset enforced; changing/deleting a parameter used by rules blocked until rules updated; used in resolutions → retire only.
- V3 every parameter input validated against min/max/step/options before resolution; invalid → clear message on the line.
- V4 resolution is deterministic; stored with `resolver_version` so reprints and replays are identical.
- V5 an unresolved configured line cannot be confirmed on a sales order or released to production.
- V6 template recipe is never used directly for planning; MRP treats configured lines as dependent demand from their resolution.
- V7 price effect flows into pricing (F18) as a configuration surcharge applied before discounts.

## 4. UI
Item → Configure tab: parameters table, rules table with a **test panel** (enter inputs → see resolved BOM, ops, cost, price delta). On a quote line: a compact form of parameters with live price. Simplicity: a rule builder with dropdowns for 90% of rules; expression box for the rest.

## 5. Tests
Golden inputs → expected resolved recipe; sandbox step limit; invalid input messages; frozen resolution identical on re-read; rejected combination message.
