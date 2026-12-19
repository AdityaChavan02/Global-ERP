# F06 — Documents, print templates, import and export

Key: `erp.platform.documents` · P1 · Depends on: F01, F03
Provenance: first-principles; GST invoice content rules (Rule 46); Carbon docs (behaviour: file explorer with labels/pins and attachments on records; one template per document type; CSV import with mapping; export respects current filters).

## 1. Purpose and 5 whys
Customers judge us by the PDF they receive and the speed of getting data in. Why a template engine? Every buyer wants their own header and fields; GST needs fixed ones.
Why guided import? Migration from Tally/Excel is the sales-blocking step. Why export from the same query? What you see is what you get — no "report differs from screen".

## 2. Files
- `erp_file` (org, storage_key, name, mime, size, sha256, uploaded_by, scan_status, created_at)
- `erp_file_link` (file_id, entity, entity_id, kind attachment|drawing|certificate|photo, label, pinned_by[] )
- V1 allow-list of types and max size (default 50 MB); content sniffing; scan hook; dedupe by sha256 per org; signed URL ≤15 min; deletion = unlink + soft-delete, hard-delete after retention (legal hold flag blocks it).
- V2 file visibility follows the linked record's permission; orphan files visible to uploader and settings admins only.

## 3. Templates
`erp_doc_template` (org, document_type, name, layout jsonb (blocks: header, party, lines table, totals, tax summary, bank, terms, footer, signature), paper A4/A5/thermal, language, default_for_site, version, active)
- One default per document type per site; others selectable at print time.
- Locked GST blocks (invoice title, GSTIN, IRN + QR, HSN column, place of supply, amount in words) cannot be removed from tax invoices (V3).
- Field tokens come from a documented dictionary per type; custom fields (F03) addable.
- Languages: English/Hindi/Marathi labels; number-to-words in Indian grouping (lakh/crore) (F1).
- Rendering: server HTML→PDF worker (queue `documents`), result cached by `(document_id, version, template_version)` and stored as a file link; reprint of a posted document always uses the **frozen snapshot** of its data (V4), so later master edits never change an issued invoice.
- Live preview in editor with sample data; version history, revert.
Documents covered: quote, SO acknowledgement, PO, RFQ, GRN, delivery challan, tax invoice, credit/debit note, packing slip, job traveller, work order, QC report, NCR report, payment advice, statements, labels (ZPL P2).

## 4. Import
`erp_import_job` (org, entity, file_id, mapping jsonb, mode create|upsert, status, stats, error_file_id, started_by)
Flow: upload → detect headers → auto-map by synonyms (Tally, Zoho, Excel samples) → dry run (validate all rows, show first 50 errors) → confirm → background commit in chunks of 500 in one transaction per chunk → report. Idempotent re-run by natural key. Entities P1: items, parties, opening stock, opening balances (journal), price lists, BOMs, routings. Never import posted-document history except through the Tally bridge or an explicit "historical load" mode that writes posted rows with `source='import'`.
- V5 imports never bypass validation or approvals; a bad row never stops good rows unless "all or nothing" is chosen.
- V6 import jobs are rate-limited per org and fully audited.

## 5. Export
Every list: CSV/XLSX of **current filters**; ≤10,000 rows inline, larger as a queue job emailed as signed link. Column set = visible columns + chosen extras. Exports are logged (who, filter, rows) because they are the main data-leak path (V7). Masking rules apply to roles without the field's area.

## 6. UI
Documents page: search, labels, pinned, "attached to" chip. Template editor: click a block on the page → right panel settings. Import wizard in four steps with a downloadable sample file per entity.

## 7. Tests
Frozen snapshot after master edit; locked-block removal rejected; 16-char invoice number fits layout; Indian-grouping words (1,23,45,678.50); chunk rollback; export respects mask.
