# F52 — Projects, job costing and project billing

Key: `erp.extended.projects` · P3 · Depends on: F31, F23, F43, F42
Provenance: first-principles; Carbon docs (behaviour: project as a tree of elements; jobs, PO lines, bills, timesheets and material issues charge to a project/element; project ledger vs plan; billing lines by method Time & Materials / Cost-plus / Fixed price). US government cost-accounting (DCAA) parts are **out of scope**.

## 1. Purpose and 5 whys
Engineer-to-order and contract work needs cost and billing by project. Why a tree? Systems break into tasks and deliverables with their own budgets. Why a project ledger? Plan vs actual must come from real postings.

## 2. Model
`erp_project` (org, code, name, customer_id, owner, status draft|released|on_hold|completed|closed, start/end, budget_paise, cost_treatment capitalise|expense|billable, billing_method, contract_value, retention_bp, parent_id) · `erp_project_element` (project_id, parent_id, code, name, kind system|requirement|task|test|milestone, budget, percent_complete, assignee, planned dates) · `erp_project_ledger` (append-only: project, element, source_type, source_id, kind material|labour|machine|outside|expense|billing|wip_adjust, amount, qty, date) · `erp_timesheet` (user, project/element, date, hours, approved_by, state) · `erp_billing_plan` (project, milestone/percent/T&M/cost-plus lines, amount, due_on, status, invoice_id) · `erp_retention` (project, held, released).

## 3. Rules
V1 costs from WOs, POs, bills, issues, timesheets post to the project via dimension; V2 billing methods: **milestone/fixed** invoice on accepted milestone, **T&M** = approved hours × bill rate + materials × (1+handling%), **cost-plus** = cost × (1+fee%) with caps; V3 retention held as receivable-retention account; V4 percent-complete revenue recognition (Ind AS 115 over-time) with contract assets/liabilities journals (F42); V5 timesheet approval flow; V6 over-budget warn at 80/100%; V7 closing blocks while open WOs/POs exist unless closed short. F1 earned revenue = contract value × percent_complete; F2 WIP over/under billing = earned − billed.

## 4. Tests
T&M calculation; retention; POC revenue; budget alerts; timesheet approvals.
