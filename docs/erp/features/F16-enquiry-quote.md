# F16 — Enquiries and quotations

Key: `erp.sales.quote` · P1 · Depends on: F10, F11, F12, F18, F19, F02, F06, F08
Provenance: first-principles; Carbon docs (behaviour: quote statuses Draft/Sent/Ordered/Partial/Lost/Cancelled/Expired, quantity-break pricing per line, digital acceptance by private link, conversion to order with delivery-date check).

## 1. Purpose and 5 whys
Turn an enquiry into a priced, dated, accepted promise. Why capture enquiries? Win/loss and lead-time data. Why quantity breaks? Buyers ask 100/500/1000. Why costed lines? Margin must be visible before send. Why validity date? A steel price is not forever.

## 2. Model
- `erp_enquiry` (org, number, customer_id, contact, received_via, received_at, owner, due_by, status new|quoting|quoted|won|lost|dropped, lost_reason_id, files)
- `erp_quote` (org, number, enquiry_id, customer_id, bill_to, ship_to, site_id, currency, fx_rate, payment_terms, incoterm, validity_date, expected_close, status, probability_bp, owner, version int, parent_quote_id, terms_text, notes_internal, notes_external, total fields, tax_summary jsonb, margin_bp (internal), approval_state)
- `erp_quote_line` (quote_id, line_no, kind item|service|freight|comment|configured, item_id, description, drawing_rev, config_resolution_id, qty_options jsonb [{qty, unit_price, lead_days, cost_snapshot}], selected_qty, uom, unit_price_paise, discount_bp, tax_code_id, hsn, cost_snapshot_paise, margin_bp, lead_days, delivery_date, price_trace jsonb)
- `erp_quote_event` (quote_id, event, at, by, detail) sent/viewed/accepted/rejected/expired.

## 3. State machine
`draft → (approval) → sent → accepted/rejected/expired/lost`; `accepted → ordered|partially_ordered`; `cancelled` from draft/sent. New **version** on change after send (v2 copies; v1 kept, status `superseded`).

## 4. Rules
- V1 line price comes from F18 with trace; manual override allowed only within user's discount authority (F04 rule), reason mandatory.
- V2 cost snapshot = F46 rolled cost (or latest PO cost for buy items) at quote time; margin = (price − cost)/price in bp; below floor margin → approval.
- V3 sending requires validity ≥ today, customer active, at least one line, no blocking guard rule (F19).
- V4 expiry job flips `sent` → `expired` after validity; expired quote can be re-validated (new version).
- V5 acceptance link (F08) records accept; acceptance of a **selected qty option** fixes line qty; partial acceptance of lines allowed (`partially_ordered`).
- V6 convert to sales order copies lines, price trace, terms; runs delivery-date feasibility (F17 V6); quote stays linked; remaining unaccepted lines stay open until expiry.
- V7 a quote line may be marked "alternate" and excluded from totals.
- V8 currency ≠ INR stores fx_rate and the rate source/date.
- F1 line_total = round(qty × unit_price × (1 − discount_bp/10000)). F2 tax per line via F45; document total = Σ lines + tax ± round-off to ₹1.
- F3 quote→order conversion rate, average margin, win rate by owner/customer/segment (reports).

## 5. Actions
`enquiry.create`, `quote.create(from enquiry)`, `quote.add-line`, `quote.reprice`, `quote.send(channel)`, `quote.revise`, `quote.mark-lost(reason)`, `quote.convert`, `quote.pdf`.

## 6. UI
Quote editor: lines grid with qty-option columns, side panel showing cost/margin/price trace (hidden from roles without margin visibility), approval banner, "Send" splits into email/WhatsApp/link. Pipeline board by status. Simplicity: copy-from-previous-quote; paste lines from Excel.

## 7. India
Place of supply on quote header (for GST preview), HSN per line, validity default 15 days, Hindi/Marathi print option, "E&OE" and bank terms from template.

## 8. Tests
Margin floor routes to approval; version supersession; partial accept; expiry job; fx snapshot; price trace reproducible.
