# ERP design set — index

Working name: **ERP** (our own manufacturing ERP, India-first, Tally-bridged). Spec-driven: nothing is built until its feature file passes the design gate.

## Read in this order
1. [00 Method, licensing and provenance](00-method-licensing-and-provenance.md) — clean-room rules and the disclosure of what was seen
2. [01 Vision, scope, first principles](01-vision-scope-first-principles.md)
3. [02 Architecture](02-architecture.md) and [03 Data conventions](03-data-conventions.md)
4. [04 Compliance mapping](04-compliance-mapping.md)
5. [05 SRS](05-srs.md) · [06 FRS](06-frs.md) · [07 Data model overview](07-data-model-overview.md)
6. [90 Roadmap](90-roadmap-and-sequencing.md)

## Feature specs (one file each)
**Platform**: [F01 access](features/F01-tenancy-access-permissions.md) · [F02 numbering](features/F02-numbering-series.md) · [F03 custom fields & dimensions](features/F03-custom-fields-dimensions.md) · [F04 approvals](features/F04-approvals.md) · [F05 events & notifications](features/F05-events-automation-notifications.md) · [F06 documents, templates, import/export](features/F06-documents-templates-import-export.md) · [F07 audit](features/F07-audit-trail.md) · [F08 external links & portals](features/F08-external-links-portals.md) · [F09 search & assistant](features/F09-search-assistant.md)

**Master data**: [F10 items](features/F10-item-master.md) · [F11 parties](features/F11-parties.md) · [F12 BOM & routing](features/F12-bom-routing.md) · [F13 work centres](features/F13-work-centres-capacity.md) · [F14 configurator](features/F14-configurator.md) · [F15 engineering change](features/F15-engineering-change.md)

**Sales**: [F16 quotes](features/F16-enquiry-quote.md) · [F17 sales orders](features/F17-sales-order.md) · [F18 pricing](features/F18-pricing.md) · [F19 guard rules](features/F19-guard-rules.md) · [F20 dispatch & e-way](features/F20-dispatch-eway.md) · [F21 returns](features/F21-sales-returns.md)

**Purchase**: [F22 requisition & RFQ](features/F22-requisition-rfq.md) · [F23 PO & job work](features/F23-purchase-order-jobwork.md) · [F24 goods receipt](features/F24-goods-receipt.md) · [F25 supplier returns](features/F25-purchase-returns.md)

**Inventory**: [F26 stock ledger](features/F26-stock-ledger-locations.md) · [F27 transfers/adjustments/counts](features/F27-transfers-adjustments-counts.md) · [F28 traceability](features/F28-lot-serial-traceability.md) · [F29 picking/kanban/reorder](features/F29-picking-kanban-reorder.md)

**Production**: [F30 MRP](features/F30-planning-mrp.md) · [F31 work orders](features/F31-work-order.md) · [F32 scheduling](features/F32-scheduling.md) · [F33 shop floor](features/F33-shop-floor.md) · [F34 production record](features/F34-production-record.md) · [F35 procedures & batching](features/F35-procedures-batching-instructions.md)

**Quality & upkeep**: [F36 inspection](features/F36-inspection.md) · [F37 NCR/CAPA](features/F37-ncr-capa.md) · [F38 gauges](features/F38-gauges-calibration.md) · [F39 maintenance](features/F39-maintenance.md) · [F40 skills & training](features/F40-training-skills.md) · [F41 risk & controlled docs](features/F41-risk-register-documents.md)

**Finance**: [F42 chart/journals/posting engine](features/F42-chart-journals-posting-engine.md) · [F43 invoices & bills](features/F43-invoices-bills.md) · [F44 payments](features/F44-payments-settlement.md) · [F45 India tax](features/F45-india-tax-engine.md) · [F46 costing](features/F46-costing.md) · [F47 close & statements](features/F47-period-close-statements.md) · [F48 fixed assets](features/F48-fixed-assets.md) · [F49 multi-currency](features/F49-multi-currency.md) · [F50 multi-entity](features/F50-multi-company.md) · [F51 Tally bridge](features/F51-tally-bridge.md)

**Extended**: [F52 projects](features/F52-projects-billing.md) · [F53 service](features/F53-service-installed-base.md) · [F54 contracts](features/F54-contracts-recurring-billing.md) · [F55 rentals/leases](features/F55-rentals-leases.md)

## Status
Design draft 1 complete for all 55 features. Not yet done: wireframes and ER diagrams per feature (design gate H.1), test-id assignment, CA review of F45/F46/F54/F55, lawyer review of the method (00 §4), owner decision on the HRMS-first constraint and on Systems packaging (07 §6 D-1).
