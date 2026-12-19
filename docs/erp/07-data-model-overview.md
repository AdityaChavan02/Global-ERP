# ERP — Data model overview

Our names, our design. Detailed columns are in each feature file; this page shows the whole picture and the cross-module contracts.

## 1. Domains and owners
| Domain | Core tables | Owner module |
|---|---|---|
| Tenancy/access | erp_site, erp_role*, erp_user_*, erp_api_key, erp_access_log | platform |
| Platform | erp_numbering_*, erp_custom_field, erp_dimension*, erp_approval_*, erp_event_outbox, erp_webhook*, erp_automation*, erp_notification*, erp_file*, erp_doc_template, erp_import_job, erp_audit_entry, erp_share_link, erp_search_doc, erp_guard_* | platform |
| Master | erp_item*, erp_unit, erp_party*, erp_recipe*, erp_routing_op, erp_process, erp_work_centre*, erp_calendar*, erp_config_*, erp_ecn*, erp_supersession | master |
| Sales | erp_enquiry, erp_quote*, erp_sales_order*, erp_price_list*, erp_price_rule, erp_dispatch*, erp_return_* | sales |
| Purchase | erp_requisition*, erp_rfq*, erp_supplier_quote*, erp_purchase_order*, erp_receipt*, erp_job_work_challan, erp_supplier_return* | purchase |
| Inventory | erp_location, erp_stock_ledger, erp_stock_balance, erp_cost_layer, erp_reservation, erp_stock_transfer, erp_stock_adjustment, erp_count_*, erp_lot, erp_serial, erp_genealogy, erp_hold, erp_pick_list*, erp_kanban, erp_reorder_policy | inventory |
| Production | erp_plan_*, erp_planned_order, erp_forecast, erp_work_order*, erp_wo_*, erp_schedule_*, erp_station, erp_prod_record, erp_scrap_entry, erp_procedure*, erp_op_batch* | production |
| Quality/upkeep | erp_inspection_*, erp_ncr*, erp_gauge*, erp_calibration, erp_equipment, erp_pm_schedule, erp_maint_dispatch, erp_skill, erp_training_*, erp_risk, erp_qdoc | quality/maintenance |
| Finance | erp_account, erp_journal*, erp_posting_profile, erp_default_account, erp_period, erp_close_*, erp_sales_invoice*, erp_purchase_bill*, erp_payment, erp_note, erp_settlement, erp_bank_*, erp_tax_*, erp_einvoice, erp_eway_bill, erp_tds_*, erp_fixed_asset*, erp_fx_rate, erp_legal_entity | finance |
| Integrations | erp_tally_map, erp_tally_diff, existing erp_tally_record/outbox/agent tables | integrations |
| Extended | erp_project*, erp_customer_asset, erp_service_job, erp_contract*, erp_rental_*, erp_lease | extended |

## 2. Core relationships (ER sketch)
```
organization 1─* legal_entity 1─* site 1─* location
party ─┬─< sales_order ─< sales_order_line >─ item
       ├─< purchase_order ─< po_line >─ item
       └─< invoice/bill ─< lines
item 1─* recipe(version) 1─* recipe_line >─ item ; recipe 1─* routing_op >─ work_centre
sales_order_line ─pegs→ work_order ─< wo_material, wo_operation ─< wo_event
work_order ─produces→ stock_ledger(production_in) ; wo_material ─consumes→ stock_ledger(consumption)
receipt_line ─creates→ lot/serial + stock_ledger(receipt) + inspection_lot → ncr
dispatch_line ─issues→ stock_ledger(sale) + genealogy ; dispatch ─> invoice (F43)
every posting ─writes→ journal + journal_line (+ tax_ledger, stock_ledger, wip_ledger) via posting engine
payment ─< settlement >─ invoice|bill|note
```

## 3. Cross-module contracts (who may write what)
- Only the **posting engine** writes `erp_journal*`, `erp_stock_ledger`, `erp_tax_ledger`, `erp_wip_ledger`, `erp_cost_layer`, `erp_settlement` (live).
- Document modules write their own headers/lines and call `post()`.
- Planning writes only plan_* tables and **creates drafts** through other modules' service interfaces.
- Floor app writes events only (`erp_wo_event`, inspection readings, NCR drafts).
- Audit trigger writes `erp_audit_entry` for all covered tables.

## 4. Volumes and partitioning
Partition by month: `erp_stock_ledger`, `erp_journal_line`, `erp_audit_entry`, `erp_wo_event`, `erp_tax_ledger`. Everything else unpartitioned with `(organization_id, …)` composite indexes. Archival to cold storage after retention-1y.

## 5. Naming compatibility with existing product
Existing `erp_tally_*` tables and `erp_modules` access remain as is. New tables use the same `erp_` prefix; HRMS tables are unaffected. Migrations follow 03 §10.

## 6. Open design questions (to resolve at the design gate)
1. D-1 Sellable Systems split (single "ERP" vs Manufacturing/Accounting/Procurement/Sales).
2. D-2 Whether Postgres native partitioning or timescale-like extension (prefer native).
3. D-3 GSP vendor choice and cost model for e-invoice/e-way (adapter abstracts).
4. D-4 Barcode/QR standard for lots (GS1-128 vs internal).
5. D-5 PDF engine (headless browser vs library) — licence check required.
