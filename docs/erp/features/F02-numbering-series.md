# F02 — Numbering series

Key: `erp.platform.numbering` · P1 · Depends on: F01 (site, legal entity)
Provenance: first-principles + GST rule (invoice numbers: unique, max 16 chars, sequential per FY); Carbon docs (behaviour: per-document prefix/size/step/suffix, date tokens, never renumber, a higher typed number advances the counter).

## 1. Purpose and 5 whys
Every document needs a human-friendly unique number. Why gapless for tax invoices? Rule 46 GST requires a consecutive serial
number per FY; gaps invite notices. Why not one counter for all? Different documents need different gap rules
(a draft quote may skip numbers, an invoice may not). Why per site/FY? Audits, and a series reset each 1 April.
Why concurrency-safe? Two clerks posting at once must not collide.

## 2. Model
- `erp_numbering_series` (org, document_type, site_id null, legal_entity_id null, prefix, pattern, pad, step, next_value, suffix, reset_policy none|yearly|monthly, gapless boolean, fy_label, active)
- `erp_numbering_issued` (series_id, value, document_id, issued_at, voided boolean, void_reason) — proof of what was issued; unique (series_id, value).
Pattern tokens: `{YYYY}` `{YY}` `{FY}` (e.g. 2026-27 → 2627) `{MM}` `{SITE}` `{ENTITY}` `{N}` (padded counter).
Example: `INV/{SITE}/{FY}/{N:5}` → `INV/PUN/2627/00031` (16-char limit checked at save for tax invoices).

## 3. Rules
- V1 tax-invoice, credit/debit-note, delivery-challan and e-way series are `gapless=true`: the number is allocated **at posting inside the posting transaction** (lock row `FOR UPDATE`); a rollback releases it. Nothing is allocated for drafts.
- V2 non-gapless series (quote, PO draft, work order) allocate at creation; gaps are allowed and never reused.
- V3 numbers are never renumbered or edited after issue; a cancelled gapless document keeps its number, status `cancelled`, and the issued row is marked voided.
- V4 manual number entry allowed only where series permits; if higher than counter, counter jumps to it+step (never down).
- V5 reset happens by creating a new series row per FY (job on 1 April, plus on-demand), not by mutating a counter.
- V6 length check: rendered number ≤ configured max (16 for GST docs).
- V7 two series for the same document type + site cannot be active in overlapping date ranges.

## 4. Actions
`numbering.series.create/update`, `numbering.next(document_type, site, date)` (internal only), `numbering.gap-report(series)` (lists unissued values, expected empty for gapless), `numbering.preview(pattern)`.

## 5. UI
Settings → Numbering: one row per document type with live preview and "next number"; warning chip if a gapless series has a gap.
Seeded Indian defaults for every document type so first use needs no setup.

## 6. Tests
Parallel posting of 200 invoices → no duplicates, no gaps; rollback leaves no gap; FY rollover on 1 April; 16-char limit.
