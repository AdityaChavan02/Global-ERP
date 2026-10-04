# GlobalERP — Product Function Map (built + planned)

Companion to `MASTER-IMPLEMENTATION-PLAN.md` (see its §1.4–§1.6 and §4.1b). Created 2026-09-28.
**Built** rows are traced from the code (frontend navigation and routes, 45 backend endpoint groups,
9 scheduled jobs). **Planned** rows come from the plan and the research inventories in `~/Downloads/`
(see the plan's §0.8 depth-coverage map). Update this file whenever a function ships or is added.

Status: **Built** · **Partial** (works, known gap) · **Issue** (problem found in code) · **Planned** ·
**Candidate** (researched, not in the catalog). The last column is the first-principles check (§1.4):
what is actually true, and what makes it better or unique. "—" = nothing beyond doing it well.

Two facts: there is **no Accounting System in the code** (no ledger, journal, voucher or GST return);
Finance today = travel claims, invoice capture, project billing/collections. And the **ESI rule was
reversed** (on above ₹21,000, charged on basic); corrected 2026-09-28 to "applies at or below the
ceiling, charged on gross" in the backend, the frontend calculator and the test — to be confirmed by
the statutory reviewer (§6.2).

## 1. Core platform

| Function | Who | Status | First-principles check → better or unique |
|---|---|---|---|
| Log in / out, stay signed in | Everyone | Built | Deny by default (login was optional by default; fixed for chat and AI 2026-09-28) |
| Forgot password, reset code, set new password | Everyone | Built | WhatsApp OTP for staff without email |
| Force password reset, account-access log | System Admin | Built | — |
| Two-step login for admin/payroll; company single sign-on | Admin | Planned | — |
| Home / "My Work" (overdue first) | Everyone | Built | Becomes the Approvals & Exceptions Center |
| CEO Overview | CEO | Built | Decisions waiting, labour cost, compliance health — not charts |
| Inbox (categorised notifications, Issues tab) | Everyone | Built | Merge into one "needs a person" queue |
| Notifications with approve/reject from the notification | Everyone | Built | Add digest, quiet hours, priorities |
| Tasks (assignees, checklists, time tracking, comments) | Everyone | Built | Time feeds labour cost per department/project |
| Channels (team chat, DMs, read status) | Everyone | Built | Keep minimal; put effort into WhatsApp capture |
| Calendar, reminders with snooze, flags | Everyone | Built | Reminders generated from real deadlines |
| Audit log (per employee, CSV) | Everyone | Built | Make tamper-proof (append-only, hash chain) |
| AI Chat and Copilot panel | Everyone | Issue → fixed | Login required, outside AI off; next: only verified reports, never AI-written SQL |
| Global search | Everyone | Built | "Do it from search" |
| Personal settings; company settings (organization, departments) | Everyone / Admin | Built | Industry starter packs |
| File storage, emails, currency conversion | System | Built | WhatsApp as a channel |
| Data separation between companies | System | Issue | Designed, not switched on; `"default-org"` defaults; production guard added |
| Buying Systems separately; access modes (full/read-only/export-only) | Owner | Planned | — |
| One action engine behind screen/CLI/voice/automations | Everyone | Planned | Foundation for everything else |
| Command-line tool | Power users | Planned | — |
| Voice in English/Hindi/Marathi, reply in the same language | Everyone | Planned | Capture for people who don't type |
| Our own signup, trial, billing, dunning, suspension, offboarding, export | GlobalERP team | Planned | Needed to sell anything |
| Partner/referral programme | GlobalERP team | Planned | Device dealers, payroll consultants, later CAs |
| Support access with break-glass log visible to the customer | GlobalERP team | Planned | — |
| Setup wizard, importers (Tally/Excel/greytHR/Keka), sample data | New customer | Planned | First payroll preview in the first session |
| Notification system (channels, preferences, digests) | Everyone | Planned | — |
| Configuration layer (fields, forms, workflows, templates, permissions, reports) | Admin | Planned | §1.6 — make it their own without code |
| Automations and Routines | Admin | Planned | Reuses the action engine and its permissions |
| Capture Inbox (WhatsApp/photo/email/voice → draft record) | Everyone | Planned | Unique |
| Approvals & Exceptions Center | Managers | Planned | Unique across Systems |
| Month-end close checklist | Owner/HR/Finance | Planned | Where accomplishment lives |
| Site Box (offline on-site server that syncs) | Company | Planned | Unique vs cloud-only |
| AI agents and teams (review chain, cost caps, interrupt, live progress) | Everyone | Planned | — |
| Dynamic views; fixed live-activity view | Everyone | Planned | — |
| Grounded forecasts (leave, payroll cost, attrition) | Owner/HR | Planned | Method, confidence and track record always shown |
| In-app dashboards and reports | Everyone | Planned | — |
| Data protection (consent, access/deletion requests, retention, breach runbook) | Company | Planned | — |
| Backups, restore drills, speed budgets, error tracking, status page | System | Planned | Speed is a measured feature |
| Screens in Hindi/Marathi; accessibility | Everyone | Planned | — |

## 2. HRMS (current focus)

| Function | Who | Status | First-principles check → better or unique |
|---|---|---|---|
| Employee master: search, stats, add, edit, delete, export | HR | Built | — |
| Bulk import employees | HR | Built | Preview where each value lands before saving |
| Reveal masked personal data (logged); send login details | HR | Built | — |
| Grades, employment types, ID-document types, department approvers, change history, health insurance | HR | Planned | — |
| Recruitment roles; manager hiring and JD requests | HR, managers | Built | — |
| Job requisitions, openings from templates, referrals, source analytics | HR | Planned | — |
| Candidate pipeline, interview rounds, feedback by link, final approval | HR, interviewers | Built | Auto-schedule from calendars |
| Public application form; candidate portal | Candidates | Built | — |
| Offer letters; online acceptance | HR, candidate | Built | — |
| Employment agreement with CEO e-sign | HR, CEO | Built | Grow into general HR e-sign |
| Onboarding submissions and approval | HR | Built | — |
| ESI Form 1, EPF declaration, nomination forms (status, PDF) | Candidate, HR | Built | Chase missing forms automatically |
| Onboarding templates and activity checklists | HR | Planned | — |
| Login emailed on joining day | System | Built | Replace plain password with a one-time link |
| Missing-statutory-data alerts (daily) | HR | Built | Part of live compliance health |
| Salary structure (CTC breakup, versioned) | HR | Built (ESI fixed 2026-09-28) | Reviewer to confirm |
| Payslips: single, bulk, view, delete, email; my payslips | HR, employee | Partial | No payroll run yet |
| Payroll run with lifecycle, periods, salary-component library | HR | Planned | — |
| Payroll Review (change per person, with the reason) | HR, owner | Planned | Flagship |
| Continuous payroll (checked daily, ready any day) | HR | Planned | Unique |
| Additional salary, arrears, incentives, retention bonus, other income, corrections, salary hold | HR | Planned | — |
| Bulk structure assignment; payroll cost by cost centre | HR, finance | Planned | — |
| Dated statutory rules: PF, ESI, PT per state, LWF, bonus | HR | Planned | Rule change never alters a closed month |
| Tax declarations and proofs, slabs, TDS both regimes, Form 16/24Q data | Employee, HR | Planned | — |
| Benefit applications and claims | Employee, HR | Planned | — |
| Overtime types, slips, pay (from biometric punches) | HR | Planned | — |
| Gratuity rules and calculation | HR | Planned | Legally required |
| Statutory filing calendar with pre-filled packs | HR | Planned | Compliance Watch |
| Live compliance health | HR, owner | Planned | Unique |
| Leave: balance, apply, remind, approve, regularize; company overview | Everyone | Built | — |
| Comp-off requests, credits, expiry | Employee, HR | Built | — |
| Holidays; probation leave expiry; year-end settlement | HR, system | Built | — |
| Leave policies per grade, periods, allocations, blackout, encashment, ledger, control panel | HR | Planned | Pre-filled defaults |
| Web punch in/out; my attendance | Employee | Built | — |
| Attendance correction requests and approval | Employee, manager | Built | Draft automatically from missed punches |
| Attendance compliance view; company dashboard | HR | Built | — |
| Bulk attendance tool, daily work summary, earned-leave schedule | HR | Planned | — |
| Biometric devices: register, test, enroll, remap, reconcile, re-pull, device push | HR/Admin | Built | Strong edge |
| Device health check every 15 minutes | System | Built | Mark data gaps for payroll |
| Shifts, roster, contractors with rates and billing summary | HR | Built | — |
| Shift requests, shift locations, recurring schedules, bulk assignment, roster planning | HR, employee | Planned | — |
| Contract-worker compliance (contractor PF/ESI remittance, registers, licences) | HR | Planned | Likely unique edge |
| Labour cost per department (later per job) | Owner, finance | Planned | Unique cross-System |
| Reimbursements: submit, approver, approve, PDF | Employee, approver | Built | Receipt photo fills the form |
| Advance before expense; claim types; tax/account per line | Employee, finance | Planned | — |
| Travel claims | Employee, finance | Built | — |
| Employee documents; HR document library | HR, employee | Built | — |
| Company policies with acknowledgements, reminders, audit | HR, employee | Built | Seed of Compliance |
| Raise/assign/track issues | Employee, HR | Built | — |
| IT assets: issue, return, register, condition, photo, my assets, vendor assets | HR/Admin, employee | Built | Returns clear exit no-dues |
| Exit: cases, checklist, handover, no-dues, exit interview by link | HR, employee | Built | — |
| Full & final settlement | HR | Partial | Itemized statement + gratuity planned |
| Separation templates; promotions and transfers | HR | Planned | — |
| Performance: goals, KRAs, cycles/templates, self/manager/peer feedback | Everyone | Planned | Simple four-part cycle first |
| Skills and training records | HR | Planned | Via Learning |
| Policy configuration (rates/rules as settings) | HR | Built | Add effective dates |
| Birthday/anniversary notifications | Everyone | Built | — |
| HR dashboard; My HR dashboard | HR, employee | Built | Exceptions first |
| HR forecasts | HR, owner | Planned | — |

## 3. Architecture/Construction (PMG + Design)

| Function | Who | Status | First-principles check |
|---|---|---|---|
| Projects: create, edit, scope, my projects, per-user access | PMG | Partial | No project status field |
| Scrum board, premortems, who/what/when items | PMG | Built | — |
| Deliverables (weekly/30/90-day, deadlines, master list), weekly updates, delivery remarks | PMG, Delivery Head | Built | — |
| Billing and collection ledger per month | PMG, Finance | Partial | Ledger only |
| AI analysis of project files | PMG | Built | Outside AI, off by default |
| Design projects; drawing register with revisions | Design | Partial | No superseded/as-built/approval |
| Design inspections and materials; Mechanical dashboard; PMG vendor master | Design, PMG | Built | — |
| Pre-project pipeline (enquiry, proposal, contract, advance) | PMG, owner | Planned | — |
| Project templates; timesheets feeding billing and costing | PMG | Planned | — |
| BOQ; running bills with retention, TDS, GST | PMG, Finance | Planned | — |
| Daily progress reports and RFIs | Site, PMG | Planned | Capture from WhatsApp |
| Change orders | PMG, Design | Planned | — |
| Closeout: punch list, O&M, warranty, occupancy/handover certificates, DLP, retention release | PMG | Planned | — |

## 4. Procurement

| Function | Who | Status | First-principles check |
|---|---|---|---|
| Vendor self-registration by link, drafts | Vendor | Built | — |
| GST number check | Vendor, Procurement | Built | — |
| Approve, reject, re-approve, blacklist, correction, resend, expire links | Procurement | Built | Strong, audited |
| Vendor master edit; audit logs | Procurement | Built | — |
| Material requests (indents) | Any department | Planned | — |
| Request and compare supplier quotations | Procurement | Planned | — |
| Purchase orders; goods receipt with quality check | Procurement, stores | Planned | — |
| Landed cost | Procurement, finance | Planned | — |
| Supplier scorecard; approved suppliers and lead times per item; item prices; customs tariff codes | Procurement | Planned | — |
| Three-way match (order, receipt, bill) | Finance | Planned | Needs Accounting |

## 5. Export/Logistics

| Function | Who | Status | First-principles check |
|---|---|---|---|
| Export vendor registration by link; review, revisions | Export team, vendors | Built | — |
| One inquiry to many vendors across 7 services | Export team | Built | Ahead of every product researched |
| Vendor quotes; approve/reject; archive and compare; vendor's own submissions | Export team, vendors | Built | — |
| Booking and documents (invoice, packing list, shipping bill, BL/AWB) | Export team | Planned | — |
| Customs clearance workflow incl. factory-stuffing permission | Export team | Planned | Unmodelled anywhere |
| Tracking milestones; carrier master; tracking numbers | Export team | Planned | — |
| Delivery and proof of delivery; warehouse receipts | Export team | Planned | — |
| Freight invoice reconciliation vs awarded quote; payment | Export team, finance | Planned | — |

## 6. Finance (built) and Accounting (planned)

| Function | Who | Status | First-principles check |
|---|---|---|---|
| Travel claims; finance analytics | Finance | Built | — |
| Invoice upload → AI reads fields → confirm | Finance | Built | Outside AI off by default; move to own model |
| Project billing and collections screens | Finance | Built | — |
| Chart of accounts (with import), ledger, journals and templates, fiscal years, periods | Accountant | Planned | — |
| Cost centres, allocations, custom tags on entries | Accountant | Planned | — |
| Sales and purchase invoices; opening-balance tool | Accountant | Planned | — |
| Payment entries, requests, orders, advances | Accountant | Planned | — |
| Payment reconciliation with separate undo | Accountant | Planned | — |
| Banks, statement import (CSV/MT940/PDF), matching rules, reconciliation, cheque printing, bank guarantees | Accountant | Planned | — |
| Tax templates; TDS categories and rates | Accountant | Planned | — |
| GST returns, reconciliation as a running ledger, e-invoice, e-way bill checks, vendor filing status before claiming credit | Accountant | Planned | Beats one-off reports |
| Cash-limit and TDS warnings at entry | Accountant | Planned | — |
| Budgets per cost centre/account | Owner, finance | Planned | — |
| Payment terms and schedules | Accountant | Planned | — |
| Period close, deferred revenue/expense, FX revaluation, report templates | Accountant | Planned | — |
| Statements of account | Accountant | Planned | — |
| Share register | Owner | Planned | — |
| Ledger health tools | Accountant | Planned | Once volume exists |
| Fixed assets: register, categories, locations, movements, capitalisation | Finance | Planned | — |
| Two depreciation books (Companies Act + IT Act), multi-shift | Finance | Planned | Clear market gap |
| Asset maintenance and repairs | Finance, maintenance | Planned | — |
| Form 3CD working paper; ITR-format statements | Accountant, CA | Planned | Whitespace |
| One-click CA pack; CA login across clients | Owner, CA | Planned | — |
| Document-request chasing | CA, owner | Planned | CA's biggest pain |
| Related-party register, capital-gains paper, audit-ready trail | CA | Planned | — |
| Payroll posts to the ledger automatically | System | Planned | Rewards buying both |

## 7. Billing and Collections

| Function | Who | Status | First-principles check |
|---|---|---|---|
| Invoicing, recurring/subscription billing, plans | Finance | Planned | — |
| Overdue reminders, dunning, invoice discounting | Finance | Planned | — |
| Online payment links | Customer, finance | Planned | — |
| Receivables ageing, follow-ups, payment plans | Finance | Planned | WhatsApp/email follow-up |

## 8. Sales and Inventory (shared by Manufacturing, Trading, Retail, F&B)

| Function | Who | Status | First-principles check |
|---|---|---|---|
| Customers, industries, customer-specific items, sales partners | Sales | Planned | — |
| Quotations, sales orders, proforma invoices, bundles, installation notes, SMS | Sales | Planned | — |
| Items, variants, attributes, units and conversions | Stores | Planned | — |
| Warehouses, put-away rules | Stores | Planned | — |
| Serial and batch tracking (one mechanism) | Stores | Planned | — |
| Stock movements, reservation, counts and reconciliation | Stores | Planned | Offline and batch entry |
| One shared stock ledger and valuation engine | System | Planned | — |
| Pick lists, packing slips, delivery notes, trips, shipments | Stores, dispatch | Planned | — |
| Price lists, pricing rules, promotions, coupons, loyalty | Sales | Planned | — |
| Reorder alerts and supplier suggestions | Stores | Planned | Explainable formula |

## 9. Manufacturing (paused)

| Function | Who | Status | First-principles check |
|---|---|---|---|
| Item master | Planner | Planned (specified) | — |
| BOM (multi-level builder), routings, operations, cost updates | Planner | Planned | Lock versions |
| Order intake; blanket orders | Sales, planner | Planned | — |
| Production plans, MPS, sales forecast | Planner | Planned | — |
| Work orders | Planner, operator | Planned (specified) | Part-complete, short-close, rework |
| Job cards with time logs; downtime with reasons | Operator | Planned | Tolerate poor connectivity |
| Workstations, plant floor | Planner | Planned | — |
| Machine and tooling master with tool life | Maintenance | Planned | Unmatched in research |
| Preventive and breakdown maintenance | Maintenance | Planned | — |
| Capacity-based scheduling | Planner | Planned | — |
| CAD/CAM library | Engineering | Planned | — |
| Engineering change / drawing revision control | Engineering | Planned | — |
| Quality inspection, first article, NCR, CAPA | QC | Planned | Tally wedge |
| Quality goals, reviews, meetings, procedures | QC | Planned | — |
| Heat-number traceability; certificate of conformance | QC | Planned | — |
| Subcontracting out and in | Planner | Planned | — |
| Job costing | Owner | Planned | Joins HRMS labour cost |
| Dispatch, e-way bill, sales invoice | Dispatch | Planned | — |

## 10. AI and Hardware

| Function | Who | Status | First-principles check |
|---|---|---|---|
| Biometric devices | HR | Built | — |
| Device registry and one secure ingestion path | Admin | Planned | Signed identity, anti-replay |
| Machine sensors (MTConnect/Modbus) | Maintenance | Planned | — |
| Predictive maintenance | Maintenance | Planned | — |
| Camera counting; camera QC (human confirms) | Production, QC | Planned | Self-hosted |

## 11. CRM

| Function | Who | Status | First-principles check |
|---|---|---|---|
| Leads, sources, statuses | Sales | Planned | — |
| Deal pipeline (custom stages mapped to fixed types), lost reasons | Sales | Planned | — |
| Products and line items | Sales | Planned | — |
| Organizations, contacts, industries | Sales | Planned | One shared person record (open decision) |
| Calls, tasks, notes, notifications, timeline | Sales | Planned | Auto-log WhatsApp and calls |
| SLA/response times with working hours | Sales lead | Planned | — |
| Territories, sales hierarchy | Sales lead | Planned | — |
| Telephony (Exotel/Twilio) | Sales | Planned | — |
| Website enrichment; Facebook lead-ads sync | Sales, marketing | Planned | — |
| Custom layouts, dashboards, invitations | Admin | Planned | — |
| Won deal → quotation/customer in Accounting | System | Planned | Unique via native link |

## 12. Learning

| Function | Who | Status | First-principles check |
|---|---|---|---|
| Courses, chapters, lessons, programs, categories, mentors | Trainer | Planned | — |
| Quizzes, assignments, programming exercises, evaluators, anti-cheating log | Trainer, learner | Planned | — |
| Certificates, badges | Learner | Planned | — |
| Batches, timetables, live classes with attendance | Trainer | Planned | — |
| Enrollment, progress, video watch-time, interest | Learner | Planned | — |
| Reviews, lesson notes | Learner | Planned | — |
| Payments and coupons (external learners) | Learner | Planned | — |
| Career profile, job board | Learner | Planned | — |
| Mandatory training tied to role, compliance and machine access | HR, supervisor | Planned | Unique |

## 13. Compliance

| Function | Who | Status | First-principles check |
|---|---|---|---|
| Policy acknowledgement (inside HRMS) | HR, employee | Built | — |
| Frameworks, controls, policies | Owner | Planned | — |
| Recurring attestations | Employee | Planned | — |
| Evidence collected from other Systems | System | Planned | — |
| Audits, risk register | Owner | Planned | — |

## 14. Helpdesk and AI support agent

| Function | Who | Status | First-principles check |
|---|---|---|---|
| Tickets, lifecycle, SLA, assignment | Support | Planned | — |
| Knowledge sources | Support | Planned | — |
| AI agent answers and acts via the action engine | Customer | Planned | Moat = customer's ERP context |
| Pre-written answers; escalation with reason | Support | Planned | — |

## 15. F&B / Restaurant

| Function | Who | Status | First-principles check |
|---|---|---|---|
| Aggregator payout reconciliation (POS + settlement files → matched/unmatched/disputes) | Owner, accountant | Planned | Proven entry point |
| Menu items with GST; recipes consuming ingredients | Owner | Planned | — |
| Ingredient stock, wastage log, counts with variance | Kitchen, stores | Planned | — |
| Orders, tables, kitchen tickets, payments | Staff | Planned | Integrate with existing POS first |
| Indents (reuses Procurement) | Kitchen | Planned | — |
| Staff shifts (reuses HRMS roster and biometric) | Manager | Planned | — |

## 16. Candidates (researched, not in the catalog)

| System | Main functions researched | Why not yet |
|---|---|---|
| Lending | Products, co-lending, applications, credit decisions, loan accounts, disbursement, repayment, interest, collateral, NPA | No client need |
| Healthcare clinic | Patients, visits, orders, results, prescriptions, pharmacy, insurance/TPA, follow-ups | Safety-critical; dossier only |
| Website, eCommerce, Email marketing | Page builder, shop, campaigns | No demand yet |
| Planning | Shift/resource planning | Overlaps HRMS rosters |
| Field service | Technician jobs and visits | Expensive |
| Documents, Knowledge base, e-signature | Files, wiki, signing | e-sign starts inside HRMS |
| Fleet, Trading, Retail | Vehicles/drivers; trading and retail sales | On Sales & Inventory when demand appears |
