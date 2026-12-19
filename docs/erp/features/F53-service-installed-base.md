# F53 — Service jobs, installed base and warranty

Key: `erp.extended.service` · P3 · Depends on: F20, F21, F31, F43
Provenance: first-principles; Carbon docs (behaviour: customer asset created per shipped serial with labour/parts warranty end dates; service job holds problem, coverage, technician time, parts and estimate; dispatch grid).

## 1. Purpose and 5 whys
Support sold machines for years and bill what's not covered. Why installed base? Every claim starts with "which unit, when shipped, covered?" Why separate labour/parts warranty? They differ in practice.

## 2. Model
`erp_customer_asset` (org, customer_id, item_id, serial_id, site_address, shipped_on, installed_on, warranty_labour_until, warranty_parts_until, amc_contract_id, status) · `erp_service_job` (number, customer_asset_id, origin rma|call|pm|manual, problem, priority, coverage warranty|amc|chargeable|goodwill, status new|scheduled|in_progress|waiting_parts|done|invoiced|closed, technician_ids, scheduled_at, site_visit bool, estimate_id, labour entries, parts used, charges, resolution, ncr_id) · `erp_service_visit` (job, tech, start, end, km, notes, signature, photos) · `erp_service_estimate` lines.

## 3. Rules
V1 asset auto-created on dispatch posting of serial-tracked items (F20 V8); V2 coverage decided from dates at job creation (editable with reason); V3 chargeable jobs create estimate → customer approval link (F08) → invoice (F43); V4 parts consumed from stores via issue to job; warranty cost journal to warranty expense; V5 repeat-fault detection per asset/model feeds NCR/ECN; V6 technician schedule uses skills (F40) and calendar; V7 AMC contracts bill via F54.

## 4. Tests
Coverage by date; auto-asset creation; estimate approval; warranty cost posting.
