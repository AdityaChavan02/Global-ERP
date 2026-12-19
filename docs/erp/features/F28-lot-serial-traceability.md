# F28 — Lot, serial, shelf-life and traceability

Key: `erp.inventory.trace` · P1 · Depends on: F26, F24, F20, F34
Provenance: first-principles (ISO 9001 §8.5.2; IATF traceability; recall readiness); Carbon docs (behaviour: tracked entities with status such as On Hold/Rejected/Available/Consumed; genealogy between consumed and produced units).

## 1. Purpose and 5 whys
Answer "where did this go / what went into it" in minutes. Why? Recalls, customer audits, warranty claims. Why lot and serial both? Bulk materials move by lot; assemblies by unit. Why genealogy as data? Reconstructing from paper takes days.

## 2. Model
- `erp_lot` (org, item_id, lot_no, supplier_lot, mfg_date, expiry_date, received_receipt_line_id, status available|on_hold|rejected|expired|consumed|blocked, cert_file_ids, attributes jsonb (heat no, grade, test values))
- `erp_serial` (org, item_id, serial_no, lot_id null, status available|on_hold|rejected|consumed|shipped|installed|scrapped, location_id, current_holder, built_by_wo_id, warranty_from/to)
- `erp_genealogy` (parent_kind lot|serial, parent_id, child_kind, child_id, qty, wo_id, op_id, at) — consumption → output edges.
- `erp_hold` (target kind/id, reason, source ncr|inspection|recall|manual, placed_by/at, released_by/at).

## 3. Rules
- V1 tracked items must carry lot/serial on every ledger entry (enforced in posting engine).
- V2 serial unique per item per org; reuse forbidden after scrap.
- V3 `on_hold`, `rejected`, `expired` lots/serials cannot be issued, shipped, or consumed (hard guard; override only via F19 full-level with reason).
- V4 expiry: FEFO issue suggestion; near-expiry report; expired stock auto-moved to quarantine by nightly job (not scrapped automatically).
- V5 genealogy edges written by posting of production consumption/output (F34) and dispatch; no manual edits.
- V6 **forward trace** (lot → every product made, every customer shipped) and **backward trace** (serial → components → supplier lots → receipts → certificates) are single queries over genealogy; depth-limited recursive CTE with cycle guard.
- V7 recall action: select lot(s) → system lists affected stock on hand (place hold), WIP, finished goods, shipped customers (contact list), generates holds + notices (drafts) + NCR (F37).
- V8 hold ownership: serial on hold by NCR returns to available only when the NCR disposition clears it (setting "hold units on issue").

## 4. UI
Trace page: enter lot/serial → tree up and down with quantities and documents; "Recall simulation" button gives counts without placing holds. Serial passport (single page: history, test data, certificates, warranty).

## 5. Tests
Hold blocks issue; FEFO order; forward/backward trace golden graph; cycle guard; recall counts vs manual.
