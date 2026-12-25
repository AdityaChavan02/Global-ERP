# GlobalERP — Master Implementation Plan
**Status:** Living document. This is the governing plan for the product going forward — **the mandatory first read for any architecture or planning work on this project, every time, without exception** (see the project-root `CLAUDE.md`, which enforces this).
**Supersedes-in-spirit, does not delete:** `PRD.md`, `SRS.md`, `FRS.md`, `ARCHITECTURE.md` etc. in this folder document the *original single-tenant build* this codebase started from (built for one architecture/construction firm client), frozen as of the private-fork split (see `IMPLEMENTATION_PROMPT.md` at repo root). They remain useful as historical reference and as a working example of the existing HRMS/PMG UI, but they describe a single-tenant product built for one company. All identifying references to that original client are being removed from the codebase and documentation as a standing rule (see Section 0.3) — this product has no client name baked into it anywhere. This document describes the **go-forward product**: a modular, multi-tenant SaaS ERP, sold **System-by-System** (revised 2026-09-21 — see below), controllable by CLI and voice, starting from the same codebase.
**Created:** 2026-09-18 · **Last revised:** 2026-09-28 — added the one-page "Start here", the product principle *deep inside, simple outside* (§1.3), the HRMS journey roadmap (§4.1b), the as-built register (§9a); applied the Opus Pass-2 audit (code-verified) including the real deployment topology, tenant-isolation status, licence corrections and Track A = tenant #1; moved the research journal to `RESEARCH-LOG.md`. Earlier (2026-09-24): applied the merged 7-auditor plan audit (§0.6; new §0.4a, §0.7, §1.2, §2.16–§2.19; stale-decision corrections throughout; Next step rewritten to HRMS-only). Earlier (2026-09-21): superseded the two-level Module Catalog with a **Systems-only entitlement model** (§1.1, §2.2): every System is sold whole, sub-modules inside a System are an internal engineering concern, never separately licensed — a deliberate simplification after the granular à la carte model proved confusing to price and sell. Replaced the Gemini Live-only voice plan with a **self-hosted-first voice architecture** (§2.5) — no tenant data leaves the org's own infrastructure by default. Added tenant isolation tiers and cross-System peer-sync (§2.3a, §2.3b). Confirmed **current build focus is HRMS only, end-to-end, as a complete POC** (§0.4) — Manufacturing/ARC Enterprises (§4.2, §5A) is real, scoped work, explicitly paused, not cancelled, until HRMS is proven complete. (Previous revision, 2026-09-19: two-level Module Catalog — hundreds of Module Systems, thousands of Sub-Modules; AI Agents & Teams architecture adapted from Colossal's already-validated agentic-team plan; honest H.1 diagram-gate compliance status.)

**Architecture review artifact (Gate 0 — read this first):** [GlobalERP Architecture Map](https://claude.ai/artifact/2AedhqZxsBQtHB59TxPHAt) — whole-system ER diagram, request-flow diagram, module map, and the design-tool decisions from Section 2.6/2.7 below, rendered visually. Walk through this before reading the rest of this document.

## Start here — the plan on one page (plain language, 2026-09-28)

**What we are building.** One system that runs a company's people, money and operations, sold in
complete pieces ("Systems": HRMS, Accounting, Manufacturing…). You buy a whole System, never half of
one. Every action can be done by clicking, typing a command, or speaking — in English, Hindi or
Marathi — and the system answers in the language you used.

**The one product rule (§1.3): deep inside, simple outside.** The software carries the complexity —
statutory rules, calculations, cross-checks, reminders — so the person using it doesn't. A user
should see only what needs their attention, understand every number with one click, and finish the
main job in fewer steps than their current paper/WhatsApp/Excel way. If a feature adds depth but
also adds steps or settings for the user, it is not done yet.

**What we are doing right now.** Only HRMS, built end to end, for Indian manufacturers, EPC firms
and service companies with 50–500 people who use biometric attendance, contract workers and
statutory payroll (§1.2.6). The first customer is your father's company, running on this same
codebase as the first tenant — not a separate copy (§0.4). Everything else is paused, not
cancelled.

**The flagship moment.** Payroll day: the system has already checked attendance, leave, contractor
compliance and statutory deductions, shows exactly what changed from last month and why, and the
user approves with confidence. That trust — not animations or points — is the "premium feel" (§2.19).

**Decisions already taken for you (defaults — change any time, nothing here blocks building):**
| Question | Default taken | Why, in one line |
|---|---|---|
| Who do we sell to first? | Indian manufacturers/EPC/services, 50–500 people | Where our biometric, contract-worker and statutory work is already strongest |
| Prices? | Not set yet. Rule: per-employee price at or slightly below greytHR/Keka, set after the India HR price research (§7 item 13) | We must see the real Indian prices first |
| Discount for buying more Systems? | 2nd System 20% off, 3rd and more 30% off (hypothesis) | Buying more should always feel rewarding |
| Payment gateway for our own billing? | Razorpay | India-first: INR, UPI, recurring mandates, GST invoices |
| Automation engine? | Our own (§2.15); Activepieces only as optional connectors to outside apps | One engine, one set of permissions |
| Lawyer? | Yes, once — before the first paying outside customer, not now | Needed for data-protection terms and payroll liability, not for building |
| Servers? | Today: self-hosted on your own machine/server (Docker). For the SaaS later: one Indian cloud region with the app and database together | Speed and data staying in India |

**The only thing we need from you:** write down 5 businesses you (or your father) know that fit the
first-customer profile above. Just names — we will prepare the conversation.

**What makes us different, atom by atom:** §1.4 lists the assumptions every ERP makes, what is
actually true, and what we do instead; §1.5 lists the seven capabilities that follow from it; §1.6 makes the whole product configurable so
each customer can make it their own without code; §2.20
sets the speed, data-correctness and code-simplicity rules — a unique product that is slow or puts
data in the wrong place still loses.

**Next build steps:** switch on real data isolation between companies (§2.3a), the speed fixes in
§2.20, then the Payroll Run foundation and Payroll Review screen (§4.1b), then contractor compliance.

---

## 0. What this document is, and how it's meant to be used

This is not a spec you read once. It is the **spine** every future feature build attaches to. The working rule is:

> **One feature at a time.** Pick the next feature off the roadmap in Section 4 (for HRMS: §4.1b). Write its full atomic spec using the template in Section 3.1. Build it. Secure it. Test it. Deploy it. Check it off. Only then move to the next feature.

Nothing ships as "mostly done." A feature is done when every checklist in its spec — data model, validation, security, tests, deployment — is checked, not when the happy path works in dev.

### 0.1 Where this came from

You ran an extensive research program (found in `~/Downloads/`) using a series of increasingly rigorous "master prompts" fed to Gemini, reverse-engineering Frappe HR/ERPNext/CRM/Lending down to the atomic level — DocType fields, validation predicates, exact queries, job schedules, UI component behavior — with the explicit goal of extracting a build-ready spec for a competing product. That effort got through:

- **Phase 0** (repo/commit acquisition, doc discovery) — done for Frappe HR, CRM, Lending, ERPNext, Framework.
- **Phase 1** (complete Frappe HR feature inventory) — done: **143 DocTypes**, 15 functional module codes (`SET`, `ORG`, `SFT`, `ATT`, `LEV`, `REC`, `TRN`, `LIF`, `PER`, `EXP`, `TRV`, `OVT`, `TAX`, `PAY`, `GRA`).
- **Phase 1A/1B** (architecture study, ADRs, UI structural pass, relationship map) — done for Frappe HR as a whole.
- **Phase 2** (one feature at full atomic depth) — done for exactly **one** feature: Shift Type (`HR-SFT-STY`), fully source-closed, ~1400 lines of spec.

That is the honest state: one fully-specified feature, after enormous effort, because the template (`gemini-master-prompt-*-v6-final.md`) asks for extreme depth per feature — 20 subsections, evidence labels, relation records, UI component records, an implementation task table. It is the right *rigor level*, but it was pointed at the wrong target: reverse-engineering someone else's Python/MariaDB framework so you could port it, rather than specifying **your own** product on **your own** stack.

This document keeps the rigor and redirects it: instead of "what does Frappe's `shift_type.py` do," the question becomes "what does GlobalERP's Work Order feature do, end to end, on the stack you already have."

### 0.2 What already exists and is reusable right now

Your actual codebase (`Frontend/` React+Vite+TS, `rag_backend/` Node+Prisma+Postgres) already has a working HRMS with attendance, leave, employee master, and a PMG (Project Management Group) cluster for the architecture-firm workflow. The Frappe HR inventory in Section 6 is your checklist of what a *complete* HR module looks like — cross it against what you've already built, module by module, rather than re-deriving it from scratch. Do not rebuild what you already have; use the inventory to find gaps.

### 0.3 Design-first execution model (supersedes the simple "one feature at a time" framing above)

Information gathering and even a written spec are not enough before code gets written. The actual rule, revised 2026-09-18:

> **Nothing gets implemented until it has been drawn, and the drawing has been reviewed.**

This runs in two passes, not one:

**Pass 1 — Architecture freeze (whole system, done once, before any feature spec goes deep).** A single ER diagram and a single request-flow diagram covering every entity and every module (Core, Manufacturing, AI & Hardware) together — see the [Architecture Map artifact](https://claude.ai/artifact/2AedhqZxsBQtHB59TxPHAt) linked at the top of this document and Section 2.6. This is "figure out the architecture completely to the smallest bit" happening once, at the system level, so later per-feature work isn't inventing entities that collide with each other. This pass must be reviewed and explicitly approved before Pass 2 starts on any feature.

**Pass 2 — Per-feature design gate (repeated for every feature in Section 5).** Before a feature's Section 3.1 template reaches subsection M (Implementation task breakdown), it must produce and get sign-off on:
- an **ER diagram** for that feature's tables (Mermaid, in the feature's own spec file)
- a **flow diagram** for its process (Mermaid — this already exists as prose in subsection C; the diagram is the same content, visual)
- a **UI wireframe** in Penpot showing actual screen layout and button placement — not described in prose, drawn

Only after all three exist and are reviewed does subsection M's task list get executed. See Section 2.7 for which tool does which job and why.

This means the per-feature template in Section 3.1 gains a new subsection between H (UI specification) and J (Security checklist): **H.1 — Design gate artifacts (ER diagram, flow diagram, Penpot wireframe link, reviewer sign-off date)**. No feature is "ready to build" without it filled in.

### 0.4 Two tracks — read this before picking any next action

Everything in this conversation ladders up to exactly two goals, and they should not be treated as one queue:

- **Track A — Get your father's company running.** **Decided 2026-09-28 (Opus Pass-2 audit F03): Track A is tenant #1 of this same codebase — not a separate fork.** Its deployment is simply the first production environment, so every HRMS improvement and every security fix reaches it automatically, and it is the real customer the HRMS POC is proven on (§0.4a). Urgent, real, blocking nothing else. Uses the *current, already-working, de-branded* codebase as-is. Needs almost none of the architecture below — it needs the branding cleanup (done, see Section 8), a company-identity decision, and a hosting decision for that one instance. Status and open items: **Section 9**.
- **Track B — The GlobalERP SaaS rebuild.** Everything else in this document: Systems-only entitlements, the Action Registry, voice/CLI control, the Manufacturing/AI-Hardware roadmap. Not urgent in the sense that no real business is waiting on it today. This is the roadmap.

**Working rule going forward (added 2026-09-18 after explicit feedback):** before starting nontrivial research or execution, name which track it serves. If it doesn't visibly serve either, say so before doing it rather than after. Track A does not need Track B's open architecture questions resolved to ship — don't let Track B research block Track A action.

**Track B current build focus, confirmed 2026-09-21 — read this before starting any Track B feature work:**

> **HRMS only, end to end, as a complete proof of concept, before any other System.** Manufacturing (ARC Enterprises' pack, §4.2/§5A), CRM, Billing, Collections, and every other System in §1.1's catalog are real, and stay in the roadmap — they are **paused, not cancelled or deprioritized in importance**. The reasoning: build one System completely, correctly, against the architecture decided in §1–2 (Systems-only entitlements, the Action Registry, self-hosted voice, tenant isolation tiers, cross-System sync) — proving the pattern once, on the System with the most existing code and the deepest product knowledge — before repeating it for every other System. A second and third System should each get *faster* to build because the pattern is proven, not slower because it's being invented per System. Do not start Manufacturing/§5A implementation work under this plan until HRMS is complete end-to-end; the existing Manufacturing spec work is preserved as-is for when that resumes, not discarded.

#### 0.4a HRMS POC exit criteria, build order and pacing (added 2026-09-24, merged audit — the definition of "done" §0.4 lacked)

**The POC is complete when all of these hold:** (1) every §6.1 gap row is closed or explicitly deferred with a written reason; (2) the India statutory acceptance gate (§6.2) passes; (3) tenant-isolation negative tests pass on Tier 1 and a Tier-2 prototype exists (§2.3a); (4) HRMS Actions are registered with full contracts (§2.2.1a) and reachable from UI and CLI, with voice in scope only for a small named command set; (5) a backup/restore drill has passed and MFA is on for admin/payroll roles (§2.16); (6) the minimum platform operations exist — signup, entitlement grant, billing, offboarding export (§2.17); (7) one real tenant (Track A) has run at least two consecutive payroll cycles on it; (8) **user outcome:** a monthly payroll is closed within a target time the design partner sets (hours, not days), with zero manual corrections after approval, for two cycles; (9) **simplicity:** every HRMS journey in §4.1b passes the §1.3 simplicity check.

**Build order (dependency-driven — detailed as journeys in §4.1b):** tenant isolation switched on (§2.3a) → Payroll Run foundation (batch run with its own lifecycle, salary-component library) + Payroll Review screen (§2.19) → contract-workforce compliance (§6.2) → TAX/OVT/GRA on top of the run → LEV policy/encashment/blackout → PER (BambooHR-shaped, §0.5a) → LIF/EXP/ORG gaps → SFT/ATT extras. `TRN` is closed by the separate Learning System and is not a POC blocker.

**Pacing:** publish a completion estimate = remaining features × the observed per-feature time of the first two features actually built, and revise it monthly. Spec rigor is tiered: the full §3.1 A–M gate for architecturally novel features (Payroll Run, the Action contract, the tenant resolver); a lightweight gate (ER + flow, wireframe only for new screens, short A–M) for well-understood CRUD gap-fill items from §6.1. (§0.1 records that one fully specified feature took "enormous effort"; the plan must not assume later Systems get faster without a mechanism that changes cost per feature.)

**Business gate:** before any System beyond HRMS becomes build-intent: at least 5 real prospect conversations, **and** at least 2 paid pilots or signed letters of intent at a stated INR price (§1.2.6). Track A also pays a stated (even nominal) design-partner price, so its use proves willingness to pay, not just usage.

### 0.5 Research program (summary — full record moved to `RESEARCH-LOG.md`, 2026-09-28)

The four research waves — ERPNext/Frappe inventories (§0.5), Odoo/Lending/Gameplan/proprietary
(§0.5a), full ERPNext + Zoho + cross-cutting capabilities (§0.5b), and the niche-vertical landscape +
atomic SOP process maps (§0.5c) — are complete and now live in `docs/official/RESEARCH-LOG.md` under
the same section numbers. What matters for building is already carried into this plan: the §0.7
decision ledger, the System catalog (§1.1), the business model (§1.2), and the architecture rules
(§2). Research files remain in `~/Downloads/`. Research, not implementation, may continue in
parallel with HRMS; implementation of any other System waits for HRMS (§0.4).

### 0.6 Plan audit wave (launched 2026-09-23) — auditing the plan itself, not a System

**Distinct in kind from every wave above**: §0.5/§0.5a/§0.5b/§0.5c all research *what to build*.
This wave audits *the plan itself* — faults, gaps, internal inconsistencies, automation
opportunities, and whether the "premium feel"/positive-reinforcement ambition (§0.5b) is actually
covered end to end — using the same multi-lens adversarial method the plan's own §2.12 (research
protocol) and §2.13 (Council pattern) describe, pointed at this document for the first time.

- **Reusable external-audit prompt** → `~/Downloads/GLOBALERP-EXTERNAL-AUDIT-PROMPT.md` — a
  fixed-format prompt designed to be run, unmodified, against multiple external AIs (ChatGPT,
  Gemini, Grok, a second Claude session, etc.) so their reports can be merged mechanically rather
  than read as unrelated essays. Five adversarial lenses (skeptical CTO, compliance officer,
  premium-feel UX lead, a rival PM trying to kill the pitch, a day-to-day operator) plus a fixed
  findings-table output format.
- **First pass (self-audit) — Complete** → `~/Downloads/GLOBALERP-PLAN-AUDIT-Claude-Pass1.md`. 18
  findings, most severe first. Headline results, already folded into this document at their
  relevant sections (§2.1, §2.9, §7, §9): a critical stale-reference bug (Gemini Live still marked
  "adopted default" in two places after §2.5's own reversal — now fixed); no plan anywhere for how
  GlobalERP itself signs up/bills/offboards a tenant, distinct from the Billing/Collections Systems
  sold *to* customers (§7 item 10); an unresolved ambiguity between Activepieces (§2.9) and §2.15's
  own bespoke Automation model (§7 item 8); a real, lint-enforced design system
  (`docs/DESIGN-SYSTEM.md`) that already exists in the codebase and was never referenced anywhere
  in this plan (§7 item 12); no MFA/SSO/backup-DR posture anywhere (§7 item 11); and the observation
  that HRMS's competitive research so far is entirely Western (Zoho/BambooHR/Workday/Gusto) with no
  pass yet against Keka/greytHR/Darwinbox — the buyer's actual first India comparison set (§7 item
  13). Full findings, including a USP-defensibility stress-test per System and a premium-feel
  coverage table per UI surface, are in the linked file.
- **Six external audits — Complete, merged 2026-09-24** → `~/Downloads/GLOBALERP-PLAN-AUDIT-MERGED.md` (GLM-5.3, GPT-5.6 Luna, Kimi, "Grok", Qwen, Gemini 2.5 Pro, plus Pass 1). 44 deduplicated findings, each with a disposition (adopt / adapt / defer / reject) and where it landed. Applied in this revision: **§0.4a** (HRMS POC exit criteria, build order, pacing, business gate), **§1.2** (business model, pricing grammar, unit economics, beachhead, channel, moat — provisional), **§2.2.1a** (full Action contract), **§2.3a/§2.3b** (tenant-resolution and event-delivery contracts), **§2.5** (deployment modes, transcript lifecycle, cost tiering, failure UX), **§2.7a**, **§2.13** governance fixes, **§2.16** (NFRs/DR/security baseline), **§2.17** (Platform Operations), **§2.18** (data protection), **§2.19** (Core UX standard), **§6.2** (statutory acceptance gate), §4.1/§4.2 additions, corrected stale Web Speech / `modules` / dotted-key / Gemini Live references, and a rewritten Next step. Notable outcomes: the auditors reversed Pass 1's claim that the Action Registry is the moat (§1.2.8); one proposal (daily streak/momentum mechanics) was rejected on the plan's own evidence (§2.19).
- **Opus Pass-2 (code-verified) — Complete, applied 2026-09-28** → `~/Downloads/GLOBALERP-PLAN-AUDIT-Claude-Opus-5.5-Pass2.md`. The first audit to check the plan against the running system. Headlines: tenant isolation is designed but not implemented (0 policies live; §2.3a status); the stack table described a deployment that no longer runs (§2.1); Track A made tenant #1 (§0.4); `planTier` vs `entitlements` decided (§2.2); licences corrected (§2.10); positioning moved to workforce + labour-cost control for manufacturers (§1.2.6); the owner's language requirements recorded (§2.5); the §3.1 template now enforces the §2 standards; new §1.3 principle, §4.1b HRMS journeys, §9a as-built register; research journal moved to `RESEARCH-LOG.md`.

### 0.7 Research-to-decision ledger (added 2026-09-24 — every material research finding gets a disposition; PROVISIONAL, owner may reverse)

| Finding (source) | Disposition | Where |
|---|---|---|
| Native sync for the money/stock cluster, scripting/automation for the rest (Zoho, §0.5b) | Adopt: HRMS→Accounting posting is a native peer-sync; other cross-System flows are Automations (§2.15) | §2.3b, §2.15 |
| Governed non-developer workflow authoring (Kissflow) | Adopt in principle: Automation authoring inherits Action `riskClass` and `AgentBudget` guardrails | §2.2.1a, §2.13 |
| Typed any-object relationship layer (HubSpot associations) | Defer until a second System needs arbitrary linking | — |
| One shared Person across Systems (Mailchimp) | Open — §7 item 14 | §7 |
| 13 Manufacturing SOP gaps (§0.5c) | Adopt into §4.2 rows 8–15, paused | §4.2 |
| BambooHR four-part review cycle for `PER` | Adopt | §0.4a |
| Lightweight e-signature (Odoo Sign, 32 functions) | **Decided 2026-09-29:** a Core shared service, not a System. First user: HRMS offer letters and policies. Legally valid Aadhaar eSign comes later, through a licensed eSign provider | §1.1 Core |
| Odoo Discuss (chatter, activities, followers, channels) | **Decided 2026-09-29:** Core infrastructure every System uses, not something sold | Core collaboration |
| Odoo Knowledge (articles, permissions, history) | **Decided 2026-09-29:** Core shared service. One knowledge base serves Helpdesk answers, Learning content and SOP/policy libraries | Core |
| Odoo Documents (workspaces, document requests) | **Decided 2026-09-29:** Core shared service. "Request a document" drives employee documents (HRMS) and the evidence vault (Compliance) | Core |
| Odoo Studio (18 capabilities) | **Decided 2026-09-29:** the configurability layer (§1.6), never a System and never arbitrary code | §1.6 |
| Odoo Field Service | **Decided 2026-09-29:** part of Helpdesk (after-sales visits, AMC and warranty jobs), with the Site Box's offline capture | Helpdesk |
| Odoo Planning (shift/resource scheduling) | **Decided 2026-09-29:** part of HRMS shifts and rosters (`SFT`) | HRMS |
| Odoo Subscriptions (recurring plans, MRR) | **Decided 2026-09-29:** part of Billing (recurring invoices, AMC contracts) | Billing |
| Odoo Email Marketing | **Decided 2026-09-29:** part of CRM (campaigns, opt-out ledger); later | CRM |
| Odoo Spreadsheet / Dashboards | **Decided 2026-09-29:** part of the Core dashboard and report builder (§1.6, §2.19); no separate spreadsheet engine | Core |
| Odoo Website / eCommerce | **Decided 2026-09-29:** future candidate System; no client need yet | §1.1 candidates |
| Live sessions / webinars (Frappe LMS live classes) | **Decided 2026-09-29:** part of Learning. Scheduled live session, join link, attendance auto-marked, recording attached to the course | Learning |
| Fixed Assets ownership (§0.5) | Provisional: Accounting owns Fixed Assets, including dual depreciation (§0.5b Tier 1) | §1.1 |
| Quality Inspection ownership; finite-capacity scheduling (§0.5b) | Defer to Manufacturing resume | §4.2 |
| Aggregator export-schema drift (F&B) | Defer; becomes a "schema-drift alert" requirement when F&B starts | §1.1 |
| Frappe Lending | Defer (no client need) | §0.5a |
| Frappe Gameplan | Reject (category error) | §0.5a |
| Streak/points/daily-momentum gamification | Reject (§0.5b evidence) | §2.19 |

### 0.8 Depth-coverage map — does every System have HRMS-level research? (added 2026-09-28)

The standard is the HRMS research: a complete, function-by-function inventory of a mature reference
product (`FRAPPE-HR-Phase-1-Complete-Feature-Inventory.md`, 143 record types across 15 modules).
Checked against every research file in `~/Downloads/` and every document in `docs/`.

| System | HRMS-level depth? | Research files (in `~/Downloads/`) |
|---|---|---|
| HRMS | Yes | `FRAPPE-HR-Phase-1-Complete-Feature-Inventory.md`, `FRAPPE-HR-Phase-1A-1B-...`, `HR-SFT-STY_Shift-Type_FRS.md`; India statutory depth and India competitors done 2026-09-29 (below) |
| Accounting | Yes | `FRAPPE-ACCOUNTING-...` (191), `ITR-CA-HANDOFF-...`, `ODOO-FINANCE-SALES-...`, `ATOMIC-SOP-ACCOUNTING-CA-...`; India GST depth done 2026-09-29 (`INDIA-STATUTORY-GST-PAYROLL-...` Part A) |
| Billing, Collections | Yes (inside Accounting's invoicing, payment, terms and statements modules; Odoo Subscriptions documented) | as Accounting |
| CRM | Yes | `FRAPPE-CRM-...` (52), `ODOO-FINANCE-SALES-...`, `PROPRIETARY-ERP-CRM-...` |
| Learning | Yes | `FRAPPE-LMS-...` (70) |
| Procurement | Yes | `FRAPPE-BUYING-PROJECTS-...` (Buying) |
| Sales & Inventory | Yes | `ERPNEXT-SELLING-STOCK-...` (79), `ODOO-OPERATIONS-...` |
| Manufacturing, Fixed Assets, Quality | Yes | `ERPNEXT-MANUFACTURING-ASSETS-QUALITY-...` (104), `ODOO-OPERATIONS-...`, `ATOMIC-SOP-MANUFACTURING-...`, `INDIA-MANUFACTURING-ERP-...` |
| Export/Logistics | Yes | `EXPORT-LOGISTICS-...` (143), `PROPRIETARY-EXPORT-LOGISTICS-...`, `ATOMIC-SOP-EXPORT-LOGISTICS-...` |
| Architecture/Construction | **Yes (2026-09-29)** | `CONSTRUCTION-AEC-Phase-1-Complete-Feature-Inventory.md`: 344 record types/functions in 25 modules (Procore data model; CPWD GCC 2023 clauses verified; RA bills, measurement book, BOQ, retention, mobilisation advance, price variation, BOCW, Contract Labour registers, material reconciliation, site imprest, DLP and closeout). Against today's `Pmg*` schema: 3 exist, 48 partial, 293 missing. Top gaps: no project lifecycle, BOQ-to-RA-bill chain, deductions engine, daily log, site labour registers, site stores or change management. Paused behind HRMS (§0.4) |
| Compliance | **Yes (2026-09-29)** | `GRC-COMPLIANCE-Phase-1-Complete-Feature-Inventory.md`: 83 record types in 14 modules (statutory calendar with a 26-row seed, licences, policies, risk, controls, audit/CAPA, ISO, incidents, whistleblower, vendor compliance incl. MSME 45-day, evidence vault, DPDP, POSH). Key differentiator: compliance checked against the ERP's own data before filing, and lateness shown in rupees |
| Helpdesk | **Yes (2026-09-29)** | `FRAPPE-HELPDESK-Phase-1-Complete-Feature-Inventory.md`: 108 record types/functions in 14 modules (36 Frappe Helpdesk record types read field by field, plus telephony, after-sales, warranty/AMC and field service). Key differentiators: voice-logged and WhatsApp-first tickets, auto-link to serial number, invoice and AMC, AI draft with a human send, escalation before breach |
| F&B / Restaurant | **Yes (2026-09-29)** | `RESTAURANT-FNB-Phase-1-Complete-Feature-Inventory.md`: 106 record types plus 8 report packs, in 15 modules (POS, tables and QR ordering, KDS, menu, recipe costing, inventory, central kitchen, aggregators, food safety/FSSAI, staff and tips, CRM, day-end close, reservations, GST, reports). Key differentiators: aggregator payouts reconciled order by order with a dispute pack, true profit per dish per app, food-cost variance explained, food-safety paperwork filled from the shift. Open statutory conflicts are listed in its §17 |
| Core: configurability | **Yes (2026-09-29)** | `CONFIGURABILITY-LAYER-Phase-1-Complete-Feature-Inventory.md`: 116 configurable objects in 11 modules, each with its guardrail and simple exposure (§1.6). Frappe's scripting is inventoried but deliberately not offered to tenants; Frappe's new declarative Automation Flow engine confirms the §2.15 direction |
| Core: collaboration (tasks, chat) | Yes | `FRAPPE-GAMEPLAN-...`, `ODOO-COLLAB-SERVICE-...` |
| Core: automations, forecasts, reinforcement UX | Yes | `AUTOMATION-WORKFLOW-ENGINES-...`, `PREDICTIVE-ANALYTICS-...`, `GAMIFICATION-...` |
| AI & Hardware | No (deferred with Manufacturing) | §2.6 only |
| India statutory (payroll + GST) | **Yes (2026-09-29)** | `INDIA-STATUTORY-GST-PAYROLL-Complete-Inventory.md`: Part A GST; Part B 148 payroll rule rows from official sources (EPF, ESI, PT, LWF, income tax, the Income-tax Act 2025, gratuity, bonus, Labour Codes, minimum wages, maternity, wages, S&E, contract labour, leave, compliance calendar), with every unverified item flagged. The engine rules are in §6.2 |
| India HR competitors | **Yes (2026-09-29)** (§7 item 19) | `INDIA-HR-COMPETITORS-Keka-greytHR-Darwinbox-Research.md`: 109 functions × Keka, greytHR, Darwinbox, Zoho, RazorpayX, with 55 cited sources; pricing; praise and complaints; 8 "where we win" points |
| Candidates: Lending; Website/eCommerce/Email; Healthcare | Yes / Yes / process map only | `FRAPPE-LENDING-...`, `ODOO-GROWTH-COMMERCE-...`, `ATOMIC-SOP-HEALTHCARE-...` |

**Pain-point research (complete 2026-09-29).** 717 real, sourced daily pains by role, nothing unsourced, in `~/Downloads/PAINPOINTS-*.md`:

| Area | Pain points |
|---|---|
| HR/payroll | 111 |
| ERP software itself | 110 |
| Accounting/tax/CA | 103 |
| Construction | 80 |
| Export/logistics | 76 |
| Manufacturing/inventory/procurement | 74 |
| Sales 22, support 25, restaurant 41, learning 25, compliance 41, hidden 9 | 163 |

Also:
- `PAINPOINTS-FUTURE-OUR-PRODUCT-RISKS.md`: 112 pains GlobalERP itself could cause, distilled into §1.7.
- `SIMPLE-PRODUCT-IDEAS-OPEN-SOURCE.md`: 131 single-problem product ideas with licences checked live (53 clone & adapt, 35 idea only, 43 build our own).

Every pain point becomes a row in the relevant System's spec (§3.1 B "Why") when that System is specced. Evidence caveat: some rows rest on search summaries rather than opened pages, and are marked so in each file.

---

## 1. Product vision and business model

**Vision:** one system where every kind of company data — people, money, sales, decisions, defects, blockages, everything currently tracked in someone's head, a spreadsheet, or not tracked at all — lives centrally, so a manager can see the real state of the business and decide faster, with better information, than competitors running on spreadsheets and phone calls.

**Business model:** modular SaaS, **Systems-only** (revised 2026-09-21, superseding the 2026-09-19 two-level design below). Reasoning for the change: a client buying only a fragment of a business function ("payroll but not attendance") gets something that doesn't actually deliver complete value on its own, and per-Sub-Module pricing turned every internal dependency into a pricing negotiation rather than an engineering decision. Selling whole Systems removes that problem — a client buys HRMS, or Manufacturing, or Billing, complete, nothing gated behind a further toggle inside it.

### 1.1 The System Catalog — one level, sold whole

**A System is a complete product area someone could plausibly buy as its own thing**: `HRMS`, `Manufacturing ERP`, `Billing`, `Collections`, `CRM`, `Procurement`, `Fleet Management`, `Architecture/Construction`, and so on. Realistically dozens over time (not hundreds/thousands — that was the old Sub-Module count, which no longer exists as a licensing concept), each independently purchasable, each its own entry in Section 4's roadmap.

**Inside a System, there are sub-modules — but they are an internal engineering concept, never a separate SKU.** `HRMS` is still internally organized into Attendance, Leave, Payroll, Recruitment, Performance, etc. — that structure matters enormously for code organization, internal dependency contracts (a sub-module depends on another sub-module's typed interface, never its raw tables — see §2.3c), and testability. It does **not** matter for licensing: a client with HRMS active gets all of it. There is no data model for "sub-module entitlement" because there is no such product to sell.

**This is a real data model, not a marketing tier list:**

```
SystemCatalog(id, key /* e.g. "hrms", "manufacturing" — always exactly one segment, never dotted */,
              displayName, description, defaultPriceModel, isActive)

Organization.entitlements: string[]   // e.g. ["hrms", "manufacturing"] — System keys only
```

- The Action Registry's `requiresModule` (2.2.1) always references a **whole System key** (`requiresModule: "manufacturing"`, `requiresModule: "hrms"`) — never a dotted Sub-Module key. An org holds a System or it doesn't; there is no partial-hold state to check for.
- Existing Section 4 roadmap items become entries in this catalog directly: `manufacturing`, `hrms`, `billing`, `collections`, `architecture-construction`, etc. — flat, one row per System.
- **Core vs. HRMS, clarified (this was ambiguous in the 2026-09-19 version and is resolved now):** Core is the substrate every System is built on, never separately priced, and deliberately minimal — Organization/tenant management, Auth/RBAC, a **bare Employee identity record** (id, name, department, reporting line — enough for any System to reference "a person"), Notifications, Audit log, the CLI shell, the voice-control shell, the BI/dashboard shell, the AI Agents & Teams layer (2.13). **Attendance, Leave, Payroll, Recruitment, and everything else HR-specific is the `HRMS` System** — built on top of the bare Employee identity in Core, but itself a purchasable, gateable System like any other. A client could in principle run Manufacturing without HRMS active (using Core's bare Employee record just to say who operated a machine) — this is the same standalone-value test from §2.3b applied to Core vs. HRMS specifically.

**Full catalog, revised to Systems-only:**

- **Core** (every client gets this, always on, not separately priced): Organization/tenant management, Auth/RBAC, bare Employee identity, Notifications, Audit log, CLI shell, voice-control shell, BI/dashboard shell, AI Agents & Teams layer (2.13).
- **Workspace — the general tools every company uses (decided 2026-09-30, research in `~/Downloads/WORKSPACE-SUITE-Inventory-and-Options.md`: 80 functions in 8 groups).** Documents, notes, wiki and SOPs, files with versions and previews, notice board, employee directory, to-dos and reminders, forms, calendar and resource booking, e-sign and chat. Not tied to any one System, and any file or note attaches to any record (a PO, an employee, a ticket) through one Document/Attachment/Link model with the record's permissions. **Decision:** a thin native layer is **Core shared services** (always on, not separately priced): files and attachments (versions, previews, malware scan, OCR text, share links, audit trail, quota); documents and notes (templates, letterheads, mail merge, comments and mentions, approval on a file); a wiki and SOP library with read-and-acknowledge; notice board, directory, to-dos; document requests and phone-camera capture; plus the already-decided e-sign and chat. **Revised 2026-09-30 after the permissive re-check:** the editor is built on **Plate** (all 47 of its packages that declare a licence are MIT; it includes comments, tracked-change-style suggestions, Word import/export, AI and Yjs), with Yjs and Hocuspocus (MIT) for co-editing and Indian-script fonts bundled. The free Tiptap core lacks comments, tracked changes and Word import, which is why it lost. Word, Excel and PowerPoint files are handled as files first (stored, versioned, previewed as PDF, shared, approved); people keep editing them in their own Office until the optional pack exists. **Two optional cross-cutting add-ons** (the plan already allows these, see "Other cross-cutting add-ons" below): an **Office Pack** (real spreadsheet, slide and Word-compatible editing) and a **Meetings Pack** (video, transcription, voice notes). **Revised 2026-09-30 under the owner's licence rule (§2.10):** ONLYOFFICE (AGPL-3.0) is **red** and out. Collabora Online (MPL-2.0) is **amber**: allowed only unmodified, in its own container, after a lawyer sign-off, with hosted and self-hosted delivery assessed separately, and after Collabora confirms in writing that its free binaries may be used in production by a SaaS vendor (otherwise build from source or buy their commercial licence). **Decided 2026-09-30 from the second research pass (`WORKSPACE-SUITE-Inventory-and-Options.md`, Part 2, 80 functions re-decided: build 58, integrate 18, skip 4):**
  - **Spreadsheets and presentations are files first** (stored, versioned, previewed, shared, approved), with a read-only viewer. No permissive option gives an Excel-grade collaborative spreadsheet or a PowerPoint editor, and faithful Word/Excel/PowerPoint preview cannot be had permissively.
  - **The Office Pack is optional, amber, and nothing depends on it.** Default (option X): files-first plus a Collabora pack built **from source** and run unmodified in its own container. The stock free Collabora image is ruled out for production: Collabora's own FAQ says it is not for production, and its executables are under a proprietary licence. Building from source costs about 6 person-weeks to set up, then roughly a quarter of a developer permanently. In self-hosted delivery we would ship our own build with the MPL text, notices and a source offer. The subscription route lists at €3 per user per month up to 99 users; at list price 50,000 users would be about €1.8 million a year, so an OEM or per-active-editor deal is essential, and Collabora's subscription terms say nothing about SaaS resale, which needs a written answer and a lawyer's sign-off. Alternatives if the owner prefers: **Y** = no amber at all, a permissive "Sheets" build on Univer's Apache core (about 24 person-weeks for a first version, 90 mature); **Z** = buy Univer's commercial licence (price unknown; both pricing pages returned 404, so a quote is needed).
  - **Whiteboards, diagrams and mind maps:** integrate Excalidraw, draw.io and permissive mind-map libraries. **Chat and tasks:** extend the existing Channel and Task tables. **Meetings:** Jitsi first, then LiveKit for webinars (both Apache-2.0). **Storage:** speak only the S3 protocol: R2 or a compatible service for hosted, the customer's own S3 or a packaged SeaweedFS (Apache-2.0) for self-hosted. **Search:** Postgres full-text search plus pgvector, with OpenSearch for the largest customers.
  - **Effort, one experienced developer (estimates):** the 80 functions come to about 308 person-weeks for a first usable version and 741 for a mature one; the enterprise items (SSO, SCIM, legal hold, eDiscovery, data-loss prevention, customer-managed keys, admin console, sharded co-editing, disaster recovery) add 53 and 126. In total about 361 and 867 person-weeks, roughly 7 and 17 developer-years. So the Workspace is built in stages and never as one project.
  - **Minimum Viable Workspace, first release, all green:** the file service on S3-style storage, the Plate editor with templates and mail merge, wiki and SOPs, chat and tasks on the existing tables, a notice board and search, and e-sign; plus SSO, audit, retention, legal hold and an admin console. Everything else is a second release.
  - **Further traps found:** `yjs/y-redis` (the scalable Yjs backend) is AGPL, so we scale Hocuspocus ourselves; PPTist is AGPL and pptx-preview's source is "personal study only"; ClamAV is GPL so it may only be a customer-run connector, with a built baseline of Magika, YARA and allow-lists instead; MinIO is AGPL as well as archived; Gotenberg's MIT label covers only its own code, and its stock image bundles PDFtk (GPL) and ExifTool, so self-hosted delivery needs our own image without them; BlockNote's commercial licence is USD 2,340 a year and covers one application; slate-yjs, which Plate's Yjs binding relies on, has been dormant since mid-2024. Whiteboards and diagrams embed Excalidraw, draw.io, Mermaid and markmap; decks are generated from ERP data with PptxGenJS. **Never build:** an office layout or formula engine, a mail server, a video media server, a password vault, our own OCR or speech models, our own signature cryptography. **AI may** draft, summarise, reformat, translate and explain a formula, always as a suggestion the user accepts. **AI must never** calculate figures on its own authority, save, send or sign anything, change permissions, or read a file the asking user cannot open (§1.7 rules 1, 5, 6). **This stretches "Core is deliberately minimal" (above):** it stays acceptable only while the native layer stays thin, and each heavy capability is an add-on. **Licence traps found (read the LICENSE file, not just GitHub's label):** Univer's open core lacks Office import/export and collaboration (those are paid); BlockNote's `xl-*` packages are GPL-3.0; tldraw requires a paid key in production; Handsontable is paid and HyperFormula is GPL-3.0 or proprietary; Outline is BSL 1.1 and bars multi-tenant SaaS use; bpmn-js requires its watermark; MinIO is archived (2026-04-24) so use SeaweedFS (Apache-2.0) or another S3-compatible store; ProseMirror's GitHub repos moved (a hosting risk, not a licence risk).
- **HRMS** (System) — Attendance, Leave, Payroll, Recruitment, Performance, Employee Lifecycle, etc. as internal sub-modules, sold as one unit. Largely already built; **current build focus, see §0.4** — audit against Section 6's Frappe inventory to find gaps, sub-module by sub-module, but license and gate at the System level only.
- **Manufacturing ERP** (System) — Work Orders, BOM, Raw Material Inventory, Machine & Tooling, Quality/NCR, CAD/CAM Library as internal sub-modules (Section 4.2). (ARC Enterprises' pack — real, scoped, **paused pending HRMS completion**, see §0.4.)
- **Billing** (System) — invoicing, recurring billing, dunning, tax calculation. Not yet speced; joins the roadmap in dependency order once HRMS is proven end to end.
- **Collections** (System) — AR aging, follow-up workflows, payment-plan tracking. Same status as Billing.
- **Architecture/Construction** (System) — the existing PMG/design-department cluster, already built (the pack this codebase originated from — the reusable template for "how a System looks" end to end). **Known gap (2026-09-24, §0.5c + merged audit):** `PmgProject` has no lifecycle/status field and there are no Daily Progress Report or RFI entities — a cheap, additive fix for the next time this cluster is touched.
- **Procurement** (System) — **correction, 2026-09-22: this was missing its own catalog row and had been sitting under "Future Systems" below, as if unbuilt — that was wrong and a research agent caught it.** The existing Vendor/Vendor-Registration/Export-Vendor cluster is real, already built (same origin codebase as PMG), and already has a dedicated research pass (§0.5's "Procurement/Buying + Projects" entry, RFQ/Supplier Scorecard/Landed Cost findings). Given it's already built, same status as Architecture/Construction — not "not yet speced," not "future."
- **Accounting** (System) — added 2026-09-22, per §0.5's research (191-DocType reference inventory). Not yet speced; joins the roadmap once HRMS is proven end to end.
- **CRM** (System) — added 2026-09-22, per §0.5's research (52-DocType reference inventory, greenfield). Not yet speced.
- **Learning** (System) — added 2026-09-22, per §0.5's research (70-DocType reference inventory). Peer to HRMS via the `User` link, not an HRMS sub-module — see §0.5 for why. Also closes §6.1's `TRN` gap. Not yet speced.
- **Compliance** (System) — added 2026-09-22, per §0.5b's GRC research. 7-entity model (Framework, Control, Policy, Attestation, Evidence, Audit, Risk Register), deliberately sized small. Not yet speced.
- **Helpdesk** (System) — added 2026-09-22, per §0.5b's AI Customer Support research (confirming the candidate first flagged in §0.5a's Odoo research). Ticket as the core object; an AI Support Agent is a feature within this System, not a separate one. Not yet speced.
- **F&B/Restaurant Ops** (System) — added 2026-09-23, per §0.5c's atomic SOP research. Recommendation: not a POS/KDS competitor — the wedge is being the ERP-of-record behind an existing POS, with aggregator-payout-reconciliation as the specific narrow entry point. Not yet speced.
- **Future Systems — decided 2026-09-29 from a 214-domain scan** (`DOMAIN-EXPANSION-ANALYSIS.md`; raw research in `~/Downloads/DOMAIN-EXPANSION-*.md`). Four are selected, each only when a named design-partner customer is waiting, and none before HRMS meets its exit criteria (§0.4a):
  1. **Fleet & Transport** (trucking, taxi, school bus, packers and movers).
  2. **Real Estate** (builders with RERA and payment plans, rentals, housing societies).
  3. **School** (fees, attendance, transport, parent messages).
  4. **Professional Practice** (CA and CS firms first; law-firm matters only once a practising advocate is named).

  These replace the earlier vague list (Fleet, Trading, Retail, e-Signature, Email Marketing, eCommerce). Trading and retail are now industry packs, e-signature is a Core shared service, and Email Marketing is a CRM extension (§0.7). Website/eCommerce and Lending stay unscoped candidates.
- **Extensions and industry packs (not Systems), same scan.** Most new domains are not new Systems. An extension is a module inside a System that already exists, for example occupational health inside HRMS. An industry pack is starter configuration on existing Systems: fields, forms, reports, numbering, workflows, sample data and a price list (§1.6). The selected order is in the analysis file §4.2. Wave 1 sits next to HRMS and Core: occupational health for factories, a manpower pack (staffing, security agencies, housekeeping, facility contractors), a factory-life pack (expenses, canteen, gate pass, EHS), and Core analytics and document reading. Waves 2 and 3 cover trading, workshops, job-work, field sales, recovery and credit, field service, bookings and memberships, contractors and EPC, and a legal workspace inside Compliance.
- **Not built, by rule (2026-09-29 liability gate).** Where a wrong answer could harm a patient, cost someone a legal right or move regulated money, the product only drafts and a licensed person decides (§1.7 rules 1 and 7). That excludes hospital information systems, full clinical records, lab and radiology result engines, blood banks, IVF, dialysis protocols, clinical trials, insurance claim adjudication and standalone telemedicine. Where a customer needs one, we connect to a specialist product.
- **AI & Hardware layer** (cross-cutting, independent of any one System — 2.6): computer vision, device connectivity, predictive maintenance. Any System can reference it; none require it.
- **Other cross-cutting add-ons:** advanced BI/analytics, extra voice-control seats, API/integration access, extra storage/retention tiers.

**How this becomes real, not a marketing phrase:** every feature build declares which `SystemCatalog` key it belongs to (Section 4.1) and is gated by `requireModule(key)` server-side (2.2) — never a client-side check a browser dev-tools edit could bypass. An org without `manufacturing` gets a 403 from the API, not just a hidden menu item — but there is no such thing as "has HRMS but not HRMS-payroll" to check for anymore.

**What a client gains by buying more than one System — cross-System sync, not more toggles (§2.3b):** the efficiency question worth focusing on going forward isn't "should we sell finer-grained pieces" (settled: no) — it's "how do multiple whole Systems make each other better once a client has them." See §2.3b for the mechanism (peer-sync events between Systems, e.g. HRMS payroll runs auto-post into Billing/Accounting's ledger once both are active) — this is where "make the systems more efficient and better" actually lives now: richer automation as more Systems are added, not finer-grained pricing.

---

### 1.2 Business model, pricing architecture and go-to-market (added 2026-09-24, merged audit — PROVISIONAL: every number below is a hypothesis to validate, not a decision)

The plan was rich on what competitors offer and thin on how GlobalERP earns money. Seven independent audits converged on this. Structure is recorded here; **price points, bundle percentages and the beachhead are owner decisions (§7 item 15).**

**1.2.1 Positioning, restated so it is measurable.** "50x cheaper / 100x faster" fails on the plan's own data (Zoho People lists at $1.25–4.50/user/month, §0.5b — 50x below that is meaningless). The defensible claims are: (a) **total cost of ownership** — implementation time, consultants, add-on subscriptions, reconciliation tools and CA hours replaced; (b) sticker price at or below incumbents' standalone per-product price; (c) speed and reliability as **published SLOs** (§2.16). Multiplier language stays out of external material until each claim has a measured benchmark behind it. **Price anchor corrected 2026-09-28:** the right comparison for the chosen beachhead is Indian payroll/HR software priced in INR per employee (greytHR, Keka, Darwinbox, Zoho Payroll India), not Zoho People's USD list price. Those prices are collected in the §7 item 13 pass before any number is published.

**1.2.2 Pricing grammar (separate from entitlement).** Entitlement says *whether* an org holds a System; pricing says *how much*. Price = per-System platform fee (per org per month) + a metered volume dimension native to that System (HRMS: active employees in bands; Manufacturing: active machines/users; Accounting: entities/voucher volume; Helpdesk: agents). A System is still sold whole — bands stop a 10-person shop being priced like a 500-person one. INR primary, GST invoices, monthly and annual (annual prepay is the main discount lever), trial with sample data. Entities (owned by §2.17): `Plan`, `PriceBook(system, dimension, bands, currency)`, `Subscription`, `UsageMeter`, `Invoice`. A permanent free tier is not offered until unit cost per tenant is measured.

**1.2.3 Multi-System buyers.** Zoho One's flat bundle wins at 4+ Systems (§0.5b). GlobalERP's answer is an **integration dividend**: cross-System peer-sync (§2.3b) is included at no charge and the marginal price of the 2nd/3rd System is discounted because the data model, onboarding and support are shared. The discount ladder must be decided before the first external sale.

**1.2.4 AI and voice cost (resolves the "Core is minimal" contradiction; corrected 2026-09-28).** Core includes the shells and text/CLI Actions. Voice is priced **per voice-minute**, not by tier, because speech-to-text and text-to-speech run for every spoken command in both tiers and are the costly parts (Tier 1 only replaces the middle "understand the intent" step). Each plan includes a monthly pool of voice minutes. Real-time conversational voice (Tier-2 GPU), agent runs and the AI support agent draw from **pooled monthly credits per plan** with a hard `AgentBudget` cap (§2.13); dedicated or on-prem inference is the premium tier (§2.5 deployment modes). This also reconciles Core with "extra voice seats" being a paid add-on.

**1.2.5 Unit economics.** Target blended gross margin ≥ 75% (hypothesis). Per-tenant cost telemetry — infrastructure, inference, storage, support minutes, payment-gateway fees — with an alert on any tenant below a margin floor. The pricing model is validated against this telemetry, not the reverse.

**1.2.6 Beachhead (recommendation for owner confirmation).** **Ideal customer, set by the owner 2026-09-30: any company with 25 employees or more, up to 50,000 and beyond, in every industry. No kind of company is down-ranked by this filter; size only sets the addressable count.** The product must therefore serve both a 25-person business and a 50,000-person employer (see `RESILIENCE-AND-SCALE.md` §4). Individuals and firms of 5–10 people are not the target: they need little more than billing, and at 25+ the statutory duties switch on (PF at 20, ESI and gratuity at 10, POSH committee at 10, contract-labour rules at 20), several people touch the system, and approvals, multi-site and audit needs appear. Earlier text here said 50–500 and is superseded. Sizing and the effect on the domain roadmap are in `~/Downloads/ICP-25-PLUS-SIZING-AND-RESCORE.md` and `DOMAIN-EXPANSION-ANALYSIS.md` §5. India companies, manufacturing/EPC/services, running biometric attendance and statutory payroll. The plan's own audit shows this is where GlobalERP is already ahead (ESI/EPF/nomination forms and biometric coverage exceed Frappe's, §6.1). Wedge = HRMS with India statutory payroll + biometric integration → expansion to Accounting (CA handoff, §0.5b) and Procurement/Manufacturing. **Corrected 2026-09-28:** "already ahead" was only measured against Frappe. Against greytHR/Keka — who sell exactly this — statutory payroll is parity, not an edge. The positioning is therefore **workforce, attendance and labour-cost control for manufacturers and EPC firms**: biometric attendance + contract-workforce compliance (§6.2) + payroll + labour cost per department/cost centre (later per job), which HR-only incumbents and accounting-only Tally don't join up. The POC includes one thin cross-System slice: payroll cost posted per department/cost centre. Track A's customer is design partner #1 and the first reference. §1.1 gains a build-intent vs. research-only distinction: no further System becomes build-intent without the §0.4a business gate.

**1.2.7 Channel and acquisition (phased, corrected 2026-09-28).** **HRMS era:** biometric-device dealers and installers (the product already integrates eSSL devices — bundle with installs), payroll and labour-law consultants on revenue share, and industrial associations. **Accounting era:** CAs as distribution: a free CA Collaboration seat, a multi-client CA console (Zoho's one-login pattern, §0.5b), a referral/revenue-share programme. Importers from Tally/Zoho/greytHR/Keka/Excel are an acquisition feature (they remove switching cost), as is a time-to-first-value target (§2.19). Paid onboarding and data-migration packages are expected by this market; automation should progressively shrink them.

**1.2.8 Where the durable moat comes from.** (a) Statutory rules-as-data that GlobalERP keeps current — recurring value, but **parity** against Indian HR incumbents whose core business this is (corrected 2026-09-28); an edge only against Frappe and Western tools; (b) accumulated per-tenant history (payroll regression, reconciliation ledgers, forecast backtests) as switching cost; (c) the integration dividend; (d) turnkey private multilingual voice for Indian SMBs; (e) **the strongest candidate, to be tested first:** contract-workforce compliance + biometrics + payroll + labour cost joined up for manufacturers (§6.2, §1.2.6). **Not moats on their own:** the Action Registry, the self-hosted voice pattern, Dynamic Views, grounded forecasting, positive-reinforcement UX. They are internal advantages and table stakes (5 of 7 auditors; this reverses Pass 1 finding F16).

**1.2.9 Liability and commercial terms.** Payroll and tax errors carry legal exposure. Required: terms with liability caps, a Data Processing Agreement, SLA credits, effective-dated statutory rule versioning with audit evidence (§6.2), a "reviewer sign-off" step where a statute demands one, and an evaluation of professional-liability (E&O) insurance before GA.

**1.2.10 Where buyers actually pay: countries (added 2026-10-03, from the owner's point that Indian buyers are cost-conscious; research in `~/Downloads/MARKET-EXPANSION-Willingness-To-Pay.md`, prices from vendor pages fetched 2026-09-30; PROVISIONAL, every figure is a hypothesis to validate).**
- **Price per employee per month for HR plus payroll (plus attendance where bundled), 25 to 500 staff, against India's roughly USD 0.9** (greytHR Growth or Zoho Payroll Premium, Rs 80 to 90): United States USD 12 to 30 (about 22 times India), Germany 14 to 23 (unverified), Australia 10 to 17 (about 14 times), United Kingdom 9 to 16 (about 13 times), Ireland 7 to 17, Netherlands 5 to 14, Canada 4 to 7 (payroll only), Singapore 3.4 to 6.2 (about 5.5 times), UAE 2.7 to 14 (typically 4 to 5, about 5 times), Saudi Arabia typically 4 to 5 (about 5 times), Malaysia, the Philippines, South Africa and Indonesia roughly 1 to 1.5 times India.
- **The cleanest evidence is the same vendor at two prices:** Zoho Payroll Premium is Rs 80 in India and AED 15 in the UAE (4.9 times); Indian vendors already sell in the Gulf at 3 to 5 times their India price (greytHR charges about USD 3.2 per employee at 25 staff in the UAE).
- **Most attractive, in order:** UAE (lowest entry cost, small rule set: wage protection file, gratuity, nationalisation quotas, fits workforce-heavy employers); United Kingdom (English-only rulebook, an accountant and payroll-bureau channel, buyers pay for advice); Saudi Arabia (statutory demand, in-Kingdom self-hosting is an advantage, needs Arabic right-to-left and a local partner); Singapore (English, one rulebook, small market); Australia (a window to switch payroll vendors from 1 July 2026, but the costliest rules build). The United States and Germany pay most but cost most to enter. Malaysia, the Philippines, Indonesia and South Africa are priced too close to India.
- **Functions worth more abroad than in India, by strength of evidence:** (1) employment-law advice and health-and-safety bundled with the software (BrightHR charges GBP 21 to 31 per employee against GBP 17 for core HR); (2) employee wellbeing and assistance programmes (Employment Hero UK GBP 6 to 8); (3) managed payroll (about 4 times the software price in the UK); (4) nationalisation-quota tracking in the Gulf (UAE penalty AED 9,000 a month per unfilled Emirati role); (5) e-invoicing and tax-filing connectors where law mandates them (Saudi ZATCA, UAE from 2027, Malaysia MyInvois, UK from 2029). Workplace chat, documents, e-signature and expenses show no abroad premium and are sold inside the suite price. Paid in India but thin abroad: live GPS tracking, multi-state statutory filing, biometric contract-labour compliance.
- **Decision and gate:** the plan's focus stays HRMS-only and India-first (§0.4); a second country is an owner decision (§7 item 29). The recommended second country is the UAE and the third the UK, each only after: a named design-partner customer with a signed pilot letter and data-processing agreement, a named local statutory reviewer under contract, the country's filing file accepted (for the UAE the wage protection file by the partner's bank; for the UK the tax authority's real-time submission test and a pension file), two months of parallel running with zero unexplained variance, and a price of at least USD 3 (UAE) or GBP 5 (UK) per employee. Before any second country, at least three real payroll cycles must run cleanly at Track A's company. Estimated local expert time (plus or minus 40%, unverified): UAE 45 to 70 days, UK 50 to 75, Saudi Arabia 60 to 90, Singapore 25 to 40, Australia 60 to 100.
- **Design in now, so a country is data plus a rules pack and never a rewrite (cheap now, costly to retrofit):** statutory rules as dated data per country, region and site (§6.2); money as minor units with the right decimals per currency; Hijri and Gregorian calendars; right-to-left layout from the first screen; data residency in the home region (the UK has no adequacy decision for India); one filing-connector shape (prepare, approve, submit, receipt) across countries.

**1.2.10 Business metrics to instrument from day one:** activation (time to first payroll preview), time-to-first-value, net revenue retention, gross margin per tenant, support tickets per tenant, importer success rate, CAC payback.

### 1.3 Product principle — deep inside, simple outside (added 2026-09-28; governs every feature)

The goal is to make the product deeper *and* simpler at the same time: the depth goes into the
logic the system carries, never into steps or settings the user carries. Ten rules, checked on every
feature (§3.1 H.2):

1. **The system does the work; the person confirms.** Checks, calculations, reminders and drafts are
   prepared automatically; a person approves anything that matters. Nothing important happens
   silently, and nothing routine needs a person to start it.
2. **Show what needs attention, not everything.** Home screens and notifications lead with
   exceptions ("3 employees missed a punch"), not full lists.
3. **One screen, one job — the next action is always obvious.** One primary button per screen.
4. **Value before configuration.** Indian statutory rules, standard leave types, shift templates and
   an industry starter pack are pre-filled; a new company runs its first payroll preview without
   setting anything up first. Settings exist, but only for changing a working default.
5. **Every number explains itself.** Any total, deduction or forecast opens its "why" (inputs,
   rule, source) in one click. Depth is always one click away, never in the way.
6. **Plain business language.** No error codes, internal IDs or jargon on screen ("Salary for Ravi
   can't be calculated: his August attendance isn't approved yet — approve it"), in English, Hindi
   or Marathi.
7. **Undo instead of "are you sure?"** for reversible actions; a confirmation only for irreversible
   or high-risk ones (`riskClass`, §2.2.1a).
8. **Same result however you ask** — click, type, command line or voice, in any supported
   language; the reply comes back in the language used (§2.5).
9. **Fewer steps than today.** A feature's main job must take fewer steps than the customer's
   current paper/WhatsApp/Excel process. Count them in the spec; if it's more, redesign.
10. **No new required field without a default or an automatic source.** Every field the user must
    fill is a cost; the spec justifies each one.

This is also how "automation with full manual control" is reconciled: the system proposes and
prepares (rules 1, 2, 4), and the person can always open, change or undo anything the ordinary way
(rules 3, 5, 7), exactly as §2.13 already requires for agents.

### 1.4 First-principles review — assumptions tested (added 2026-09-28)

For each thing the product does, the question was: *what is actually true for an Indian
manufacturer, EPC firm or service company with 50–500 people?* Only what survives stays. The last
column is the unique answer — the USP for that atomic function.

| # | What ERPs assume | What is actually true (evidence) | What GlobalERP does instead (the USP) |
|---|---|---|---|
| 1 | Data is typed into the software, live | Work is recorded on WhatsApp, paper, whiteboards and photos, and typed in later in batches (§0.5c: 18 of 95 accounting steps are pure WhatsApp/email/phone handoffs; job shops batch-enter) | **Capture where the work already happens**: a photo, message, voice note or biometric punch becomes a *draft* the system fills in; a person confirms. No retyping (Capture Inbox, §1.5) |
| 2 | Users want dashboards | Owners and HR want to know *what needs them today*; a dashboard is a place they must visit and interpret | **Exceptions first**: home is a short list of decisions, each with its reason and a one-tap action (§1.3 rule 2); dashboards are one click away |
| 3 | Payroll is a month-end batch | Every payroll input (attendance, leave, overtime, advances, contractor days) is known daily; the month-end crunch exists only because checking is postponed | **Continuous payroll**: the running month is re-checked daily and problems flagged while small; payday is reviewing an already-checked run (§2.19) — "payroll ready any day" |
| 4 | Compliance is a filing event | Compliance is a state that is healthy or at risk every day (a missing ESI number today breaks next month's filing) | **Live compliance health**: every obligation green/amber/red, naming the employee or record causing it, weeks before the deadline |
| 5 | "Ask your data" = an AI writes a database query | AI-written SQL misreads data (wrong joins, wrong totals, invented columns) and can read what it shouldn't — verified 2026-09-28: the current assistant ran AI-written SQL on an unrestricted connection and sent results to outside AI providers | **The AI only picks a question we already built and verified** (a registered report Action, §2.2.1) and narrates the computed answer; it never writes SQL or computes numbers (§2.14); every answer shows its source |
| 6 | Cloud-only is modern | Factories lose power and internet; biometric devices sit on the factory LAN; the product already runs on one on-site machine (§2.1) | **Works when the internet doesn't**: an on-site box keeps attendance, payroll preview and approvals working offline and syncs to the cloud (Site Box, §1.5) |
| 7 | Speed is a hardware problem | Most slowness is design: round trips, unindexed search, dev servers in production, screens that load everything (all four found in this codebase, §2.20) | **Speed is a feature with budgets** (§2.20), measured on every release |
| 8 | More features win deals | SMBs choose what their staff will actually use; hard software gets abandoned | **Fewer steps than today** is a spec gate (§1.3 rule 9, §3.1 H.2) |
| 9 | Voice is the headline | Managers mostly review and approve; voice matters most for floor staff and supervisors who don't type, in their own language | Voice is **capture for people who don't type** (attendance correction, leave, production and material notes in Hindi/Marathi), not a novelty |
| 10 | Imports just work | Imports are where data lands in the wrong place — wrong column, employee or company (the schema defaults every record to one shared org, §2.3a) | **Preview before save**: every import and captured draft shows exactly where each value will land, with a highlighted diff, before anything is written |
| 11 | Security is a login screen | Found 2026-09-28: chat endpoints answered without login and returned password hashes; the login check was optional by default | **Deny by default**: every route needs login unless explicitly public; a test lists public routes and fails on anything new (§2.20) |

### 1.5 Capabilities that make GlobalERP one of a kind (added 2026-09-28)

Each passes three tests: it follows from a truth in §1.4, it makes the user's job simpler (§1.3),
and a funded competitor would struggle to copy it within a quarter. Seven, deliberately — depth in
the beachhead beats more vertical Systems (§0.4a business gate).

1. **Capture Inbox (Core capability).** WhatsApp messages, photos (bills, attendance registers,
   delivery challans), emails and voice notes arrive in one inbox and become draft records in the
   right System — expense, attendance correction, purchase bill, production note — with confidence
   scores and highlighted fields to confirm. Processing runs on our own self-hosted models (§2.5
   residency rule). *Why hard to copy:* the plumbing is copyable; the per-document mappings to our
   Action contracts and Indian formats (GST invoices, challans, registers) accumulate. *Phase:* after
   the HRMS core, starting with expense receipts and attendance corrections.
2. **Approvals & Exceptions Center (Core).** One queue across every System for everything that needs
   a person — approvals, payroll variances, compliance ambers, failed syncs — each with reason,
   evidence and a one-tap action, on phone or desktop. SOP research found no approval primitive
   anywhere (§0.5c). *Why hard to copy:* it is fed by every System through one Action Registry; a
   single-product vendor can't show cross-System exceptions.
3. **Compliance Watch (inside HRMS now, grows with Accounting).** *Renamed 2026-09-29 from
   "Compliance Autopilot": "autopilot" promises that nothing needs checking, and a Munich court
   banned Tesla's "Autopilot" advertising as misleading in 2020 (`PAINPOINTS-FUTURE-OUR-PRODUCT-RISKS.md`
   row 42). The system prepares and warns; a named person files.* Rules-as-data (§6.2), live
   compliance health (§1.4 row 4), a filing calendar with pre-filled packs, and contractor remittance
   checks (§6.1 `CWF`). *Why hard to copy:* contract-workforce compliance joined to biometric
   attendance is the beachhead's gap (hypothesis tested in §7 item 19).
4. **Continuous Payroll (inside HRMS).** Daily re-computation of the running month; Payroll Review
   on payday (§2.19). *Why it wins deals:* "payroll ready any day" can be demonstrated in two minutes.
5. **Labour-Cost Intelligence (cross-System; first slice in the POC).** Attendance, payroll and
   contractor cost per department/cost centre now, per job/work order when Manufacturing resumes,
   with grounded forecasts (§2.14). *Why hard to copy:* HR-only and accounting-only incumbents can't
   join these.
6. **Site Box — offline-first on-site node (deployment option).** The Docker stack already running
   today becomes a product: an on-site node keeps attendance capture, payroll preview and approvals
   working without internet and syncs to the cloud tenant. *Why hard to copy:* cloud-only
   incumbents would need a second architecture.
7. **Month-End Close Checklist (Core, grows per System).** One close cockpit — payroll closed,
   statutory filed, contractor proofs received, later bank and GST reconciled — each item checked
   automatically where possible. The accomplishment moment (§2.19) lives here.

### 1.6 Comprehensive and configurable — a full system the customer can make their own (added 2026-09-28)

Customers want a complete product on day one *and* the freedom to shape it. Both are true, so the
product ships full and pre-configured, and everything a company commonly changes is a setting, not
code. Grounded in the configurability-layer research (§0.8).

**What a company can configure (no code):** fields on any record (add, hide, make required, reorder);
forms and list views; numbering series; approval workflows (states, approvers, amount thresholds,
escalations); notification rules (when, whom, which channel, which template); print and PDF templates
and letterheads; roles and permissions down to a field; dashboards, number cards and report builder;
list, kanban and calendar views; statutory and policy rules with effective dates (§6.2); automations
(§2.15); translations of labels; industry starter packs (manufacturing, EPC, services).

**Guardrails — because "customization debt" is a documented ERP pain (tenant customizations breaking
on upgrade, slow screens from uncontrolled scripts):**
1. Configuration is data, not code: tenants get rules and settings, not arbitrary server scripts.
2. Every configuration change is versioned, audited, reversible, previewable on sample data before it
   goes live, and exportable as a configuration pack to another company.
3. Configuration can never break statutory correctness, tenant isolation or upgrades: custom fields
   live in their own namespace, and every release runs against real customer configurations before
   it ships.
4. Simple by default (§1.3): "Customize" is one click from the screen being changed, in plain
   language, and shows what else the change affects. Defaults work without touching anything.

### 1.7 Twenty rules against the pains our own product could cause (added 2026-09-29)

Distilled from `~/Downloads/PAINPOINTS-FUTURE-OUR-PRODUCT-RISKS.md`: 112 real, sourced incidents
from comparable products (AI and voice errors, runaway automations, offline data loss, tenant leaks,
payroll bugs, bad go-lives, outages, lock-in). Every System spec (§3.1) must show how it meets the
rules that apply to it.

1. **AI and voice produce drafts only.** A person confirms each draft, with the source audio, image or message shown next to it.
2. **Numbers are confirmed by sight, not sound.** Show digits, units and Indian grouping, flag values outside the normal range, and confirm with a tap.
3. **A voice is not an identity.** Risky Actions need confirmation on a trusted device. Money is never approved by voice alone. Voice is push-to-talk, never always listening.
4. **Captured content is data, never instructions.** Emails, WhatsApp messages and scanned bills are untrusted. Models with no tools read them, and they can only become drafts.
5. **The AI never does the maths and never invents a source.** Code computes figures, and every figure or citation in AI text links to a real record.
6. **The AI sees only what the user may see, through the same Actions.** Salary, bank, Aadhaar and medical fields are hidden from it by default.
7. **A person decides anything that harms someone.** Deductions, suspensions, terminations and rejections are never automatic. The system prepares the case and evidence, and a named person decides after the affected person can respond.
8. **Every automation has brakes.** It cannot trigger itself. It has depth and rate limits that pause it automatically and bounds on the values it may set. New automations start in test mode, and one switch stops all of a tenant's automations.
9. **Warnings state the outcome in plain words.** For example: "Pay ₹48,20,000 to 312 people — 40× last month". Amounts beyond a fixed limit are blocked; beyond a relative limit, a second person must approve.
10. **Alerts are few and each has an owner.** Routine items arrive as digests. Critical items need a named person to acknowledge them and escalate if ignored. Alerts people keep dismissing get retuned.
11. **Offline work is never lost or silently overwritten.**
    - Unsent entries sit in a local outbox that an update cannot wipe.
    - Versions are tracked by counters, not device clocks.
    - A person resolves conflicts side by side.
    - The app always shows "N items waiting to send".
12. **Tenant separation fails closed and is tested on every release.** An automatic check blocks any release where a tenant table lacks tenant separation. Caches are kept per tenant, and every response is checked against the session's tenant before it is sent (§2.3a).
13. **Rules are versioned data with day-level effective dates.** A law change mid-month splits the pay period automatically. A what-if run shows each employee's difference first, and every payslip line explains itself (§6.2).
14. **No go-live without a clean shadow run.** One full parallel cycle must match the old system for every employee category, and there is a written rollback plan.
15. **An import commits only when it reconciles.** Columns are read as text first, date formats are confirmed with real examples from the file, and row counts and totals must match.
16. **Configure, never fork.** Customers change the product only through versioned settings and a safe formula language (§1.6). We migrate every tenant's configuration on each upgrade.
17. **Ship updates as if they can fail.** Rollouts are staged and stop on errors automatically, the previous version can boot back, and releases are frozen around month-end and statutory due dates.
18. **Self-hosted is safe by default and backups are proven.**
    - No default passwords, and the database is never exposed to the network.
    - Disk space and logs are watched.
    - Backups are encrypted and kept off-site.
    - A restore is tested daily and shown as "last proven restore".
19. **The record is its own evidence.** The edit log cannot be switched off and records whether a human, an agent, an automation or voice acted. An evidence pack for a labour officer or court is one click away. A DPDP breach runbook starts the 72-hour clock.
20. **Honest names, fair pricing, a human who answers.**
    - No "autopilot" promises (hence "Compliance Watch", §1.5).
    - Security features and full data export are on every plan.
    - Price changes happen only at renewal, and cancelling is easy.
    - "Talk to a person" is always one tap away.

---

## 2. Architecture decisions

### 2.1 Stack (confirmed — do not re-litigate per feature)

| Layer | Choice | Why |
|---|---|---|
| Frontend | React + Vite + TypeScript (existing) | Already built; matches Carbon/Eryxon Flow/Twenty CRM reference stacks researched earlier — cheap to port UI ideas from them. |
| Backend | Node.js + Express-family + Prisma (existing) | Already built. |
| Database | PostgreSQL, single shared DB, `organizationId` column per tenant table + RLS | Per `IMPLEMENTATION_PROMPT.md`'s confirmed multi-tenant direction (2026-09-15). |
| Hosting | **As built (2026-09-20, commit `bf5c9b6`): self-hosted Docker Compose** — `supabase/postgres` image (Postgres + pgvector only; no Supabase Auth/Storage/Realtime services), backend, frontend, GST and currency services, local-disk file storage. **SaaS target:** one Indian cloud region with app and database co-located, or the same Compose stack on an India VPS. | Corrected 2026-09-28 (Opus Pass-2 F02): this row previously described Cloudflare Pages + Render (Singapore) + managed Supabase (Mumbai), which is no longer what runs. Auth is the app's own JWT, not Supabase Auth. |
| Queue/background jobs | **Postgres-native queue (pg-boss or Graphile Worker) by default; no Redis until a measured need justifies one** (revised 2026-09-24: no managed Redis is provisioned in the hosting stack above) | Needed for the scheduled-job patterns in Section 4 (attendance processing, NCR escalation, etc.) — Frappe's RQ/scheduler is the reference behavior model, not the reference implementation. |
| CLI | **oclif** (TypeScript, plugin architecture) | See 2.4. |
| Voice | **Self-hosted pipeline** (Whisper + open LLM + open TTS, orchestrated; optional Tier-1 fast-path) — Gemini Live rejected as default, opt-in only | See 2.5 (corrected 2026-09-23 — this row still named Gemini Live after §2.5's 2026-09-21 reversal; see the audit that caught it, `~/Downloads/GLOBALERP-PLAN-AUDIT-Claude-Pass1.md`, finding F1). |
| Testing | Unit + integration + e2e pyramid; Vitest (unit/integration), Playwright (e2e), a cross-tenant negative-test suite that runs on every deploy; CI gate on all three (added 2026-09-24) | §3.1.K only defined per-feature tests; there was no system-level baseline. |
| Observability | Structured logs with a trace ID carried UI → Action → DB → job → event; error tracking; queue-lag and per-tenant health metrics; a status page (§2.16) | One log line per feature (§3.1.L) is not observability. |
| Auth | JWT today; MFA (TOTP) for admin/payroll roles by GA; SAML/OIDC + SCIM as an enterprise-tier item (§2.16) | Confirmed 2026-09-24: no MFA/SSO fields exist in `schema.prisma`. |

Every feature spec must map its Section 3.1 D/G/M implementation decisions onto this table — no feature gets to introduce a new framework/library without a one-line justification here first.

### 2.2 Modular entitlement architecture

- `Organization` carries a `plan` and `entitlements: string[]` of **whole System keys** (e.g. `["hrms", "manufacturing"]`) — see §1.1. (Corrected 2026-09-24: this line previously called the field `modules`.)
- Every module-specific API route is wrapped in a single shared middleware, `requireModule("manufacturing")`, checked **before** the RBAC role check, not instead of it. Two failure modes must both return the correct error: no entitlement (403 `MODULE_NOT_LICENSED`) vs. entitlement present but role lacks permission (403 `FORBIDDEN`).
- Every module-specific Prisma model is still just a normal table with `organizationId` — modules are an **authorization concept**, not a separate schema/database. This avoids the trap of "manufacturing schema" vs "architecture schema" diverging over time.
- The CLI and voice layers (2.4/2.5) call the exact same API, so entitlement is enforced once, centrally — a voice command "create a work order" for a non-manufacturing org gets the same 403 a browser click would.
- **Transport decided 2026-09-28 (Opus Pass-2 F17):** the canonical internal transport is the **Action execution boundary** (one typed Action-RPC endpoint, §2.2.1); `requireModule` and role checks run there, once. Per-feature REST routes (e.g. §5.G) and any future public API are a thin façade generated from Action contracts — not a second place where rules live.
- **Access mode per System (added 2026-09-28, F14):** an entitlement is not just held/not held. Each held System has a mode derived from the subscription — `full`, `read_only` (grace period / past due), `export_only` (suspended or cancelled — the tenant can always take its data out), or `none`. The boundary checks mode × the Action's declared side-effects (read vs write).
- **`planTier` vs entitlements (decided 2026-09-28, F04):** the existing `Organization.planTier` enum (TRIAL/STARTER/PRO/ENTERPRISE) in `schema.prisma` becomes the **billing plan** only (§1.2.2 — which price book and included voice minutes). It never gates features. Which Systems an org holds is `entitlements`, which does not exist in code yet and is part of the POC (§0.4a).

### 2.2.1 The Action Registry (Unified Execution Kernel) — the mechanism that makes everything above real

This is the single most important architectural addition in this document. It directly answers "how do we ensure modularity/build-once-use-everywhere is actually followed" and "how do we reduce layers and unify logic between functions, data, and the user" — both raised explicitly, and both solved by the same pattern:

**Every capability the product has — every button, every CLI command, every thing a user or agent can do — is registered exactly once, in one place, as a typed Action:**

```
{
  name: "workorder.create",
  description: "Create a manufacturing work order for a given item and quantity",
  params: { itemId, quantity, plannedStartDate, plannedEndDate, machineId? },
  requiresModule: "manufacturing",
  requiresRole: ["Production Planner", "OrgAdmin"],
  handler: createWorkOrder   // the one real implementation
}
```

- The **web UI** button submits a typed Action request to the **server-side Action execution boundary** — the same boundary the CLI, voice, agents and automations use. Only the server executes `handler`; authentication, tenant context, entitlement, role, idempotency and audit are applied around it. (Corrected 2026-09-24: the old wording, "calls `handler` directly," contradicted the separate frontend/backend architecture and §2.2's server-side enforcement.)
- The **CLI** command (2.4) calls the same registry entry.
- The **voice agent** (2.5) receives the Actions this user is allowed to use in this context (role, entitlement, current screen), filtered by `riskClass` and scope — never the whole registry (corrected 2026-09-28: smaller tool lists are safer and fit the fast model's context) — and needs no per-feature voice work, ever. Add a feature to the registry and it is automatically voice- and CLI-controllable.
- **No redundant wrapper layers — but not "no services."** The chain is **Action Registry → domain service → Prisma**: the Registry dispatches and enforces (module, role, idempotency, audit); the domain service owns business logic and transactions (§2.3c); there is no separate transport/repository/DTO layer in between. (Corrected 2026-09-24: the original wording banned a "service layer" and contradicted §2.3c.) One function per Action, calling its domain service directly. This is the literal mechanism behind "minimum friction between functions and data" — fewer hops, not a slogan.
- **Modularity is enforced structurally, not by discipline.** A feature cannot exist without going through the registry, so there is no way to build a one-off UI button whose logic isn't also CLI- and voice-reachable. "Build once, use everywhere" stops being a rule people have to remember.
- This is also why a full ground-up rewrite was not adopted (see the discussion in this document's history): the Kernel is a layer added on top of the existing HRMS/PMG code, not a replacement of it. Existing service functions become registry handlers with minimal rework; new Manufacturing/AI-Hardware features are built registry-first from day one.

#### 2.2.1a Action contract — required fields (added 2026-09-24, merged audit)

Agents, automations, voice and the CLI all depend on the Registry, so an entry needs more than `name/params/handler`. Every Action declares: immutable **version** and deprecation status; typed **input schema**, **output schema** and **error codes**; **idempotency** semantics (key source, replay behaviour); **transaction policy** and sync/async mode with timeout and retry policy; **`riskClass`** (low / medium / high — high requires step-up confirmation when invoked by voice, CLI or an agent, never a single utterance); **`skillTags`** (what §2.13's deterministic routing matches on); **`confirmationPolicy`** and a **`dryRun`** mode where meaningful; **`sideEffects`** and **`emitsEvents`** (§2.3b); audit policy (what is logged, what is redacted); **`scope`** — `tenant` (the default) or `platform` (control-plane Actions such as `tenant.suspend`, callable only by GlobalERP operator identities with MFA, never by tenant tokens, tenant automations or the voice tool list — added 2026-09-28, F13). Clients (CLI, voice tool list, UI forms) are generated from these declarations. Saved Automations pin an Action version; a version change follows a stated compatibility and migration rule, so old CLI clients, saved Automations and agent skills do not silently break.

### 2.2.2 Dynamic View Composer — an addition to the normal app, not a replacement of it (corrected 2026-09-19)

**Correction, stated plainly because it's easy to misread this section otherwise:** the product is, and remains, a normal SaaS application. Every screen is designed the normal way — through the H.1 gate (Penpot wireframe, real buttons, real forms) — and a user can always use it exactly like any other software: click into a record, edit a field, navigate a menu, no voice required, ever. The Dynamic View Composer is **one additional way to reach the same screens/data faster**, not a different product experience layered over or replacing the designed one. If voice/agents disappeared tomorrow, the app underneath is still a complete, normal, directly-usable SaaS product.

**Scope, exactly as clarified:** the icon sidebar and the top navbar stay structurally fixed — always visible, never regenerated. What can *also* be composed dynamically based on voice/typed intent is the **main content area, the right-hand drawer, and popups/modals** — as an option, alongside the normal navigation path to the same place, not instead of it. Both the sidebar and navbar remain reachable by voice/AI too, just as fixed navigation Actions in the registry (`nav.openModule`, `nav.openNotifications`) rather than as dynamically-composed Views.

**Mechanism:** a **View** in the registry isn't a fixed screen — it's a spec: what data, what visual shape (table/chart/card/timeline), what filters. When a user says "show me overdue work orders and today's attendance," the voice agent doesn't invent a new UI — it composes the main content area from two registered View definitions, each one still built and reviewed the normal way. This is a shortcut to an assembled view, not a way to skip designing views in the first place.

This gets its own full Section 3.1 spec (including the H.1 design gate) in its own turn on the roadmap; it is not assumed to work by just being described here.

### 2.3 Multi-tenant model

Already decided in `IMPLEMENTATION_PROMPT.md`: `Organization` becomes first-class, every tenant table gets `organizationId`, RLS is extended with an org dimension layered on top of the existing role dimension. This plan does not re-decide that; every new feature's data model (Section 3.1.D) must include `organizationId` on every new table from day one — retrofitting it later is the expensive path.

### 2.3a Tenant isolation tiers — added 2026-09-21

Shared-schema RLS (§2.3) is the default for every tenant, and stays the default. It is not the only tier offered, because some clients (regulated industries, large enterprise, data-residency requirements) will demand physical separation, and the product needs an answer that doesn't require re-architecting when that happens.

| Tier | What it means | When offered |
|---|---|---|
| **Tier 1 — Shared schema + RLS** (default) | One Postgres instance, one schema, `organizationId` + RLS on every table, as already decided. | Every client, by default. |
| **Tier 2 — Schema-per-tenant** | Same Postgres server, but the tenant gets its own schema (namespace); identical table structure, routed by connection/`search_path`. | A client wants physical separation without a dedicated server. |
| **Tier 3 — Database/instance-per-tenant** | Fully separate database, potentially a separate region. | Enterprise/regulatory clients requiring data residency or non-comingling guarantees. |

**The architectural move that makes this safe to defer:** a **tenant registry** (which tier, which connection info, which region, per `organizationId`) sits behind a connection-resolver — the equivalent of generalizing the existing `attachRlsDb` middleware pattern to attach the *correct* client (shared/RLS, schema-scoped, or a dedicated database connection) per request, based on the registry, not a hardcoded assumption of one shared client. Business logic and Action Registry handlers (§2.2.1) never know or care which tier they're talking to. Moving a client from Tier 1 to Tier 2/3 later becomes a scripted data migration (provision new schema/DB → copy that org's rows → verify → repoint the registry), not a rewrite — build the resolver now, build the migration runbook once the first Tier 2/3 client is actually sold, not before.

**Implementation status — verified against the running system 2026-09-28 (Opus Pass-2 F01). Designed, not yet implemented:** the live database has 0 RLS policies and RLS enabled on 0 of 116 tables; the backend connects as `postgres` (BYPASSRLS); `RLS_DATABASE_URL` is not set in `docker-compose.yml`; the RLS claims carry no `organizationId`; and 103 of 104 tenant tables default `organizationId` to `"default-org"`, so a save that forgets the organization silently lands in a shared default instead of failing. **Deeper finding, 2026-09-30 (code-grounded audit, `RESILIENCE-AND-SCALE.md` §3.1 item 3):** isolation is missing in the data model and the queries as well as the database policies. The employee number is a global primary key with 21 foreign keys and 157 cascade-delete keys hanging off it; login is hard-wired to `default-org`; about 95% of 844 queries carry no organisation filter; and the payslip controller uses its own unfiltered client. So the fix is a data-model change (the key must include the organisation) with a migration plan, not only policies. **No data is exposed today** — the system has exactly one organization and effectively no data — but this must be fixed before a second tenant or real payroll data. Done so far: the RLS client now **fails closed in production** (refuses to start without `RLS_DATABASE_URL`; test `tests/hrms/rlsFailClosed.test.ts`). Remaining, as Core roadmap item 1: create the `erp_app` role in the self-hosted DB and set `RLS_DATABASE_URL` in Compose; add `organizationId` to the token and RLS claims; generate org-scoped policies with `FORCE ROW LEVEL SECURITY` for every tenant table; remove the `"default-org"` defaults once every create path passes the org explicitly; add the cross-tenant test suite; and **prove multi-statement transactions stay atomic and claim-scoped under the RLS client** (it wraps each query in its own transaction — test before Payroll Run, F20).

**Tenant-resolution contract (added 2026-09-24, merged audit — the trust boundary the tiers depend on):** (1) `organizationId` is derived only from the verified authentication token, never from a client-supplied value. (2) The RLS session variable is set per transaction (`SET LOCAL`), never on a pooled connection that outlives the request. (3) Tier 2 isolates by `search_path` per request; a missing or unresolvable tenant **fails closed** — there is no fallback to the shared client. (4) The tenant registry lives with its own credentials, encrypted, rotated, and is not readable by tenant-facing code. (5) **Prisma caveat, verify before selling any Tier 2/3:** one client per tenant at scale exhausts memory and connection pools. Prototype an LRU-bounded client/pool manager (or a thin raw-`pg` router for Tier 2/3 only, Tier 1 keeping one shared client) and measure it — this is a prototype gate, not a reason to abandon Prisma. (6) A cross-tenant and wrong-schema negative-test suite runs on every deploy for every tier. (7) Per-tenant quotas, statement timeouts and pool caps stop one tenant starving the shared database; every tenant table carries composite indexes led by `organizationId`.

### 2.3b Cross-System peer-sync — how buying more than one System pays off, added 2026-09-21

Per §1.1's reframing: the efficiency gain from buying multiple Systems is **automatic data reflection between them**, not finer-grained pricing. Concrete case: HRMS's Payroll and a future Billing/Accounting System's ledger. Neither requires the other to deliver complete value — HRMS alone gives full payroll (payslips, statutory compliance, bank file); Accounting alone works with manually entered payroll journal entries — but with both active, a payroll run should auto-post as ledger entries with zero manual re-entry.

**Mechanism — domain events, not direct calls between Systems:**
1. Each System publishes domain events for anything another System might care about (e.g., HRMS emits `PayrollRunCompleted`). A Postgres outbox table + worker is sufficient at this scale; no message-broker infrastructure needed yet.
2. A subscriber handler per event type checks the target org's `entitlements` (§1.1) before acting — if the org doesn't hold the receiving System, the handler no-ops.
3. Every synced record carries provenance (`sourceSystem`, `sourceRecordId`) and an idempotency key, so re-processing an event never double-posts and any user can trace a record back to what produced it.
4. This is the same shape as a future third-party integration (e.g., syncing payroll into a client's external accounting software) — one more subscriber to the same event, internal or external.
5. Batch vs. real-time is decided per event pair based on how time-sensitive it actually is (payroll-to-ledger is naturally per-pay-run, not real-time-critical); don't default to real-time everywhere.

**Event delivery contract (added 2026-09-24, merged audit — events are public internal contracts):** every event has a typed, **versioned envelope** (event id, name, schema version, producer System, `organizationId`, occurredAt, idempotency key, payload) listed in an **Event Catalog** with owner and allowed consumers; delivery is at-least-once with consumer-side idempotency; **retry with exponential backoff, a max-attempt limit and a dead-letter queue**; ordering guaranteed per aggregate only; a replay tool and a periodic **cross-System reconciliation job** catch silent drift; subscriber failure never blocks the publisher or other subscribers; lag, DLQ depth and reconciliation diffs are alerted on. A `pseudonymized` flag on personal-data references lets erasure requests propagate without breaking immutable ledger entries (§2.18).

### 2.3c Internal sub-module dependencies — a DAG of contracts, not raw table access

Within one System (e.g., HRMS's Attendance → Payroll, Leave → Payroll, Payroll → Exit), sub-modules genuinely depend on each other's output — this is real and doesn't go away just because §1.1 sells the System as one unit. The discipline that keeps this from becoming spaghetti: **a sub-module depends on another sub-module's declared, typed interface, never its raw tables** — e.g., `PayrollService` calls `AttendanceService.getPayPeriodSummary(orgId, employeeId, period)`, never queries `AttendanceRecord` directly. Two categories:
- **Hard dependency** (no reasonable substitute) — the two sub-modules are just wired together; no packaging decision needed since both ship in the same System regardless.
- **Soft dependency** (a manual/degraded substitute is realistic) — worth building the fallback anyway even without a packaging reason, since it also covers clients with non-standard data sources (e.g., a client whose attendance is tracked in an external biometric system, feeding the same `getPayPeriodSummary` interface manually).

This same contract discipline is also what makes a sub-module's logic callable identically by the Action Registry (2.2.1), the CLI (2.4), and voice (2.5) — one clean interface, three callers, not three implementations.

### 2.4 CLI architecture — "control the app from a terminal"

**Decision: oclif**, not a hand-rolled parser, not Commander.

Reasoning: Commander.js is the more popular choice for a single simple CLI, but this product's whole business model is "modules." oclif is purpose-built for a CLI made of independently loadable plugins — which maps directly onto the module system: `@globalerp/cli-core` ships with every install, `@globalerp/cli-manufacturing` is a separate npm package/plugin that only loads (and only works, per 2.2's server-side check) if the org's entitlements include manufacturing. One CLI binary (`gerp`), plugins toggle by license, exactly like the product itself.

Shape:
```
gerp auth login
gerp workorder create --part "Flange-204" --qty 500 --due 2026-10-01
gerp workorder list --status open
gerp attendance mark --employee E-1042 --status present
gerp voice start          # opens a live voice session (see 2.5)
```
Every CLI command is a thin wrapper that calls the same REST/RPC API the frontend calls — never a separate code path with its own business logic. This is a hard rule: **duplicate business logic between CLI and UI is a bug, not a shortcut.**

### 2.5 Voice control architecture — "control the app using AI voice"

**Superseded 2026-09-21.** The original decision below (Gemini Live API as the target provider) is replaced because it fails a requirement stated explicitly and non-negotiably: **no tenant's voice data leaves the org's own infrastructure by default.** Routing every voice command through a third-party cloud API is disqualifying regardless of price, not just a cost tradeoff — kept below, struck through in spirit, for the reasoning trail.

**New decision: self-hosted by default, on every tier, not just for enterprise clients.** Researched current (Sept 2026) open/self-hostable options before deciding, not from memory:

| Option | What it is | Self-hostable / license | Fit |
|---|---|---|---|
| **Kyutai Moshi** | Genuinely open, full-duplex (real-time, interruptible) speech-to-speech foundation model — processes audio directly, not a STT→text→TTS pipeline. Sub-200ms latency claims. Actively developed (Pocket TTS Jan 2026, more languages by April 2026). | Open weights, run yourself. | Closest single-model match to what Gemini Live does, entirely in-house. **English-primary today** — multilingual variants in development, not yet mature. |
| **Ultravox** (0.7) | Open-weight speech-to-speech model, holds up on real multi-turn conversational benchmarks. | Open weights. | Alternative to Moshi, worth a bake-off against it. |
| **Orchestrated open pipeline** (self-hosted Whisper STT + an open LLM with function-calling, e.g. Llama/Qwen family + open TTS, e.g. Kokoro/Chatterbox) via **LiveKit Agents**, **Pipecat**, or **Dograh AI** | Not one model — a real-time orchestration framework wiring together best-of-breed open components. Dograh AI (BSD-2-Clause) is explicitly built for this: "connecting locally hosted TTS models... with STT and LLM components into a complete voice agent pipeline, without routing any data through third-party APIs." LiveKit Agents has native Model Context Protocol tool support, mapping directly onto the Action Registry (2.2.1). | All open-source; components self-hosted. | More moving parts than a single full-duplex model, but far more flexible — swap in a multilingual STT/LLM (relevant given the product's India-market user base needing Hindi/regional-language support, which Moshi doesn't yet cover well) without waiting on one vendor's roadmap. |
| ~~Gemini Live API~~ | Full conversational, multimodal, native function-calling, hosted by Google. | Proprietary, hosted-only. | **Rejected** — sends tenant audio/data to a third party by design, regardless of cost. Kept only as a documented, explicitly opt-in downgrade a specific client could request, never a default for anyone. |
| Browser `Web Speech API` | Browser-native STT, previously proposed as a free Phase 0 fallback. | **Caution, not actually private by default** — in most Chromium-family browsers, `SpeechRecognition` sends audio to the browser vendor's own cloud service unless the browser/OS specifically offers on-device recognition. Do not treat this as a privacy-safe option without verifying the specific browser/mode. | Not used as the default path; self-hosted Whisper (below) is the correct free, actually-private STT choice instead. |

**Decision:** default target is a **self-hosted pipeline** — evaluate Moshi and Ultravox directly, and the LiveKit/Pipecat/Dograh-orchestrated Whisper+open-LLM+open-TTS approach, before committing to one; none of this data ever needs to leave the org's own infrastructure (or, for cloud-hosted deployments, the product's own hosted LLM/inference, never a third party's). Given the product's multilingual requirement (§ user base spans Indian regional languages, not English-only), the orchestrated pipeline is the likely winner over a single full-duplex model like Moshi today, specifically because Whisper's multilingual STT is mature while Moshi's is not yet — revisit once Moshi's multilingual checkpoints mature.

**Two-tier dispatch, layered on top of whichever self-hosted pipeline is chosen** (adopted from a parallel architecture discussion, 2026-09-21): a fast, deterministic "System 1"-class decision model (evaluated separately: open, Apache-2.0-licensed candidates exist — e.g. Laya, Von — self-hostable, sub-100ms, typed decisions rather than generated text) can sit in front of the conversational pipeline above as an optional **Tier 1**, handling known, single-action commands near-instantly and cheaply; the conversational pipeline (Moshi/Ultravox/orchestrated) becomes **Tier 2**, handling anything Tier 1 doesn't confidently recognize — genuinely novel phrasing, or **multi-step compound requests** ("schedule an interview with X, email Y, at this time, and send an approval"), which require planning/decomposition into an ordered sequence of Action Registry calls that a single-shot Tier 1 decision model cannot do by design. Both tiers resolve to the exact same typed Action Registry entries (2.2.1) — this is an optional latency/cost optimization layered on top of the self-hosted Tier 2, not a replacement for it, and can be added after Tier 2 alone is working.

**Recommended rollout, self-hosted-first:**
1. **Now:** self-hosted Whisper (STT) + an open LLM with function-calling against the Action Registry + open TTS, orchestrated via LiveKit Agents or Pipecat — a real, working, fully private voice loop from day one, not a placeholder.
2. **Once the command set stabilizes:** add a Tier 1 fast-path (Laya/Von-class model, fine-tuned on the product's actual Action Registry schema and real command phrasing) in front of it for the highest-frequency commands, for latency and cost, not for capability the pipeline lacked.
3. **Function-calling contract unchanged:** whichever component is active at either tier, voice commands resolve to the exact same typed Action Registry entries the CLI (2.4) uses — one "intent → API call" mapping shared by voice, CLI, and any future chat interface, so business logic is never duplicated a third time.
4. **Gemini Live / any hosted provider stays available only as an explicit, client-requested opt-in** for a specific tenant who accepts the trade-off — never the default, never silently enabled.

**Deployment modes and data boundaries (added 2026-09-24, merged audit — "self-hosted" is not one thing):** (1) *Tenant-managed* — inference on the tenant's own infrastructure; (2) *GlobalERP single-tenant hosted* — dedicated inference for one tenant; (3) *GlobalERP multi-tenant hosted* (default for cloud tenants) — pooled inference operated by GlobalERP itself, never a third party. For each mode the contract states audio/text/model routing, subprocessors (none by default), residency and retention. **AI inference residency rule** (voice, the AI support agent, agent runs, any LLM narration of forecasts): no tenant data goes to an external model provider unless that tenant opts in, in writing, for a named workload.

**Language requirements (recorded 2026-09-28 — stated by the owner earlier, never written down until now, F11):** (1) a user may speak English, Hindi, Marathi or a mix (e.g. Hinglish); (2) every request resolves to the **same language-neutral Action** — "Ravi ki attendance mark karo" and "mark Ravi's attendance" run the identical `attendance.mark`; (3) **the spoken reply comes back in the language the user used**; (4) screens stay in the user's chosen UI language. The voice bake-off (§7 item 1) must include per-language acceptance tests (English, Hindi, Marathi, code-switched) and must verify that the chosen text-to-speech actually speaks Hindi and Marathi well before a pipeline is picked — this is not assumed for Kokoro/Chatterbox.

**Audio and transcript lifecycle:** raw audio is ephemeral (processed in memory, not stored) unless a tenant enables recording for a named purpose. The audit log stores **intent + typed parameters + authenticated session + confidence**, not the raw transcript. Where a transcript must be kept, it is redacted (identifiers, salaries, third-party names, secrets), stored apart from the audit log, access-restricted, retention-limited and deletable under §2.18.

**Cost tiering (§1.2.4, corrected 2026-09-28):** voice is metered **per voice-minute** across the whole pipeline (speech-to-text → intent → text-to-speech); Tier 1 only makes the middle step cheaper and faster. During the HRMS POC, voice covers the small named command set in §0.4a(4) only. GPU sizing, concurrent streams per GPU, and media transport (WebRTC vs WebSocket) must be measured in the bake-off (§7 item 1) before any price is quoted — the "sub-200ms" figures quoted for Moshi are vendor claims, not measurements.

**Failure UX and safety:** define a voice degradation state machine before voice reaches any tenant — audio confidence score, inline disambiguation ("Did you mean X or Y?"), an instant visual fallback drawer, and a typed-command fallback. High-risk Actions (`riskClass`, §2.2.1a) require step-up confirmation. Tier-1 prompts inject only the Action subset relevant to the user's role, route and state (context pruning) so the schema fits the fast model's token budget. Voice and agent inputs are untrusted: an **AI gateway** performs prompt-injection screening, per-agent tool allow-lists, parameter validation and row-level authorization after tool selection; adversarial injection tests belong in the security checklist.

Sources: [Open-source self-hosted real-time voice alternatives (search summary, 2026-09-21)](https://www.eesel.ai/blog/gpt-live-1-alternatives), [Kyutai — open-source real-time voice AI](https://kyutai.org/), [kyutai-labs/moshi](https://github.com/kyutai-labs/moshi), [Dograh AI open-source voice pipeline](https://www.dograh.com/feeds/blog/open-source-ai-voice-generator), [LiveKit Agents / Pipecat / Vocode comparison](https://techsy.io/en/blog/best-open-source-voice-agent-frameworks), [Ultravox open-weight speech-to-speech](https://www.assemblyai.com/blog/openai-realtime-api-alternatives). Original (superseded) pricing research: [Gemini pricing in 2026 (CloudZero)](https://www.cloudzero.com/blog/gemini-pricing/), [Google Gemini pricing vs OpenAI (Solvimon)](https://www.solvimon.com/pricing-guides/openai-vs-gemini).

### 2.6 AI & Hardware Integration — computer vision, sensors, and physical devices

This is its own architectural layer (Section 1's third pillar), not bolted onto Manufacturing, because it has a shape none of the business modules share: it ingests continuous, untrusted, high-volume data from physical devices instead of discrete user actions. Get the ingestion boundary wrong once and every downstream module inherits bad data.

**What this layer owns:**

| Capability | What it does | Feeds |
|---|---|---|
| **Device registry** | Every physical thing the system talks to — a camera, a PLC, a vibration sensor, a barcode/RFID reader, a biometric terminal (the existing HR eSSL integration becomes a `Device` row under this same model, not a separate one-off) — is one row: serial, type, org, linked Machine (if any), last-seen heartbeat, registration status. | All rows below |
| **Computer vision — QC inspection** | A camera at an inspection station captures a part image; a vision model flags surface defects, missing features, or (where the camera/lens setup supports it) dimensional deviation against the ±0.005mm tolerance the ARC Enterprises spec calls for. Result becomes a `VisionInspectionResult`, which feeds the `QualityInspection`/NCR record a human still reviews — **the model assists, it does not auto-reject a part without a human-visible reason.** | Quality Inspection (Manufacturing) |
| **Computer vision — counting/tracking** | Parts-per-hour counting on a line, or presence/absence checks (e.g. "is the fixture loaded"), lower-stakes than defect detection and a good first CV feature to ship. | Work Order progress, OEE |
| **Sensor ingestion (IoT/PLC/MTConnect)** | Machine uptime, cycle time, vibration/temperature time-series. This is the shop-floor data collection the whole product exists to enable — replacing a whiteboard with real numbers. | Machine (Manufacturing), Maintenance Alerts |
| **Predictive maintenance alerts** | A rule or model watching sensor time-series for drift (e.g. rising vibration trend) raises a `MaintenanceAlert` linked to a Machine, before a breakdown, not after. | Machine & Tooling (Manufacturing) |

**Cost-minimized tooling decision, same principle as voice (Section 2.5) — verify current pricing before building, don't assume:**
- **Computer vision:** default to **open-source, self-hosted** models (Ultralytics YOLO family for object/defect detection, OpenCV for classical image processing) run on commodity hardware or a small GPU box near the shop floor, rather than a per-image cloud vision API — at CNC-shop inspection volumes, a cloud vision API's per-call cost compounds fast, while a self-hosted model has a one-time setup cost and near-zero marginal cost per inspection. Revisit only if accuracy on ARC's actual parts proves inadequate after a real trial.
- **Sensor ingestion:** MTConnect (open standard, no license fee) where the machine controller supports it; a lightweight custom adapter (Modbus/OPC-UA) otherwise. No commercial MDC platform license needed at this stage — see the earlier open-source manufacturing research (OpenMES, TrakHound Community) for reference adapters.
- **Device ingestion API is the only path in.** No CV model, sensor, or scanner ever writes to a business table directly — everything lands in the ingestion layer first (device-identity check, payload validation, then handed to the normal business-logic service), exactly like the flow diagram in the [Architecture Map](https://claude.ai/artifact/2AedhqZxsBQtHB59TxPHAt) shows. This is a security boundary, not just tidiness: a compromised or spoofed device must never be able to reach a table it isn't the registered source for.

**Roadmap placement:** see Section 4.3 (new) — this layer's features are built *after* the Manufacturing core (Machine Master must exist before a sensor can attach to one; Quality Inspection must exist before a vision result can feed it).

### 2.7 Diagramming and design tools — decided, open source, free

Three tools, three jobs, no overlap:

| Job | Tool | Why this one |
|---|---|---|
| ER diagrams, flow diagrams, sequence/state diagrams, per feature | **Mermaid** | Text-based, lives in the same file as the spec it describes (or rendered in a review artifact like the one linked at the top of this document), zero setup, zero drift between diagram and doc, renders natively in Claude artifacts and in GitHub markdown. |
| Freeform process maps, especially ones shared outside engineering | **draw.io / diagrams.net** | Already proven in this project — the export-customs-flow diagram already exists as a draw.io file. Free, open source, desktop + web + VS Code extension. Use when a diagram needs manual arranging Mermaid's auto-layout can't produce, or when a non-technical stakeholder needs to open and annotate it directly. |
| UI/UX wireframes and screen mockups — exact button placement, layout, design system | **Penpot** | Open-source Figma alternative (self-hostable, or free at penpot.app). Neither of the above tools can show what a screen actually looks like — Penpot is where "where will the buttons be" gets answered before any UI code is written, per the design gate in Section 0.3. |

No paid design tool seat is required anywhere in this plan.

### 2.7a Design system and artifact hygiene (added 2026-09-24, merged audit)

A real, **lint-enforced** design system already exists: `docs/DESIGN-SYSTEM.md` — shadcn/ui primitives, a token layer (`aesthetic.css` over `theme.css`), role-based typography, semantic status colours, and `npm run lint` failing on raw hex, arbitrary sizes and arbitrary radii. Every Penpot wireframe and every §3.1.H spec must use its tokens and roles; a screen that needs something the system lacks proposes an addition to the system, it does not bypass it. **Gate artifacts live in the repository** (Mermaid/draw.io exports, wireframe links and review sign-offs, versioned) — a chat-hosted artifact is a viewing aid, not the record.

### 2.8 Backend platform — final decision: stay on Supabase

This was reopened mid-conversation (Appwrite added native PostgreSQL at their Init 2026 event, which removed the original objection to it) and then closed again. Recording the full reasoning so it isn't re-litigated per feature:

- **Supabase's license is confirmed clean:** Apache 2.0 for the core, MIT for GoTrue (auth) and PostgREST, Apache 2.0 for Realtime and Storage — fully compliant with the license policy in 2.10.
- **Appwrite is a real, legitimate platform** — single cohesive self-hosted stack (one Docker Compose vs. Supabase's multiple containers), and self-hosting either one on an India-region VPS solves the "single service, data-in-India" goal equally well.
- **The deciding factor: maturity, given "no problem later on" was the explicit priority.** Appwrite's native-Postgres option is brand new (launched this year, Init 2026). Supabase's Postgres+Auth+RLS stack is what's **already running in production** with your actual schema and actual RLS policies. Migrating a live business system onto another platform's newest, least-battle-tested feature is the opposite of "no problems later."
- **Decision: keep Supabase.** If India data residency becomes a hard requirement, self-host Supabase on an India-region VPS rather than migrate platforms — this achieves single-vendor control and residency without touching a working Prisma schema.
- Appwrite's specific good ideas (unified Messaging system, dead-simple single-container deploy) are noted as reference, not adopted as infrastructure.

### 2.9 Prebuilt components & tools ledger

Every third-party platform/tool evaluated during this planning pass, so nobody re-researches the same thing twice:

| Tool | Verdict | Why | Where it's used |
|---|---|---|---|
| **Supabase** | **Adopted** (already in use) | See 2.8. Apache 2.0/MIT, mature, already in production. | Core data/auth/storage layer |
| **Appwrite** | Evaluated, not adopted | See 2.8. Good platform, but native-Postgres is too new to bet a live business system on yet. | Reference only |
| **Activepieces** | **Resolved provisionally 2026-09-24 (merged audit; 5 of 7 auditors flagged the ambiguity): §2.15's native engine is the sole internal automation runtime.** Activepieces is retained only as an optional library of connectors ("pieces") for genuinely external services that an Automation step may call — never the executor. The owner may reverse this. | MIT license — freely embeddable/resellable in a SaaS (n8n's "Sustainable Use License" forbids reselling as SaaS; Windmill is AGPLv3, see 2.10). This row predates §2.15's own bespoke Trigger/Action/Automation/RunLog model built directly on the Action Registry, and it was never stated whether Activepieces is meant to be the execution engine underneath §2.15, is superseded by it, or serves a narrower still-live purpose (flagged 2026-09-23, `~/Downloads/GLOBALERP-PLAN-AUDIT-Claude-Pass1.md` finding F7). | External-service connectors only, behind §2.15's Credential model |
| **oclif** | **Adopted** | See 2.4. | CLI |
| ~~Gemini Live API~~ | **Rejected as default** — self-hosted pipeline is the adopted voice layer | See 2.5 (corrected 2026-09-23 — this row previously said "Adopted as default," contradicting §2.5's 2026-09-21 reversal; see F1 in the audit above). Kept only as a documented, explicit opt-in a specific tenant could request. | Not used by default; §2.5's self-hosted pipeline is the voice control layer |
| **OfficeCLI** (`iOfficeAI/OfficeCLI`) | **Adopted** for document generation | Apache 2.0, 30.8k stars, actively developed. AI-agent-native control of Word/Excel/PowerPoint — real editable Office files instead of hand-rolled PDF/HTML-to-doc generators. Has MCP server integration, so it can be called directly as a tool, not just used inside another app. | Replaces the jsPDF/HTML-to-PDF generators in offer letters, NDAs, exit forms, vendor forms, and Excel-style table exports |
| **browser-use** (`browser-use/browser-use`) | **Adopted, narrow use only** | Apache-family license, 97k+ stars, lets an AI agent literally drive a browser. **Not used for the product's own voice control** (the Action Registry is faster and doesn't depend on screen-scraping code we already own) — used only for controlling *third-party* web apps that have no API, e.g. driving Penpot's own web UI to build a wireframe on the user's behalf. | Operating Penpot (2.7) when a wireframe needs to physically exist in the user's own Penpot account |
| **AionUi** (`iOfficeAI/AionUi`) | Evaluated, not pursued further | Apache 2.0, 32.9k stars — a genuinely good open-source "Cowork" desktop app wrapping OfficeCLI with 30+ AI-model support. Does have voice **input** (mic button, live-streaming STT via Deepgram/OpenAI presets, Cmd/Ctrl+M shortcut) but no spoken output and no full-duplex live conversation. Fixing that gap was assessed and explicitly deprioritized by the user ("leave the live document editing, it's a waste of time — I'll just use NotebookLM"). Real validation, though: even a well-funded, actively-developed competitor hasn't closed the voice-conversation gap — that's the Dynamic View Composer's actual market opening. | Not integrated; noted as competitive validation only |
| **Feynman** (`advaitpaliwal/feynman`) / **LangChain `open_deep_research`** | Evaluated, pattern validated, not adopted as a framework | Both are real open-source multi-agent research pipelines (researcher/reviewer/writer/verifier roles, source-grounded citations) — exactly the "research team" pattern requested. Not installed separately because the same pattern is already available directly via this session's Agent tool and its specialist personas (software-architect, security-engineer, ai-engineer, database-optimizer, etc.) — see 2.12. | Validates the research protocol in 2.12 |
| n8n | Rejected for embedding | Fair-code "Sustainable Use License" explicitly prohibits reselling as part of a hosted SaaS. | Reference/UX ideas only |
| Windmill | Rejected for embedding | AGPLv3 — see the license policy in 2.10; legally risky to run as an embedded service in a closed-source product. | Reference/UX ideas only |

### 2.10 License policy (standing rule, every future tool/reference decision)

- **OWNER RULE, 2026-09-30 — any licence is acceptable if we can sell the product commercially with no legal trouble.** (An earlier draft of this rule said "MIT or Apache only"; the owner widened it the same day.) The test is legal safety for a commercial product that we deliver both as hosted SaaS and as a self-hosted install, not the licence's name. Every open-source component falls in one of three tiers:
  - **GREEN — adopt freely, keep the attribution:** MIT, Apache-2.0, BSD-2/3, ISC, Zlib, 0BSD, Unlicense/CC0, the PostgreSQL licence.
  - **AMBER — allowed with conditions, and a one-time lawyer sign-off:** MPL-2.0, LGPL, EPL-2.0, CDDL. Use them unmodified, as a separate process or a dynamically linked component, kept out of our proprietary source files; if we change the component's own files we publish only those changes; ship the notices. **Hosted SaaS and self-hosted delivery are different:** giving software to a customer's own server counts as distribution, and that is when copyleft duties apply, so every amber component is assessed separately for each delivery mode.
  - **RED — never in the product; idea-only:** GPL, AGPL, SSPL, BSL, Elastic, "fair-code" and other source-available or non-commercial licences, licences that forbid competing products or multi-tenant use, required watermarks, and code with no licence. We study behaviour and documentation and build our own.
  - **Paid components** (for example a vendor's commercial edition or licence key) are allowed if we buy the right licence; the cost goes in the feature's spec so the owner decides.
  For everyday workplace functions: either a feature-rich green or amber integration, or we build it ourselves. A project whose GitHub label reads "no standard licence" is open-core: read its LICENSE file, and never copy from the folders it reserves. A permissive project that is dormant (no push in two years), archived, or thin is a reference, not a foundation.
- **Does using GPL/AGPL force us to open-source our software? (asked by the owner 2026-09-30; full table in `RUNBOOKS-AND-SELF-REPAIR.md` §1; not legal advice.)** Combining GPL/AGPL code into our program (linking it, copying from it) does force it: that case is never allowed. Running an unmodified GPL/AGPL program as a genuinely separate program that we talk to over a network call is, on the usual reading, not combining, but "separate versus combined" is a legal judgment, delivering it to a customer's server obliges us to hand over that program's source and licence text, AGPL lets network users ask for its source, and unexplained GPL/AGPL items stall enterprise questionnaires and acquisitions. So **red stays red inside the product.** Tools that only our own engineers use and that we never ship, bundle or expose to customers (for example an internal Grafana dashboard) may have any licence, recorded as "internal only" and confirmed once by the lawyer. Compliance is built in early, not left until we are big: the scan, register, notices file and lawyer review below.
- **Licence hygiene, so a slip cannot become legal trouble (owner rule, 2026-09-30).** (1) A licence and SBOM scan runs in CI on every build and fails on any red component; amber components need an approved entry in a third-party register. (2) The register records, for each component: name, version, licence, tier, where it is used, whether modified, delivery modes affected, who approved it and when. (3) A third-party notices file ships with the product and is shown in the About screen. (4) We never paste code from red or unlicensed sources, and we never ask an AI tool to reproduce a specific red project's code (§2.10 clean-room note below). (5) A one-time review by a software-licensing lawyer covers every amber item and the self-hosted delivery terms before general availability. (6) Customer contracts state that third-party components carry their own licences.
- **MIT / Apache-2.0 projects:** freely copy, adapt, or embed. Keep the license/attribution file as required. Verified live 2026-09-30: InvenTree (MIT), the Frappe *framework* (MIT), browser-use (MIT), Supabase (Apache-2.0), OfficeCLI (Apache-2.0), AionUi (Apache-2.0); Activepieces and Stirling-PDF **only outside their proprietary folders** (both are open-core: the root file is MIT with carve-outs; Activepieces keeps `packages/ee/` and `packages/server/api/src/app/ee` proprietary, Stirling-PDF keeps `app/proprietary/`, `app/saas/` and `engine/` proprietary; never copy from those folders). **Corrected 2026-09-30:** *Ever Gauzy* is AGPL-3.0 and *Twenty CRM* is mostly AGPL-3.0 with commercial enterprise files, so both move to the idea-only bucket below (the plan listed them here in error). **Corrected 2026-09-28 (checked via the GitHub licence API):** the Frappe *applications* are not permissive — `frappe/hrms` GPL-3.0, `frappe/erpnext` GPL-3.0, `frappe/lending` GPL-3.0, `frappe/crm` AGPL-3.0, `frappe/lms` AGPL-3.0, `frappe/gameplan` AGPL-3.0; Odoo Community is LGPL-3.0.
- **AGPL / GPL projects (Carbon, Windmill, most self-hosted MES tools):** **do not read their source and port "similar" functions** — this was the original instinct and it had to be corrected. AGPL specifically closes the "SaaS loophole": serving a *modified* AGPL work over a network obligates releasing the modified source. Worse, legal reviewers are explicitly skeptical of "clean-room reimplementation" claims when an AI did the reading, because the model was very likely trained on that same source — undermining the clean-room defense entirely. **The safe version:** study only the project's published docs, README, blog posts, and the observed behavior of the running app — never its source files — and design an independent implementation from that behavioral understanding. Same rigor as the Frappe reverse-engineering research, but the "ground truth" for an AGPL project must be its behavior and docs, not its code, or the clean-room claim doesn't hold.
- Every feature's Section 3.1 spec should note which bucket any reference material came from when it cites prior art.
- **Allow-list for research derived from GPL/AGPL products (added 2026-09-24, merged audit).** "Structure only" is operationalized as: **allowed** — entity names and cardinalities, state machines, feature checklists, business vocabulary, statutory concepts; **not carried into our specs** — field-level validation text, exact query text, or code paraphrased closely enough to be recognizable. Anything derived from AGPL source carries a provenance tag and is restated at design level. Whether to obtain a one-time legal review of the research method before the HRMS build consumes §6's inventory is the owner's decision (§7 item 17). **Consequence of the corrected licences (F18):** the CRM, LMS and Gameplan passes read DocType JSON from AGPL repositories, and the HR/ERPNext/Lending passes read GPL source. Every research file is to be tagged with its source licence; anything from these sources carries into specs only at the allow-list level above (entities, cardinalities, state machines, checklists, vocabulary, statutory concepts), restated in our own words.

### 2.11 Fast tooling (deployment ease + dev speed)

- **Bun** as the JS runtime/package manager for the eventual monorepo — faster installs and cold starts, drop-in compatible with existing Node code.
- **Turborepo** once the Action Registry implies a real monorepo (shared registry package, UI package, CLI package) — caches builds instead of rebuilding everything every change.
- Vite already uses esbuild in dev — effectively free, no action needed.
- Deployment ease itself is mostly already solved by the existing Cloudflare Pages + Render + Supabase choice (2.1/2.8); the remaining win is CI (GitHub Actions) auto-deploying on push to `main` so "deploy" stops being a manual step.

### 2.12 Research protocol for open architecture questions

For any future open question big enough to deserve more than one web search: dispatch multiple specialized agents in parallel (e.g. software-architect, security-engineer, ai-engineer, database-optimizer, performance-benchmarker — real available personas) at the same question, each producing an independent opinion, then synthesize. This mirrors the exact pattern validated by Feynman and LangChain's `open_deep_research` (2.9) without needing to install either — the capability already exists in-session. Reserve this for genuinely high-stakes/high-ambiguity questions (e.g. the Dynamic View Composer's internal architecture), not routine lookups.

### 2.13 AI Agents & Teams — "give them agents and teams inside it"

**Governing principle, stated up front because it changes how everything below is read (confirmed 2026-09-19, three capabilities coexist, none replaces another): dynamic rendering, manual editing, and live execution visibility are all present at once — this is not automation that removes the human, hides the normal UI, or hides its own work.** The goal is that the user does a *small amount of work* themselves and every *high-priority, critical, decision-based* item still reaches them for an actual decision — not that agents quietly run the business. Three concrete requirements follow directly from this and apply to every agent feature, not just the ones spelled out below:

1. **Every in-flight agent process can be interrupted by the human at any time**, not just reviewed after the fact. `AgentTask.status` gains an `interrupted` state, reachable from `queued`/`in_progress`/`awaiting_review` by an explicit human action (UI button, CLI, or voice: "stop that") — the task halts, its partial state is preserved and visible, and it does not silently resume.
2. **Manual editing through the normal app UI is never gated behind or replaced by the agent layer** — the same record an agent is working on can always be opened and edited directly by a human, the ordinary way, whether or not an `AgentTask` exists against it. The two are not exclusive: a human editing a record an agent is mid-task on is a real scenario, not an edge case to design around later — the agent's task should re-check state, not blindly overwrite a human's concurrent edit.
3. **Task execution is visible to the user live, in real time, not just as a before/after result.** When the system or an agent performs a task, the user watching sees it happen — live status/step updates as the task progresses (e.g. "Agent: checking stock → reserving material → releasing Work Order WO-2026-00048"), not a spinner that silently resolves. Mechanism: `AgentTask.lastHeartbeatAt` (already needed for hang detection, below) also emits a live update carrying the current step/status — over **Postgres LISTEN/NOTIFY relayed to the browser by Server-Sent Events** (corrected 2026-09-28: the self-hosted stack runs no Supabase Realtime service and the codebase has no realtime code yet, so this is a small new piece, not existing infrastructure); the UI subscribes and renders it in the right-hand drawer or main content area, per the Dynamic View Composer's addressable surfaces (2.2.2), or a dedicated Activity/Live Execution view. This isn't agent-only — the same live-progress pattern applies to any synchronous action that takes visible time (a bulk import processing 500 rows), not just autonomous agent work.

Requested directly: agents/teams as a real product capability, not just the voice layer talking to the Action Registry. Rather than design this from zero, this is adapted from **Colossal** (`Colossal_Agentic_Team_Implementation_Plan.md`, a separate prior project of the owner's, already planned and partially built/audited) — a genuinely-thought-through, already-validated agentic-team architecture. Provenance matters here: this is the owner's own prior work being reused across their own products, not a license question (2.10 doesn't apply to reusing your own IP).

**Core principle carried over unchanged, and it should govern every future agent feature here too:** don't claim an agent capability exists because something superficially similar is in the codebase — check whether it actually achieves the same goal, and if it doesn't, say so and design the real thing. Applied here: a `User` row is not an `Agent` (see below); an approval checkbox is not a review chain; a chat log is not cost governance.

**Data model (Prisma/Postgres terms, `organizationId`-scoped like every other table, per 2.3):**

```
Agent(id, organizationId, name, roleTitle, personaPrompt,
      reportsToAgentId → Agent [nullable, self-referencing — the real org chart],
      trustScore, status[active|probation|suspended], modelProfile, createdAt)

AgentSkill(id, agentId → Agent, skillKey /* matches an Action Registry skillTag (2.2.1a); System-level only —
           no Sub-Module licensing exists (1.1); a purchased System can ship an installable "skill"
           its org's agents can activate */, activatedAt, activatedBy → User)
           UNIQUE(agentId, skillKey)

AgentTask(id, organizationId, agentId → Agent, actionName /* the Action Registry entry
          this task is executing, 2.2.1 */, status[queued|in_progress|awaiting_review|
          approved|rejected|failed|interrupted], startedAt, lastHeartbeatAt, dueAt, outputSummary,
          riskTier[low|high], riskReasons, createdAt)
          INDEX(organizationId, status)

AgentTaskReview(id, agentTaskId → AgentTask, reviewerAgentId → Agent [nullable —
                null means a human reviewer — then reviewerUserId → User is REQUIRED; exactly one of reviewerAgentId / reviewerUserId is set, enforced by a CHECK constraint], verdict[approve|flag|request_changes],
                reasoning, createdAt)

AgentBudget(id, organizationId, agentId → Agent [nullable — null means an
            org-wide default], periodType[daily|weekly|monthly], limitUsd,
            currentSpendUsd, resetAt)
```

**Why `Agent` is its own table, not a flag on `User`:** a human and an AI agent share almost nothing once reporting lines, trust scores, and model profiles exist — cramming them into one table means every `User` query needs an `isAgent` filter and every human-only feature (password reset, login) has to remember to exclude agents. This exact mistake was caught and corrected in Colossal's own planning; inherit the correction, don't re-make the mistake.

**Deterministic task routing — a rules lookup, never an LLM's judgment call.** A task's required skill tags (drawn from its Action Registry entry) are matched against an agent's *activated* skills (`AgentSkill`); an agent is eligible only if it holds every required tag. Among eligible agents, tie-break by `trustScore`, falling through if over budget (`AgentBudget`) or at capacity. Routing must be structurally incapable of sending a task to the wrong specialist — this is a plain SQL query with an `ORDER BY`, never a model call, for the same reason blueprint/checklist selection is never LLM-freeform elsewhere in this plan.

**Heartbeat monitoring — the concrete fix for "how do we know an agent didn't just hang."** `lastHeartbeatAt` is written on a short interval while an agent is actively working; a scheduled sweep (same job-runner pattern as 4.1's other scheduled jobs) flags a task whose heartbeat has gone stale as hung rather than leaving it silently `in_progress` forever.

**Cost governance — directly serves the standing "keep cost minimum" priority:**
- Every AI call already flows through one place (per 2.1's stack); log `promptTokens`/`completionTokens`/`costUsd` there — a small, safe addition, not a new subsystem.
- `AgentBudget` enforces a real spend ceiling per agent or per org, per period; a sweep suspends an agent's `status` to `suspended` on overspend rather than letting cost run unbounded.
- **Cost tiering by role:** cheap models handle the routine leaf-level work; an expensive/more-capable model is used only on escalation (a review tier, or a flagged/rejected retry) — most calls resolve at the cheapest tier.
- **Sampled review, not blanket review — this is also where the "human decides the critical items" principle above becomes an actual mechanism, not just a stated intent:** every high-risk `AgentTask` (destructive action, low trust score, a prior rejection on that agent, or a human-forced flag) gets full review by a human before it takes effect; routine low-risk work is sampled (e.g. 1-in-4) rather than reviewed every time. The cost saving and the "humans decide what matters" principle are the same mechanism, not two separate features — risk tiering is what decides which items are "small work" (sampled, largely autonomous) versus "critical decision" (always surfaced), and it's adopted as-is from Colossal's own measured approach.

**Review chain — generalizes the security checklist's "confirm before destructive voice actions" rule (Section 3.1.J) into a real escalation pipeline** rather than one blocking dialog: an `AgentTask` walks its agent's `reportsToAgentId` chain upward, each tier logging a real `AgentTaskReview` verdict, before `status` can reach `approved`. **Escalation compression** keeps this affordable as the chain gets deeper: a direct-manager tier reads the actual proposed work; a higher tier reads a compressed summary of prior verdicts, not the raw work again; the top tier reads a compressed trust/rejection-pattern summary, not verdicts. Any `flag`/`request_changes` at any tier sends it back to the originating agent, visible as a real, logged rework loop.

**Council pattern — the concrete mechanics behind Section 2.12's research protocol.** For a genuinely ambiguous decision (not a routine task), multiple agent personas independently produce a structured, typed verdict (not free-form prose — a fixed schema makes disagreement mechanically detectable rather than requiring a second LLM call to "summarize the disagreement"), with **isolated fan-out** (no advisor sees another's output before all land, preventing one opinion wearing five hats) and a synthesis step. This is the exact mechanism 2.12 gestures at; it's now specified concretely enough to build.

**Skills marketplace tie-in (corrected 2026-09-24 to Systems-only):** a System (1.1) can ship one or more installable `AgentSkill` entries — buying `manufacturing` could mean an org's agents can activate a "QC triage" skill, tying the licensing model and the agent architecture into one purchase, not two separate systems that happen to coexist.

**Governance additions (2026-09-24, merged audit):** (1) `interrupted` is now part of the canonical state machine, with defined transitions from `queued`/`in_progress`/`awaiting_review`, persisted partial state and non-resume semantics; an interruption race-condition test is required. (2) An Action chain marked `multi_step` declares **compensating actions**; interrupting mid-chain runs them (a saga) rather than freezing half-written state. (3) `reportsToAgentId` forbids cycles and caps chain depth; reviewer roles and separation-of-duties are explicit (an agent cannot approve its own task). (4) `riskTier` is assigned by a deterministic rubric derived from the Action's `riskClass` (§2.2.1a), not judgment; the sampling rate is calibrated from measured rejection rates, not fixed at 1-in-4. (5) Stale-heartbeat tasks are auto-paused and the owner notified. (6) Human approvals are attributed to a person and session for non-repudiation.

**Not adopted from Colossal, and explicitly out of scope for now:** the workspace cross-project memory/learning-loop mechanism (Colossal §9/L4) — genuinely novel and valuable, but it's the least load-bearing piece and the most speculative; revisit only once the core agent/task/review/cost machinery above is real and in use.

### 2.14 Predictive analytics — grounded, never LLM-generated (added 2026-09-22)

**Governing constraint, stated by the project owner and now a binding architectural rule, not a preference:** predictive analytics must be based on ground reality, not "fancy LLM considerations." Researched against SAP Analytics Cloud, NetSuite SuiteAnalytics, Zoho Analytics/Zia, and Odoo's forecasting reports (full findings: `~/Downloads/PREDICTIVE-ANALYTICS-GROUNDED-Research.md`) — every credible vendor keeps the actual forecasting computation deterministic/statistical and never generative, and the research found the specific LLM failure mode well-documented: LLMs asked to analyze/forecast directly fabricate invented metrics and confident-sounding numbers not grounded in any source-of-truth system. Critically, RAG-style grounding (retrieving real facts) reduces hallucinated *facts* but does **not** by itself prevent hallucinated *computation* — the arithmetic itself has to stay outside the LLM's generative process.

**The binding rule:** the LLM and voice-agent layers may read, cite, and narrate an already-computed forecast — they may never perform or approximate the computation itself, and no UI/CLI/voice surface may present an LLM-generated number as a forecast. Every forecast, regardless of entry point (dashboard, voice query, chat), routes through the same registered Action Registry handler (§2.2.1) so voice and UI can never diverge into two different, differently-trustworthy answers to the same question.

**Five mechanisms the research found recur across every trustworthy implementation** — treat these as the acceptance bar for any forecasting feature, not just nice-to-haves: visible confidence intervals; explainability (plain-formula transparency for simple cases like Odoo's, factor-attribution for genuine ML); continuous backtested accuracy tracking (MAPE/WAPE/RMSE shown on an ongoing basis, not a one-time launch claim); logged human-override with actual measured impact (manual overrides often don't improve accuracy — that has to be measured, not assumed); and always showing the underlying data/method, never a bare conclusion.

**Sequencing — what to forecast first, grounded in what's actually real right now:** start inside HRMS's own already-real data, since Accounting/Inventory data doesn't exist yet (per §0.4's HRMS-first sequencing) and forecasting against placeholder data would itself violate the "ground reality" mandate: (1) attendance/leave pattern forecasting and leave-balance exhaustion, (2) payroll cost forecasting for the next run (arithmetic-first, matching NetSuite/Odoo's approach), (3) attrition/turnover risk as a simple, explainable classifier. Cash flow, inventory reorder points, and revenue forecasting wait until Accounting/Billing/Procurement data is real.

**Odoo's precedent is worth noting explicitly:** a zero-ML, fully-transparent formula (deterministic reorder-point arithmetic) is a legitimate, shippable v1 — 100% explainable by construction. This is the right way to sequence GlobalERP's own build: start simple and fully transparent, add genuine statistical/ML sophistication later, never skip straight to a black box.

### 2.15 Automations/Routines — a cross-cutting capability on top of the Action Registry (added 2026-09-22)

Researched against n8n (open source — read directly from source), Zapier, Make.com, Microsoft Power Automate, Zoho Flow, Salesforce Flow, and how Claude/ChatGPT's own scheduled-tasks feature works conceptually (full findings: `~/Downloads/AUTOMATION-WORKFLOW-ENGINES-Feature-Research.md`). This is "routines, automations, integrations, scheduled tasks, like in ChatGPT or Claude," as directly requested — a user-facing capability to build recurring or triggered multi-step actions, layered on infrastructure already decided rather than a new subsystem invented from scratch.

**The load-bearing finding: GlobalERP's Action Registry (§2.2.1) already solves the hardest part every other platform had to bolt on separately.** Because every Action Registry entry already carries `requiresModule`/`requiresRole` and is checked centrally regardless of caller (UI/CLI/voice), an Automation step defined as "call Action Registry entry X with params Y" inherits correct multi-tenant permission enforcement automatically — no bespoke automation-security model to design or audit.

**Minimum entity model, adopted:**
- **Trigger** — `{ type: 'schedule' | 'event' | 'manual', cronOrCadence?, eventName? (a §2.3b peer-sync/domain event), organizationId }`. Every platform researched converges on exactly these three trigger kinds — schedule/cron, event/webhook-or-poll, and manual/on-demand — with scheduling always modeled as one kind of trigger, never a separate subsystem.
- **Action (step)** — `{ actionRegistryName, paramBindings (literal or expression referencing prior step/trigger output), onError policy }`. Reuse Action Registry entries directly; do not invent a parallel action catalog.
- **Automation/Routine** — `{ id, name, organizationId, trigger, steps: Action[] (ordered, with optional condition/branch steps), version, active, createdBy }`.
- **Run Log** — `{ automationId, version, triggerSource, idempotencyKey, startedAt/stoppedAt, status, perStepData: [{step, input, output, status}] }`. **Per-step retention is non-negotiable** — every platform researched (n8n, Power Automate, Make, Zoho Flow) logs per-step input/output, never just an overall pass/fail; a Run Log below this bar would be a real regression against baseline.
- **Credential** — needed only for genuinely *external* integrations (not Action Registry calls); tenant-scoped, encrypted, and referenced **by name/indirection, never embedded** in the Automation definition — the pattern every platform researched uses without exception (n8n's `ICredentialType`, Power Automate's connection references, Salesforce's Named Credentials) specifically so a workflow definition is portable and a leaked definition never leaks a secret.

**Open decision, explicitly flagged, not resolved here:** should every step be a deterministic Action Registry call (the recommended default — matches every workflow-builder platform researched, and is the safer choice for payroll/ledger-adjacent automations), or should an open-ended "AI step" (Claude/ChatGPT-style — an agent turn with tool access, re-executed fresh each run) be allowed as a clearly-labeled exception? This directly mirrors the two-tier deterministic-vs-conversational split already adopted for voice (§2.5) — same shape of decision, applied to a different surface.

**Other findings worth remembering when this gets built:** Salesforce Flow's schedule-triggered flows run once per *batch* of matching records, not once per record — directly relevant to GlobalERP's likely first automations (e.g., HRMS: "daily, flag every employee with a negative leave balance"); and ChatGPT's distinct "monitoring" task kind (trigger-by-exception — only notify when something actually changed) is a concept worth adopting rather than defaulting every scheduled automation to "run and always report."

### 2.16 Non-functional requirements, reliability and security baseline (added 2026-09-24, merged audit — numbers are PROVISIONAL and are there to be measured against, then revised)

A "100x faster / more reliable" ambition is unfalsifiable without numbers. Provisional targets: API p95 ≤ 300 ms for reads and ≤ 800 ms for writes at the target scale; availability 99.5% through the HRMS POC and 99.9% at GA; **RPO ≤ 15 min, RTO ≤ 4 h** (verify what the chosen Supabase plan actually provides, then either meet the target by configuration or restate it); an automated restore drill each month into a scratch environment, with the evidence kept; tenant-level export tooling for Tier 1; load tests on every release. The concurrency/tenant-count target is set from the design-partner data (§1.2.6), not invented.

**Topology (updated 2026-09-28).** The running system is self-hosted Docker Compose (§2.1), with app and database on the same machine, so the earlier Singapore/Mumbai split no longer applies. The rule stands for any hosted SaaS deployment: compute and database in the same region. Verify which regions each provider actually offers and measure the real latency before deciding (options: co-locate in an India cloud region, or an India VPS running self-hosted Supabase per §2.8). Open, §7 item 16.

**Observability.** Structured logs with a trace ID carried UI → Action → DB → job → event; error tracking; SLIs/SLOs for API latency and error rate, queue lag, job success, event delivery/DLQ depth, voice latency, agent hangs, DB saturation; per-tenant health and per-tenant **cost** telemetry (§1.2.5); alerting and a status page.

**Production profile (added 2026-09-28, F06).** The Compose file currently runs `NODE_ENV=development` (deliberately, so cookies work over plain-HTTP LAN) and connects the backend as `postgres`. Before real payroll data: HTTPS on the LAN proxy so cookies can be `secure`, `NODE_ENV=production` (which now also forces RLS, §2.3a), the backend on the least-privilege `erp_app` role, and backups switched on.

**Security baseline.** MFA (TOTP) for admin and payroll roles by GA; SAML/OIDC + SCIM as an enterprise-tier item; encryption at rest and in transit; secrets management; field-level encryption and role-based masking for salary, bank, and identity-document fields (§2.18); rate limiting; dependency and licence scanning plus SBOM in CI with a CVE threshold; a penetration test before GA; file uploads scanned before they become available, quarantined, and served by short-lived signed URLs; device credentials (mTLS or signed payloads, nonce/timestamp anti-replay, rotation and revocation) for §2.6; telemetry storage with partitioning, retention tiers and rollups isolated from transactional load before Device Ingestion is built.

**Release discipline.** Versioned Actions and APIs (§2.2.1a), a deprecation policy, CLI compatibility rules, feature flags for rollout only.

### 2.17 Platform Operations — how GlobalERP itself sells, provisions, bills, supports and offboards a tenant (added 2026-09-24; the largest gap found — flagged by all 7 auditors)

Separate from the Billing/Collections Systems sold *to* customers. It runs as a **control plane** (its own schema and admin surface, not a tenant table under RLS) and is built with the Automation engine (§2.15), which makes tenant onboarding the engine's first real internal use.

- **Tenant lifecycle states:** prospect → trial → active → past_due → suspended → cancelled → exported → deleted. Each transition is a `scope: platform` Action (§2.2.1a) with an audit record the tenant admin can see; each state sets the per-System access mode (§2.2 — e.g. past_due → `read_only`, suspended/cancelled → `export_only`).
- **Partners and referrals:** partner entity (device dealer, payroll consultant, later CA), referral attribution and revenue-share statements (§1.2.7).
- **Provisioning (automated):** create `Organization`, set `entitlements`, seed Core defaults and sample data, invite the admin, register monitoring, send the welcome sequence, schedule a check-in.
- **Billing:** plans, price books, subscriptions, usage meters and invoices per §1.2.2; payment gateway (Razorpay vs Stripe — open, §7 item 15); GST invoicing for our own invoices; upgrade/downgrade with proration; **dunning** (reminders → grace period → read-only → suspension) propagating entitlement changes through the Action Registry.
- **Support access:** tenant health view, job and event replay, entitlement repair, and a **break-glass impersonation** mechanism — short-lived, cryptographically signed, logged to an immutable ledger the tenant admin can see. No standing production access.
- **Offboarding:** freeze access → generate a signed, encrypted full-data export → revoke integrations and sessions → retention window (length is a decision) → hard delete across all tenant tables → schedule backup purge → issue a deletion certificate; a legal-hold override exists.
- **Commercial terms and liability** per §1.2.9; incident communication and a status page per §2.16.

### 2.18 Data protection and compliance posture (added 2026-09-24, merged audit — needs qualified legal review before GA)

For **tenant data**, GlobalERP acts as a data processor and the tenant is the accountable party. For **its own data** — tenant admin accounts, billing, usage telemetry, support-access logs, marketing contacts — GlobalERP is itself the accountable party (corrected 2026-09-28, F26). Tenant-managed deployments (§2.5) shift the role again; counsel confirms per mode. The regulation with most force is India's DPDP Act 2023 (a legal view on exact obligations is required — this plan does not assert them). The posture to design for:
- **Data map and classes:** operational data, audit records, transcripts, telemetry, documents, backups, exports; each with a retention rule and access rule. "Extra retention" sold as an add-on (§1.1) must be an enforceable technical policy.
- **Consent, notice and purpose limitation**, with special care for biometric attendance data and identity documents (Aadhaar, PAN); minimise what is stored and prefer non-reversible templates.
- **Data-principal rights:** access, correction and erasure workflows. Erasure of personal data must not break immutable ledger entries: personal fields are pseudonymized while the financial record stays (`pseudonymized` propagates through peer-sync, §2.3b).
- **Cross-border transfer assessment** for any compute or backup outside India (currently Singapore, §2.1).
- **Breach response runbook** with notification duties and timelines, owned and rehearsed.
- **Audit-log integrity:** append-only storage, hash-chained with periodic signed checkpoints, restricted access, an export format, integrity-verification jobs, legal hold. When Accounting is built, its accounting records need a non-disableable edit log recording every change; the exact requirement under India's Companies (Accounts) Rules must be confirmed with counsel — design for it now because retrofitting is expensive (§7 item 17).
- **Payroll data protection:** field masking by role, dual approval on bank-file generation, encrypted and signed downloads, bulk-access anomaly alerts, break-glass with logging.
- **AI/voice data** per §2.5: ephemeral audio, redacted transcripts kept apart from the audit log, no external inference without written opt-in.

### 2.19 Core UX standard — the "premium feel" bar (added 2026-09-24, merged audit)

Premium feel is not one micro-interaction. The plan's adopted micro-interaction (§0.5b) stands; the surrounding standard is what was missing. Every feature's §3.1.H must satisfy it.
- **First-run onboarding:** an activation journey (organization identity, roles, import from Tally/Excel/other, policy setup, connectors such as biometric devices, first workflow) ending in a visible "ready" state, with a **time-to-first-value target** and sample data available. Empty states double as guided starts, not "No records found."
- **Errors and recovery:** every failure shows a human message, a trace ID, what changed and what did not, and the recovery action (retry, undo, open the existing record on a 409). A global error taxonomy and undo/compensation pattern, not per-feature improvisation.
- **Notifications (a Core system, not a side effect):** entity, channels, priority tiers, per-user preferences, digest and quiet hours, dedupe, retry, read state, delivery observability. Default to trigger-by-exception (§2.15) so automation does not become inbox noise.
- **Live activity view:** a fixed Activity/Live-Execution surface for async and agent work that ships independently of the Dynamic View Composer.
- **Payroll Review — the flagship premium surface (added 2026-09-28, F25).** Before approval: a preview of the whole run, a month-over-month difference per employee, a plain-language reason for every change ("+2 days overtime", "LOP 1 day — missed punch not regularised"), a short queue of items needing a decision, and one-click drill-down into any number. Approval is one button. Trust in the number is what makes the closure moment feel earned.
- **Accomplishment:** keep the subtle, private, non-comparative rule (§0.5b) — **no streaks, points or daily momentum counters** (proposed by one auditor and rejected on the plan's own evidence). Add one HRMS-native closure moment so the pattern is proven during the POC: triggered by `PayrollRunCompleted` when the run needed zero corrections after approval; shown once, privately, dismissible, switch-off stored per user; the weekly summary is computed from the same Action run logs, not from a separate score.
- **Dashboards:** in-app and built on the design system (§2.7a) rather than a bolted-on BI tool with a different look; drill-down, explanation panel and confidence display for forecasts (§2.14).
- **Mobile:** a responsive baseline plus PWA for approvals and attendance; shop-floor flows tolerate poor connectivity (queue locally, sync later) — consistent with the §0.5c finding that real job shops batch their entry.
- **Accessibility and language:** WCAG 2.2 AA target, keyboard and screen-reader flows, and a non-voice equivalent for every voice path. Locale, timezone, currency and holiday calendar are Organization-level Core settings; English UI through the POC, Hindi/Marathi after; voice input already spans languages (§2.5).
- **Dynamic View Composer constraints (§2.2.2):** a `ViewDefinition` carries required entitlement and role, a field allow-list, row scope, a maximum complexity budget and version, and composes only into predefined responsive layout slots (`main`, `drawer`, `modal`) — never free-form injection; it degrades to the designed screens on failure.

### 2.20 Speed, data correctness and code simplicity (added 2026-09-28)

A unique product still frustrates if it is slow, misreads data or puts data in the wrong place; and
complex code makes every later change expensive. These rules apply to every feature (§3.1 J/K/L).

**Speed budgets** (on-site/LAN deployment; hosted targets in §2.16), measured on every release:
screen interactive ≤ 1 s; list/search response ≤ 300 ms; save ≤ 500 ms; a 500-employee payroll
preview ≤ 10 s, computed in the background with live progress. Screens load only what is visible
(pagination, virtualised lists), ideally one request per screen. **Found 2026-09-28, to fix:**
(a) the frontend container runs the Vite *dev server* (`Frontend/Dockerfile`: `npm run dev`) — ship
a production build served as static files; (b) the vector-search index fails to build (HNSW rejects
embeddings over 2,000 dimensions), so document search scans every row — use a smaller embedding or
`halfvec`; (c) the RLS client opens a transaction per query (§2.3a) — set the context once per
request transaction.

**Data correctness — never misread, never misplace:**
1. No AI-written SQL and no AI-computed numbers anywhere (§1.4 row 5, §2.14); the current
   text-to-SQL assistant is replaced by registered report Actions (§7 item 21).
2. Every write names its target explicitly: `organizationId` passed, never defaulted (remove the
   `"default-org"` defaults, §2.3a); records reference other records by ID, never by name text.
3. Every import and captured draft previews where each value will land, validated per field, before
   saving; partial failures are reported per row.
4. Every write is idempotent (a double submit never creates a duplicate) and validated on the server
   with the same rules the screen shows.
5. Captured data (OCR, voice) always arrives as a draft with confidence; low-confidence fields are
   highlighted and must be confirmed.
6. Deny by default: every route requires login unless listed as public; a test enumerates public
   routes and fails when a new one appears unlisted.

**Code simplicity:**
1. One way to do each thing — one API client, one auth guard, one validation layer, one path to any
   outside AI (`rag_backend/src/config/externalAi.ts`).
2. New files stay small (aim ≤ 400 lines); a screen is a composition of small components. Today 27
   source files exceed 800 lines — largest `VendorManagementDashboard.tsx` 3,659, `chat.tsx` 3,036,
   `ExportDashboard.tsx` 3,015, `PMGDashboard.tsx` 2,367. Split each when it is next touched, not in a
   big-bang refactor.
3. Delete dead code rather than keep it "just in case" (owner confirms each deletion): unused Qdrant
   client code (8 files), the disabled AI data-import service (it executes AI-written SQL), the
   unused `gst-service`, a Python RAG service inside `rag_backend/src` (20 files), and 80 one-off
   scripts in `rag_backend/`'s root (move the needed ones to `scripts/`).
4. Boring over clever; no new dependency where a few lines do; every non-trivial rule has one small
   test.

### 2.21 Operations: runbooks, data layer, cost control, self-repair and support (added 2026-09-30)

Full design: `RUNBOOKS-AND-SELF-REPAIR.md`; the sourced incident catalogue: `incident-catalogue/`.
The aim, set by the owner, is a company with as few people as possible whose people spend their
time on decisions, not rote work.
- **Data layer:** PostgreSQL is the only record. A cache is added only on measured need and is
  **Valkey** (BSD-3-Clause); Redis 8 and later are RSALv2/SSPL/AGPL and fail §2.10. The queue is
  pg-boss (MIT) inside Postgres; nothing that must not be lost lives only in a cache; PgBouncer
  (ISC) pools connections; Patroni (MIT) and pgBackRest or WAL-G (Apache-2.0) give failover and
  continuous backup; tables that grow are partitioned by month (`pg_partman`).
- **Monitoring:** OpenTelemetry, Prometheus and Alertmanager, Jaeger, VictoriaLogs and GoAlert (all
  Apache-2.0), Uptime Kuma (MIT); Grafana (AGPL) for our own engineers only, never shipped;
  PostHog (MIT outside `ee/`) for product analytics, a different job from Grafana. The product
  ships its own health page and metrics endpoint.
- **Cost control:** log rotation and volume budgets, metric-series budgets, retention and roll-up on
  every table, WAL and replication-slot alarms, backup retention, per-customer cost meter, spend
  caps (table in the runbook document §5).
- **Runbooks:** fifteen written scenarios, from "the database is down at 2 a.m." to "a cloud bill spike
  overnight", each with the first five minutes, ranked causes, what the system does by itself and
  what a human decides.
- **Self-repair ladder (L0 retry to L5 human-only) with brakes:** registered actions, blast-radius and
  rate limits, verify-after-acting, a global kill switch, and a visible log. Destructive or money
  changes are never automatic (§1.7 rules 1, 7, 8).
- **Support:** every ticket is understood, diagnosed with the customer's trace and health view,
  and resolved by tier (instant answer, safe action with undo, one-screen Decision Queue for a human,
  drafted fix for a bug); the human only decides.
- **Incident catalogue:** real, sourced incidents and defects (4,559 rows as of 2026-10-03, about 865 of them full incident write-ups) tagged to 23 failure classes, each class mapped to a
  detection, a prevention and a recovery, with our honest status (most are gaps today).

### 2.22 Compliance: law, code, screens and flows (added 2026-10-03)

The owner's instruction: the entire product (UI, code, flows, systems) must be compliant now and going forward, in every country we plan to sell in. Full register: `COMPLIANCE-REGISTER.md`; research for the lawyer: four files in `~/Downloads/COMPLIANCE-*.md` (privacy law across 15 jurisdictions, AI law and AI-written code, cybersecurity and open-source law, and an audit of our own code). Not legal advice; a lawyer confirms it (§7 item 30).
- **Rule for every feature:** before building anything that touches personal data, biometrics, children, AI, sign-in or a third-party component, read `COMPLIANCE-REGISTER.md` and meet the strictest common denominator in it.
- **Decisions already taken (each reversible by the owner):** the strictest bar applies everywhere; **AI scope rule** (no emotion analysis, no biometric categorisation, and no CV ranking, individual performance or productivity scoring, individual attrition prediction or AI allocation by traits until a funded provider-grade programme exists; aggregate analytics, document reading with human confirmation, drafted replies with a human send and a labelled retrieval-only voice assistant are allowed); biometric attendance off by default with a legal-basis checklist, a non-biometric alternative, irreversible templates and written release; a separate "School" customer type with no minor self-sign-up and AI off for minors; core employment processing never relies on consent; an in-app "My data" centre; default retention of 8 years for payroll and attendance with per-country overrides; one incident console for the 6-hour, 24-hour and 72-hour clocks; hosting region per customer; EU Cyber Resilience Act readiness for the self-hosted installer; licence tiers and a CI scan; an AI-written-code policy; a contract and trust pack (§2.18, `COMPLIANCE-REGISTER.md` §2 items R1 to R17).
- **Where we stand:** the audit of our own code rates 0 areas compliant, 4 partial and 9 gaps (`COMPLIANCE-REGISTER.md` §5), with a ten-day sprint to remove the most exposure (§7 item 31).
- **Dates:** India's DPDP core duties start 13 May 2027 (consent managers 13 Nov 2026); EU AI Act transparency applies since 2 Aug 2026 and high-risk employment rules from 2 Dec 2027; the EU Cyber Resilience Act reporting duty has applied since 11 Sep 2026 and full application is 11 Dec 2027; table in `COMPLIANCE-REGISTER.md` §1.

---

## 3. The Atomic Feature Methodology (house standard, every feature from now on)

This is the adapted version of your v6-final master prompt template, kept at the same rigor, retargeted at GlobalERP-on-its-own-stack instead of Frappe-reverse-engineering. **Every feature built from Section 5 onward uses this exact template — no feature skips a subsection; write `N/A — <why>` if truly not applicable.**

### 3.1 Per-feature template

**A. Identity**
- Module (Core / Manufacturing / etc.), feature name, one-paragraph user story, actors (human roles + System/Scheduler/Integration), entry points (web UI, CLI command, voice intent, API).

**B. Why (PRD layer)**
- Problem it solves, who hits this problem and how often, what happens today without it (paper/memory/spreadsheet), success metric, build priority (Must/Should/Could for v1).

**C. Process flow — exhaustive, numbered, happy path**
For every step: who/what triggers it → what the user/CLI/voice caller sees → exactly what is read (table/filter/sort) → every validation in order with its exact message → every calculation with its formula → exactly what is written (table.field = value) → every side effect (other tables, jobs, notifications) → every failure mode and what state the DB is left in → how you'd observe that it worked.
- Plus: a state machine table (Draft → ... → Closed/Cancelled, who can transition, guard conditions).
- Plus: minimum edge cases — concurrent edits, org-boundary violations, backdated entries, partial batch failure, permission denied mid-flow, duplicate submission, amendment after downstream records exist.

**D. Data model**
- Full Prisma-equivalent field table per table touched: fieldname, type, required, unique, default, indexed, set-by-whom-at-which-step. `organizationId` on every new table, non-negotiable (2.3). Sample rows.
- Every read query written out in SQL-equivalent form (not "fetch the employee's shifts" — the actual `SELECT ... WHERE ... AND organizationId = $1`).

**E. Business logic**
- Validation catalog (`V-n`): condition, when it runs, exact error message, code location once built.
- Formula catalog (`F-n`): inputs, formula, rounding, units, timezone.

**F. Automations / jobs**
- For each scheduled or event-triggered job: trigger, selection query, per-item algorithm, transaction boundary, what happens on partial failure/crash, retry behavior.

**G. API and CLI/voice surface**
- Every endpoint: method, path, args, auth/role/module-entitlement check, sync vs. queued, response shape, error codes.
- The CLI command(s) that call it, and the voice intent(s) that resolve to it (2.4/2.5).

**H. UI specification**
- Screen-by-screen: list view (columns, filters, indicators), form (fields, mandatory, auto-fill/fetch behavior, disabled-when), buttons (label, confirm text, what they call), empty/loading/error states per the §2.19 standard, responsive/PWA behaviour (required, not optional — §2.19), and tokens/roles from the design system (§2.7a).

**H.2 — Simplicity check (mandatory, §1.3)**
- [ ] Main job's step count: today's manual process = __ steps; this feature = __ steps (must be fewer)
- [ ] Every required field has a default or an automatic source, or a written reason
- [ ] One primary action per screen; exceptions shown before lists
- [ ] Every number on screen opens its "why" in one click
- [ ] All on-screen messages in plain business language (no codes/IDs); available in the supported UI languages
- [ ] Works on first use with pre-filled defaults — no setup required before first value

**H.1 — Design gate artifacts (mandatory, blocks M — see Section 0.3)**
- [ ] ER diagram for this feature's tables (Mermaid), reviewed
- [ ] Flow diagram for the process in C (Mermaid), reviewed
- [ ] Penpot wireframe link showing actual screen layout and button placement for every screen in H, reviewed
- [ ] Reviewer + sign-off date recorded here
- **Implementation task breakdown (M) may not begin until all three boxes above are checked.**

**I. Permissions**
- Role × action matrix, plus the module-entitlement gate from 2.2.

**J. Security checklist (mandatory, every feature)**
- [ ] Every write endpoint validates `organizationId` matches the authenticated user's org (no cross-tenant leakage)
- [ ] Every endpoint has an explicit role/permission check, not just "logged in"
- [ ] Module-gated endpoints call `requireModule()` before business logic runs
- [ ] Input validation on every field (type, length, range) server-side, not just client-side
- [ ] No secrets/PII in logs; no raw SQL string concatenation (Prisma parameterized queries only)
- [ ] Rate limiting or idempotency key on any endpoint that creates a financial/inventory-affecting record (prevent double-submit)
- [ ] File uploads (CAD/CAM, documents) scanned/validated for type and size, stored outside the web root, served via signed URLs
- [ ] **Voice is a client, not a trust boundary** — this Action's registry entry (2.2.1) runs through the exact same auth/RBAC/module-entitlement check whether invoked by click, CLI, or spoken command; no voice-only bypass exists
- [ ] Every agent/voice-triggered call to this Action writes an audit log entry recording the intent, typed parameters, confidence and authenticated session it came from — **not the raw transcript**, which follows §2.5's redaction/retention rule (revised 2026-09-24: full-transcript logging was a PII liability)
- [ ] If this Action is destructive or bulk (delete, mass update, payment), it requires an explicit confirmation step before executing when triggered by voice/agent, not a single ambiguous utterance
- [ ] Any prebuilt package/library newly introduced for this feature is checked against the license policy (2.10) and for supply-chain risk (maintained, no unexpected postinstall/telemetry) before being added
- [ ] Every Action declares its full contract (§2.2.1a): version, schemas, idempotency, `riskClass`, `skillTags`, `scope`, side-effects, audit/redaction policy
- [ ] Personal and salary/bank/identity fields: data class, retention and role-based masking stated (§2.18)
- [ ] Works under the tenant-isolation contract (§2.3a) — no raw queries outside the RLS client, `organizationId` passed explicitly on every create

**K. Test plan**
- One test per validation, one per formula, one per edge case, one per job, from Section C/E/F. Include at least one test that deliberately tries to violate the security checklist (e.g. org A user hitting org B's record ID), one per access mode (`read_only`/`export_only` blocks writes), and — for any multi-step write — a rollback test through the RLS client.

**L. Deployment checklist (mandatory, every feature)**
- [ ] Migration written and reviewed (additive, no destructive column drops without a backfill plan)
- [ ] Feature flag wired (an operational rollout switch, named `ff.<system>.<feature>` — never a licensing entitlement, which is a whole System key only) so it can be toggled off instantly if broken in prod
- [ ] Staging smoke test of the happy path + at least one edge case
- [ ] Rollback plan stated (revert migration path, or forward-fix plan if migration is one-way)
- [ ] Observability: what log line / metric proves this feature is working in prod, which SLO it counts toward (§2.16), and its per-tenant cost line (§1.2.5)

**M. Implementation task breakdown**
- Ordered task list (schema → business logic functions → jobs → API → UI → CLI → voice intent → tests), each small enough to build in one sitting, each with a "definition of done."

### 3.1.1 Honest current SOP compliance status (as of 2026-09-19)

Checked directly rather than assumed: **zero features have completed the H.1 gate.** Only Gate 0 exists — the whole-system [Architecture Map artifact](https://claude.ai/artifact/2AedhqZxsBQtHB59TxPHAt) (ER diagram + request-flow diagram at the system level). The Work Order feature in Section 5 has a full prose spec (steps, validations, formulas, state machine) but **no actual Mermaid ER diagram, no actual Mermaid flow diagram, and no Penpot wireframe have been produced for it** — Section 3.2 already flagged this explicitly when Section 5 was written, before H.1 existed as a rule. Do not read Section 5's existing prose as satisfying H.1; it doesn't. (Superseded 2026-09-28: Manufacturing is paused — the next real action is the HRMS sequence in §4.1b, starting with tenant isolation and Payroll Run. Item Master/Work Order H.1 work resumes with Manufacturing.)

### 3.2 Execution discipline

- **Gate 0 first, once:** the whole-system architecture (Section 2.6's entity map, the [Architecture Map artifact](https://claude.ai/artifact/2AedhqZxsBQtHB59TxPHAt)) is reviewed and approved before any feature's H.1 gate is attempted. This is the "figure out the architecture completely to the smallest bit... before development" rule applied at the system level.
- One feature, fully through **all** of A–M, before starting the next — and within a feature, H.1's three boxes are checked before M is touched. This mirrors your original master prompt's Section 3.3 rule and is the direct answer to "we go with one feature at a time... so we know for sure the module will work," extended with "review and audit it first... before we implement."
- If a session runs out of room mid-feature, stop at a clean step boundary and write `PAUSED — resume at <feature>/<step>` — same continuation discipline as the Gemini prompts used.
- **Note on Section 5 below:** the Work Order spec there was written before the H.1 gate rule existed. Treat it as a *content* template only — its own ER diagram, flow diagram, and Penpot wireframe still need to be produced and signed off before any of its Section M tasks are actually started.

---

## 4. Module & feature roadmap (dependency order)

### 4.1 Core (build/verify first — everything else depends on this)

| Order | Feature | Status | Notes |
|---|---|---|---|
| 1 | Organization model + `organizationId` scoping + **tenant isolation switched on** | **Partly built** — `Organization` and `organizationId` on 104 tables exist; DB-level isolation does not (§2.3a status) | Foundational — nothing below is safely buildable until isolation is on. Fail-closed production guard added 2026-09-28. |
| 2 | Auth/RBAC + module entitlement middleware (`requireModule`) | To build | Implements Section 2.2. Add MFA (TOTP) for admin/payroll roles by GA; SSO/SCIM later (§2.16). |
| 3 | Employee master, Attendance, Leave (existing HRMS) | **Mostly exists** | Audit against the Frappe HR inventory (Section 6) for gaps; do not rebuild what already works. |
| 4 | CLI skeleton (`gerp` + oclif core plugin) | To build | Auth login + one read command (`gerp employee list`) as the first proof. |
| 5 | Voice skeleton (self-hosted Whisper STT → Action Registry intent → API call, §2.5) | To build | One command end-to-end ("mark attendance") before expanding. (Corrected 2026-09-24: this row still said Web Speech API, which §2.5 rejects as non-private by default.) |
| 6 | BI/dashboard shell (in-app, on the design system — §2.19; a bolted-on BI tool breaks the visual coherence) | To build later | Needs real module data to be worth building first. |
| 7 | Notification system (entity, channels, priority tiers, preferences, digest/quiet hours, dedupe, retry, read state) | To build | Must exist before more scheduled jobs are added — §2.19. Added 2026-09-24. |
| 8 | Platform Operations (tenant lifecycle, billing, support console, offboarding) | To build | §2.17. HRMS is not sellable end to end without it. Added 2026-09-24. |
| 9 | First-run onboarding + Core UX standard | To build | §2.19. Added 2026-09-24. |

### 4.1b HRMS roadmap — as end-to-end journeys (added 2026-09-28; the current build focus)

Each journey is judged by the §1.3 rule: **the depth is the logic the system carries; the user's
part must stay small.** Order is dependency order. Status: Built / Partial / Gap (from §6.1 and the
as-built register §9a). Every journey gets the lightweight or full spec tier from §0.4a.

| # | Journey | Depth the system carries (logic) | What the user does | Status | Spec tier |
|---|---|---|---|---|---|
| 0 | **Company setup** | Pre-filled Indian statutory rules, leave types, shift templates, industry starter pack; import employees from Excel/Tally/other HR software | Confirm company details, upload one file | Partial (Company Settings built 2026-09-20) | Light |
| 1 | **Attendance** | Biometric punches pulled automatically (eSSL poller built); shift/roster matching; anomalies detected daily; regularisation drafts prepared (Automation A1) | Approve or fix only the exceptions | Mostly built | Light |
| 2 | **Leave** | Accrual, balances, carry-forward/encashment, blackout periods, policy per grade applied automatically | Apply / approve with one tap | Partial (policy templating, encashment, blackout missing) | Light |
| 3 | **Contract workforce** | Contractor workers tracked with attendance; contractor statutory remittance proofs requested and checked monthly; missing items flagged (Automation A3) | Upload/confirm proofs; act on flags | Gap (a `Contractor` model with rates exists; no compliance logic) | Full |
| 4 | **Payroll run + review** | Batch run with lifecycle; salary components; overtime and deductions computed; pre-flight checks; month-over-month diff with reasons; payroll cost posted per department/cost centre | Review the flagged items, approve once | Structural gap (per-employee payslips only) | **Full — next worked example** |
| 5 | **Statutory compliance** | Rules as effective-dated data (§6.2); PF/ESI/PT/LWF/TDS computed; filing calendar and pre-filled packs (Automation A4) | Approve and file | Gap | Full |
| 6 | **Hire and join** | Offer letter generated, e-sign, onboarding and ESI/EPF/nomination forms chased until complete (Automation A5) | Fill the offer basics, approve | Mostly built (recruitment, offer letter, statutory forms) | Light |
| 7 | **Grow** | Four-part review cycle (self, manager, peer, goals — BambooHR shape); reminders | Write reviews | Gap | Light |
| 8 | **Expenses and advances** | Advance before expense, per-line tax/account mapping | Snap receipt, submit | Partial | Light |
| 9 | **Exit** | Clearances, full & final settlement computed, gratuity where due, deadline tracking (Automation A7) | Approve settlement | Partial (exit case/clearance built; no F&F statement, no gratuity) | Full |

**Next worked example:** Journey 4 (Payroll run + review) replaces the paused Work Order spec (§5)
as the template every HRMS feature copies.

### 4.2 Manufacturing Pack (ARC Enterprises — the new work)

Each row becomes a Section 3.1 spec when its turn comes. (Rows 8–15 were appended, so the numbers are a catalogue, not a strict dependency order — renumber when Manufacturing resumes; e.g. Warehouse is needed by Item Master, and Order intake comes before Work Order.)

| Order | Feature | Depends on |
|---|---|---|
| 1 | **Raw Material / Item Master** (steel, MS blocks, aluminum, scrap — the base "thing" everything else references) | Core Org/RBAC |
| 2 | **Bill of Materials (BOM)** — finished part → raw material breakdown | Item Master |
| 3 | **Work Order (Job Card)** — the core production directive | BOM, Item Master |
| 4 | **Raw Material Inventory / Stock Ledger** — consumption on Work Order start, receipt on PO | Item Master, Work Order |
| 5 | **Machine & Tooling Master** — machine list, tooling life/wear tracking, maintenance schedule | Work Order (machine assigned to job) |
| 6 | **Quality Inspection / NCR** — ±0.005mm tolerance logs, reject rate, ISO 9001 non-conformance | Work Order |
| 7 | **CAD/CAM Library** — versioned CNC programs and models linked to Item/BOM | Item Master |
| 8 | **Warehouse master** — shared stock foundation; decide ownership vs the existing Procurement cluster (peer-sync, not duplicated tables). Item and Stock Ledger already reference `Warehouse`. *Added 2026-09-24.* | Core Org/RBAC |
| 9 | **Order intake** — Quotation / Customer PO / Sales Order. *Added from §0.5c: the roadmap started at Item Master, silently assuming an order already existed.* | Item Master |
| 10 | **Dispatch and invoicing** — Delivery Note, e-Way Bill, Sales Invoice, AR record (GST compliance is a legal requirement). *Added from §0.5c.* | Work Order, Quality Inspection |
| 11 | **Machine downtime entry** — reason-coded (breakdown, material delay, …). *Added from §0.5c.* | Machine & Tooling Master |
| 12 | **Engineering change / drawing-revision control** — Work Orders flagged when running against a superseded drawing (same gap found in Construction). *Added from §0.5c.* | Item Master, BOM |
| 13 | **Subcontracting (job-work outward + inward)**. *Confirmed by Odoo, ERPNext and SOP research.* | Work Order, Procurement |
| 14 | **Job costing** (labor and machine-hours). *Added from §0.5c.* | Work Order, Machine Master |
| 15 | **First-article inspection, CAPA, material/heat-number traceability and Certificate of Conformance.** *Added from §0.5c.* | Quality Inspection |

*Rows 8–15 were added 2026-09-24 as the disposition of the 13 Manufacturing gaps in §0.5c. All remain paused behind HRMS (§0.4); they are recorded so the roadmap stops carrying those gaps as silent assumptions.*

**Feature 3 (Work Order / Job Card) is specified in full below as the worked template** — every future feature in this table follows the same shape.

### 4.3 AI & Hardware Pack (Section 2.6's layer — built after Manufacturing core is stable)

| Order | Feature | Depends on |
|---|---|---|
| 1 | **Device Registry** — every camera/sensor/scanner/PLC as one row: serial, type, org, linked Machine, heartbeat/status | Core Org/RBAC; Machine Master (4.2 item 5) if linking to a machine |
| 2 | **Device Ingestion API** — the single validated entry point every physical device writes through (Section 2.6's security boundary) | Device Registry |
| 3 | **Sensor time-series ingestion (MTConnect / Modbus-OPC-UA adapter)** — real machine uptime/cycle-time/vibration data | Device Ingestion API, Machine Master |
| 4 | **Predictive Maintenance Alerts** — rule/model over sensor time-series, flags a Machine before failure | Sensor ingestion |
| 5 | **Computer Vision — parts counting/presence** (lower-stakes, ship first) | Device Ingestion API, Work Order |
| 6 | **Computer Vision — QC defect/tolerance inspection** — feeds Quality Inspection/NCR, human-reviewed, never auto-rejects silently | Quality Inspection (4.2 item 6), Device Ingestion API |

Each row above gets its own full Section 3.1 spec (including the H.1 design gate) when its turn comes — none of these are built before the Manufacturing core features they depend on are stable in production.

---

## 5. Worked example: Feature spec — Work Order (Job Card) Creation

*(Manufacturing Pack · Order 3 in Section 4.2 · This is the template every subsequent feature copies.)*

### A. Identity
- **Module:** Manufacturing (entitlement: `manufacturing`)
- **Feature:** Work Order — the directive to produce a batch of a finished part from raw material, per a BOM, tracked through machine operations to completion.
- **User story:** As a production planner at ARC Enterprises, when a sales order or stock shortfall requires N units of a precision-turned part, I create a Work Order specifying the part, quantity, BOM, and target machine/operations, so the shop floor has one authoritative record of what to make, what it consumes, and when it's done.
- **Actors:** Production Planner (creates/edits), Machine Operator (updates progress via Job Card steps — future feature), QC Inspector (reads to link inspections), System/Scheduler (auto-closes/flags overdue orders).
- **Entry points:** Web UI (`/manufacturing/work-orders/new`), CLI (`gerp workorder create`), Voice ("create a work order for 500 units of Flange-204, due next Friday"), API (`POST /api/manufacturing/work-orders`).

### B. Why
- **Problem:** Without a Work Order, "what are we making, from what material, on which machine, and is it late" lives in a supervisor's head or a whiteboard. No traceability, no reject-rate data, no way to see blockages centrally (directly the user's stated goal).
- **Success metric:** every batch produced on the shop floor has exactly one Work Order; zero "phantom production" (material consumed with no linked order).
- **Priority:** Must (v1) — everything else in the Manufacturing pack (inventory consumption, QC, tooling wear) hangs off this record.

### C. Process flow

**Happy path:**

```
STEP 1 — [Production Planner] Open "New Work Order"
Trigger: click "New" on Work Order list, or `gerp workorder create`, or voice intent `workorder.create`
UI: form with Item (searchable link to Item Master, manufacturing items only), Quantity, BOM (auto-selected if item has exactly one active BOM, else a dropdown), Planned Start/End Date, Target Machine (optional at creation), Priority (Normal/Rush)
Reads:
  SELECT id, name, item_type FROM "Item" WHERE organizationId = $org AND item_type = 'manufactured' AND is_active = true ORDER BY name
  SELECT id, version FROM "BillOfMaterial" WHERE organizationId = $org AND itemId = $item AND is_active = true
Validations (in order):
  V-WO-001: item must exist and belong to caller's organizationId → else 404 "Item not found"
  V-WO-002: an active BOM must exist for the item → else 422 "No active Bill of Materials for this item. Create one first."
  V-WO-003: quantity must be a positive integer → else 400 "Quantity must be greater than zero"
  V-WO-004: plannedEndDate must be >= plannedStartDate → else 400 "End date cannot be before start date"
Calculations: none yet (raw material requirement is computed in Step 2, not here)
Writes: none yet (draft only exists in the browser/CLI until submit)
Branch: on validation failure → redisplay form with field-level error; on success → Step 2
Failure: network error → CLI/voice retries once, then reports "could not reach server, no order created"
Why this step exists: a Work Order without a valid Item+BOM is meaningless — nothing downstream (material consumption, machine assignment) has anything to attach to.

STEP 2 — [System] Compute and preview material requirement
Trigger: automatic, immediately after Step 1's validations pass, before final submit
Reads:
  SELECT rawMaterialItemId, qtyPerUnit, uom FROM "BillOfMaterialLine" WHERE bomId = $bom
Calculations:
  F-WO-001: requiredQty[material] = qtyPerUnit * orderQuantity, rounded to the material's UOM precision (from Item Master, default 2 decimals)
UI: shows a read-only preview table — material, required qty, current stock on hand (from Step 2b), shortfall (if any, highlighted)
Reads (2b): SELECT SUM(quantity) FROM "StockLedgerEntry" WHERE organizationId = $org AND itemId = $material AND warehouseId = $defaultWarehouse
Branch: if any material shortfall > 0, show a non-blocking warning "Insufficient stock for {material}: short by {qty} {uom}" but do NOT prevent order creation (planner may be ordering material separately) — this is a warning, not a validation
Why this step exists: this is the single highest-value thing a Work Order gives the business over a whiteboard — visibility into whether the shop can actually make this before committing a machine and operator to it.

STEP 3 — [Production Planner] Submit
Trigger: "Create Work Order" button / CLI flag `--confirm` / voice "yes, create it"
Validations: re-run V-WO-001..004 server-side (never trust client state)
Writes:
  INSERT INTO "WorkOrder" (id, organizationId, workOrderNumber, itemId, bomId, quantity, status, plannedStartDate, plannedEndDate, priority, createdBy, createdAt)
    VALUES (gen, $org, next_number(org), $item, $bom, $qty, 'Draft', $start, $end, $priority, $user, now())
  workOrderNumber source: per-organization sequence, format `WO-{year}-{seq:05d}` e.g. `WO-2026-00047`
Transaction boundary: single DB transaction; number allocation and row insert happen together (no gap-free guarantee required, gaps are acceptable, duplicates are not)
Side effects: none yet at Draft — material is NOT consumed until the order moves to "In Progress" (Step 4), matching real shop-floor behavior where a planned-but-not-started order shouldn't lock stock
Observability: row appears in Work Order list; `createdAt`/`createdBy` visible in audit trail
Postconditions: Work Order exists in status `Draft`, visible to Production Planner and any role with `workorder.read`

STEP 4 — [Production Planner or Operator] Release to shop floor (status Draft → In Progress)
Trigger: "Release" button / `gerp workorder release <id>`
Validations:
  V-WO-005: order must currently be in status Draft → else 409 "Only draft orders can be released"
  V-WO-006: target machine must be set and must belong to caller's organizationId → else 400 "Assign a machine before releasing"
Writes:
  UPDATE "WorkOrder" SET status = 'In Progress', machineId = $machine, releasedAt = now(), releasedBy = $user WHERE id = $id
  INSERT INTO "StockLedgerEntry" (organizationId, itemId, warehouseId, quantity, direction, referenceType, referenceId) for each BOM line: quantity = -(requiredQty), direction = 'OUT', referenceType = 'WorkOrder', referenceId = $id
Side effects: material stock decremented (this is the actual "shop-floor data collection" moment — material leaves inventory when work starts, not when someone remembers to log it)
Failure: if any stock ledger insert fails (e.g. DB constraint), the whole transaction rolls back — a Work Order must never be "released" with only some of its material consumption recorded
Why this step exists: this is the atomic moment raw-material tracking becomes real instead of aspirational.

STEP 5 — [Operator] Mark complete (status In Progress → Completed)
Trigger: "Mark Complete" / `gerp workorder complete <id> --qty-good 495 --qty-scrap 5`
Validations:
  V-WO-007: order must be In Progress → else 409
  V-WO-008: qtyGood + qtyScrap must not exceed order quantity by more than the org's configured overproduction tolerance (default 0%) → else 400
Calculations: F-WO-002: rejectRate = qtyScrap / (qtyGood + qtyScrap), stored on the order for later QC/reporting rollups
Writes: UPDATE "WorkOrder" SET status='Completed', qtyGood=$g, qtyScrap=$s, rejectRate=$r, completedAt=now()
Side effects: (future feature, not this spec) triggers Quality Inspection prompt if rejectRate exceeds the org's ISO 9001 threshold
Observability: order moves off the "active" shop-floor board into the completed/history view; reject rate feeds the BI dashboard (Section 2.2's whole point — decisions get faster because this number now exists at all)
```

**State machine:**

| From | To | Trigger | Role | Guard | Reversible? |
|---|---|---|---|---|---|
| Draft | In Progress | Release | Planner/Operator | Machine assigned, stock check acknowledged | No (see Cancel below) |
| Draft | Cancelled | Cancel | Planner | none | N/A — no side effects to reverse |
| In Progress | Completed | Mark Complete | Operator | qty within tolerance | No |
| In Progress | Cancelled | Cancel | Planner (with reason) | must reverse the Step 4 stock consumption via a compensating `StockLedgerEntry` (direction 'IN', same qty) | Yes, via compensating entry, never by deleting the original |

**Edge cases (minimum set):** BOM changes after order created but before release (order keeps the BOM version it was created with — never silently re-price/re-consume against a newer BOM); item deactivated mid-flow; two planners releasing the same order simultaneously (row-level lock / optimistic `updatedAt` check); machine already assigned to another active order (warn, don't block — a shop may run two jobs on one machine sequentially); org-boundary check (user from org A must never fetch/modify org B's Work Order by guessing an ID); partial stock availability at release time (warn per Step 2, still allow — real shops sometimes start with partial material and top up); cancellation after Job Card/QC records already exist (block cancel, require those to be handled first — do not orphan child records).

### D. Data model (new tables)

**`WorkOrder`**
| field | type | required | notes |
|---|---|---|---|
| id | uuid | yes | PK |
| organizationId | uuid | yes | FK → Organization, indexed |
| workOrderNumber | text | yes | unique per org, format `WO-{year}-{seq}` |
| itemId | uuid | yes | FK → Item |
| bomId | uuid | yes | FK → BillOfMaterial, pinned at creation |
| quantity | int | yes | > 0 |
| qtyGood | int | no | set at completion |
| qtyScrap | int | no | set at completion |
| rejectRate | decimal(5,4) | no | computed, F-WO-002 |
| status | enum | yes | Draft / In Progress / Completed / Cancelled |
| priority | enum | yes | Normal / Rush, default Normal |
| machineId | uuid | no | FK → Machine, required before release |
| plannedStartDate / plannedEndDate | date | yes | |
| releasedAt / releasedBy / completedAt | timestamp/uuid | no | audit trail |
| createdBy / createdAt / updatedAt | uuid/timestamp | yes | standard audit columns |

**`StockLedgerEntry`** (shared with future Inventory feature, referenced here)
| field | type | notes |
|---|---|---|
| id, organizationId | uuid | |
| itemId | uuid | FK → Item |
| warehouseId | uuid | FK → Warehouse |
| quantity | decimal | signed; negative = consumption |
| direction | enum | IN / OUT |
| referenceType, referenceId | text/uuid | polymorphic link back to WorkOrder (or PO, etc.) |
| createdAt | timestamp | |

Sample row: `WO-2026-00047`, item `Flange-204`, qty 500, BOM v3, machine `HAAS-VF2-01`, status `In Progress`.

**Amendments to this (paused) spec from the 2026-09-24 merged audit — apply when Manufacturing resumes:** (1) BOM revisions are immutable and versioned, and the computed material requirement is **snapshotted onto the Work Order** at creation/release, so a historical order stays reproducible after master data changes. (2) `StockLedgerEntry` keeps **one** representation of direction — a signed `quantity` only, direction derived (the current signed `quantity` plus `direction` column can drift); the ledger is immutable, corrected only by reversal entries, and carries UOM conversion, valuation method, ordering and negative-stock rules before it is treated as the shared inventory ledger. (3) A `Warehouse` master is a prerequisite (§4.2 row 8). (4) Add `Partially Completed`, `Short Closed` and `Rework` states with material issue/return lines; cancellation reverses only the unissued quantity. (5) Release must tolerate poor connectivity — queue locally and sync — rather than let a network fault stop physical production (§0.5c, §2.19). (6) Feature-flag names in this section (`manufacturing.workOrder`) are rollout switches, not entitlements — see §3.1.L.

### E. Business logic — see F-WO-001, F-WO-002, V-WO-001..008 inline in Section C above (kept next to the step that uses them, per the anti-vagueness rule in the original methodology — no formula/validation is stated without its exact predicate).

### F. Automations
- **Job: `flagOverdueWorkOrders`** — daily 00:00 org-local time. Selects `WorkOrder WHERE status='In Progress' AND plannedEndDate < today`. Sets a `isOverdue` flag (does not change `status`) and enqueues a notification to the assigned Planner. Idempotent: re-running it just re-confirms the flag, never double-notifies within the same day (dedupe key = `workOrderId + date`).

### G. API / CLI / voice

*(2026-09-28: these REST paths are the generated façade over the Action execution boundary, §2.2 — the rules run once, at the Action.)*

| Endpoint | Method | Module gate | CLI | Voice intent |
|---|---|---|---|---|
| `/api/manufacturing/work-orders` | POST | `manufacturing` | `gerp workorder create` | "create a work order for..." |
| `/api/manufacturing/work-orders/:id/release` | POST | `manufacturing` | `gerp workorder release <id>` | "release work order 47" |
| `/api/manufacturing/work-orders/:id/complete` | POST | `manufacturing` | `gerp workorder complete <id>` | "mark work order 47 complete, 495 good 5 scrap" |
| `/api/manufacturing/work-orders/:id/cancel` | POST | `manufacturing` | `gerp workorder cancel <id> --reason` | "cancel work order 47" |
| `/api/manufacturing/work-orders` | GET | `manufacturing` | `gerp workorder list --status` | "what work orders are overdue" |

### H. UI
- **List view:** columns Order#, Item, Qty, Machine, Status (colored chip), Due Date (red if overdue), Reject Rate; filters by status/machine/date range; row click opens detail drawer (matches the existing PMG drawer pattern already in the codebase — reuse, don't reinvent).
- **Form:** Item (searchable link), BOM (auto-filled, editable only if multiple active BOMs exist), Quantity, dates, Priority, Machine (searchable, filtered to org's active machines); "Create" disabled until V-WO-001..004 pass client-side (server re-validates regardless).
- **Material preview table:** appears after Item+BOM+Qty are filled, per Step 2 — this is the "shop can actually make this" visibility the user asked for.

### I. Permissions
| Role | Create | Release | Complete | Cancel | Read |
|---|---|---|---|---|---|
| Production Planner | Yes | Yes | No | Yes | Yes |
| Machine Operator | No | Yes (assigned machine only) | Yes (assigned machine only) | No | Yes |
| QC Inspector | No | No | No | No | Yes |
| Org Admin | Yes | Yes | Yes | Yes | Yes |

Plus the module gate from 2.2: every row above additionally requires the org to hold the `manufacturing` entitlement.

### J. Security checklist
- [x] organizationId enforced on every query (Step 1/2/3/4/5 reads and writes above all filter by `$org`)
- [x] role check per action (table in I) enforced server-side, independent of UI hiding
- [x] `requireModule('manufacturing')` on every route in G
- [x] quantity/date fields validated server-side (V-WO-003/004/008), not just in the form
- [x] stock ledger writes are transactional (Step 4) — no partial consumption possible
- [x] Work Order number generation is not user-suppliable — server-generated only, prevents ID/number spoofing
- [ ] rate limiting on create endpoint — **open, add before GA** (prevents accidental/malicious bulk order spam)

### K. Test plan (representative subset — full suite mirrors every V/F/edge case above)
| T-id | Given | When | Then |
|---|---|---|---|
| T-WO-001 | Item with no active BOM | create Work Order for it | 422 "No active Bill of Materials..." |
| T-WO-002 | Valid item/BOM, qty 500 | create | Draft order created, material preview shows correct requirement |
| T-WO-003 | Draft order, no machine set | release | 400 "Assign a machine..." |
| T-WO-004 | Draft order, machine set, sufficient stock | release | status → In Progress, StockLedgerEntry rows created with correct negative quantities |
| T-WO-005 | In Progress order | complete with qtyGood+qtyScrap > quantity + tolerance | 400 rejected |
| T-WO-006 | Org A user, Org B's Work Order id | GET by id | 404 (not 403 — never confirm the record exists to another org) |
| T-WO-007 | Two concurrent release calls on the same Draft order | both submitted near-simultaneously | exactly one succeeds, the other gets 409 |

### L. Deployment checklist
- [ ] Migration: create `WorkOrder`, `StockLedgerEntry` tables (additive)
- [ ] Feature flag: `ff.manufacturing.workOrder` (a rollout switch, not an entitlement) — off by default, on only for orgs with the `manufacturing` entitlement
- [ ] Staging smoke test: create → release → complete, verify stock ledger math
- [ ] Rollback: migration is additive-only, safe to leave in place even if feature flag is flipped off
- [ ] Observability: log line `workorder.released { orgId, workOrderId, materialsConsumed }` — this single log line is what proves the feature works in prod

### M. Implementation task breakdown
1. Prisma schema: `WorkOrder`, `StockLedgerEntry` models + migration — *Definition of done: `prisma migrate dev` succeeds, tables visible*
2. `requireModule('manufacturing')` middleware (Core, reusable by every future Manufacturing feature) — *DoD: unit test proves 403 for org without entitlement*
3. Business logic: `computeMaterialRequirement(bomId, qty)` (F-WO-001) — *DoD: unit tested against a 3-line BOM*
4. Business logic: `releaseWorkOrder(id)` (Step 4, transactional) — *DoD: T-WO-004 passes*
5. API routes (table in G) — *DoD: T-WO-001..007 pass against the live route*
6. UI: list view + form + material preview drawer — *DoD: manual QA of the happy path + the shortfall warning*
7. CLI: `gerp workorder create/release/complete/cancel/list` — *DoD: each command produces the same result as the equivalent API call in step 5's tests*
8. Voice: `workorder.create` intent (self-hosted pipeline, per 2.5 — corrected 2026-09-24, this task previously said Web Speech API) — *DoD: spoken command produces a confirmed Draft order*
9. `flagOverdueWorkOrders` job — *DoD: manually back-date a test order, run the job, confirm the flag + notification*
10. Security/deployment checklist items (J/L) — *DoD: every box checked or explicitly deferred with a tracked follow-up*

---

## 5A. Feature spec — Item Master (Manufacturing Pack — **paused, not next**, see §0.4)

**Status note, 2026-09-21: this System is real and this spec is preserved as-is, but current build focus is HRMS end-to-end first (§0.4). Do not start implementation here until HRMS is complete.** The title below is kept as originally written for the historical record; treat "Order 1 — the actual next feature to build" as superseded by §0.4's HRMS-first sequencing. Also note: the entitlement key below (`manufacturing.itemmaster`) used the now-superseded two-level dotted-key format (§1.1) — when this resumes, gate it on the whole `manufacturing` System key instead, with Item Master as an internal sub-module, not a separate entitlement.

*(This is the first feature to go through the full H.1 gate as it's meant to work — diagrams produced alongside the spec, not retrofitted after. Penpot wireframe is still a manual/separate step — see the end of this section.)*

### A. Identity
- **Module:** Manufacturing (entitlement: `manufacturing` — System key only; corrected 2026-09-24, this was previously written as the superseded two-level dotted key)
- **Feature:** Item Master — the record of every raw material and finished/sellable part the organization tracks, with the classification (raw vs. manufactured), unit of measure, and reorder threshold that every downstream Manufacturing feature reads.
- **User story:** As a Production Planner or Inventory Manager, before I can create a BOM or a Work Order, I need every material and part the shop uses to exist as one authoritative record — so "Flange-204" means the same thing everywhere it's referenced, instead of being retyped and potentially misspelled in five different places.
- **Actors:** Production Planner / Inventory Manager (creates/edits), Org Admin (deactivates), System (reads it constantly — every Manufacturing feature depends on this table existing first).
- **Entry points:** Web UI (`/manufacturing/items`), CLI (`gerp item create`), Voice ("create a raw material item called Aluminum 6061 Bar, unit kilograms"), API (`POST /api/manufacturing/items`).

### B. Why
- **Problem:** without one shared Item record, "what is Flange-204 made of" and "how much aluminum do we have" have no single source of truth — every BOM, every stock count, every Work Order would otherwise carry its own free-text material name, guaranteeing drift and typos.
- **Success metric:** zero duplicate/near-duplicate Item rows (e.g. "Aluminium 6061" and "Aluminum 6061 Bar" both existing for the same real material); every BOM/Work Order/Stock Ledger reference resolves to exactly one Item.
- **Priority:** Must (v1) — it's the dependency root for the entire Manufacturing pack (Section 4.2).

### C. Process flow

**Happy path — create:**

```
STEP 1 — [Planner] Open "New Item"
Trigger: click "New" on Item Master list, `gerp item create`, or voice intent `item.create`
UI: form — Name, Item Type (Raw Material / Manufactured, radio), SKU (auto-suggested from name, editable),
    Unit of Measure (kg/pcs/m/L, searchable select), Reorder Point (numeric, optional), Default Warehouse
Reads: SELECT id FROM "Item" WHERE organizationId = $org AND lower(sku) = lower($sku) -- uniqueness precheck
Validations (in order):
  V-IM-001: name is required, 2-200 chars → else 400 "Name is required"
  V-IM-002: SKU must be unique within the organization (case-insensitive) → else 409 "SKU {sku} already exists"
  V-IM-003: itemType must be one of Raw Material / Manufactured → else 400 "Invalid item type"
  V-IM-004: unitOfMeasure must be a recognized UOM code → else 400 "Unknown unit of measure"
  V-IM-005: reorderPoint, if set, must be >= 0 → else 400 "Reorder point cannot be negative"
Writes: INSERT INTO "Item" (id, organizationId, name, sku, itemType, unitOfMeasure, reorderPoint,
        defaultWarehouseId, isActive, createdBy, createdAt) VALUES (gen, $org, $name, $sku, $type,
        $uom, $reorder, $wh, true, $user, now())
Side effects: none (Item Master creation has no cascading writes — it's a leaf/root master, not a transaction)
Failure: SKU collision → 409 with the exact colliding SKU named, so the planner can search for the existing one instead of guessing a new SKU
Observability: row appears in Item list immediately; audit trail shows createdBy/createdAt
Why this step exists: this is the one gate that prevents duplicate materials from ever entering the system.

STEP 2 — [Planner or Org Admin] Deactivate an Item (soft-delete, never hard-delete)
Trigger: "Deactivate" button / `gerp item deactivate <id>`
Validations:
  V-IM-006: item must have no open (non-Cancelled) Work Order or BOM referencing it as active → else 409
            "Cannot deactivate: referenced by {n} active BOM(s)/Work Order(s)" -- lists the blockers
Writes: UPDATE "Item" SET isActive = false, deactivatedAt = now(), deactivatedBy = $user WHERE id = $id
Side effects: item disappears from the "active items" pickers used by BOM/Work Order creation (Section 5's
  Step 1 query already filters `is_active = true`) but remains fully visible/queryable in historical records
Why this step exists: a raw material an organization stopped stocking still needs to exist for every
  historical BOM/Work Order that already references it — deleting the row would corrupt that history.
```

**State machine:**

| From | To | Trigger | Role | Guard | Reversible? |
|---|---|---|---|---|---|
| (none) | Active | Create | Planner/Admin | V-IM-001..005 pass | N/A |
| Active | Inactive | Deactivate | Admin | No active BOM/Work Order references it (V-IM-006) | Yes — "Reactivate" action, no guard needed |
| Inactive | Active | Reactivate | Admin | none | Yes, symmetric |

**Edge cases:** SKU case-collision ("FLG-204" vs "flg-204" — must be treated as the same SKU, V-IM-002 is case-insensitive); an org with zero items yet (empty state must not block BOM/Work Order screens from loading, just show "no items yet, create one"); renaming an Item after it's referenced by existing BOMs/Work Orders (name change is fine, SKU change should warn since exports/labels may already reference the old SKU); bulk import (a CSV of 500 items — each row still runs V-IM-001..005, partial success reported per-row, not all-or-nothing); org-boundary check (org A must never see or reference org B's Item by guessing an ID).

### D. Data model

**`Item`**
| field | type | required | notes |
|---|---|---|---|
| id | uuid | yes | PK |
| organizationId | uuid | yes | FK → Organization, indexed |
| name | text | yes | 2-200 chars |
| sku | text | yes | unique per org (case-insensitive), indexed |
| itemType | enum | yes | `RawMaterial` \| `Manufactured` |
| unitOfMeasure | text | yes | UOM code (kg, pcs, m, L, ...) |
| reorderPoint | decimal | no | triggers a future low-stock alert (not in this feature's scope) |
| defaultWarehouseId | uuid | no | FK → Warehouse |
| isActive | boolean | yes | default true |
| createdBy / createdAt / deactivatedBy / deactivatedAt | uuid/timestamp | mixed | audit trail |

Sample rows: `RM-AL6061` (Aluminum 6061 Bar, Raw Material, kg), `FLG-204` (Flange-204, Manufactured, pcs).

### E. Business logic — V-IM-001..006 stated inline in Section C above (no formula catalog — Item Master has no calculations, only validations).

### F. Automations — N/A. Item Master has no scheduled jobs of its own; the reorder-point threshold feeds a future Inventory-feature job, not this one.

### G. API / CLI / voice

| Endpoint | Method | Module gate | CLI | Voice intent |
|---|---|---|---|---|
| `/api/manufacturing/items` | POST | `manufacturing` | `gerp item create` | "create a raw material item called..." |
| `/api/manufacturing/items/:id/deactivate` | POST | `manufacturing` | `gerp item deactivate <id>` | "deactivate item Flange-204" |
| `/api/manufacturing/items/:id/reactivate` | POST | `manufacturing` | `gerp item reactivate <id>` | "reactivate item Flange-204" |
| `/api/manufacturing/items` | GET | `manufacturing` | `gerp item list --type --active` | "list all raw materials" |

### H. UI
- **List view:** columns Name, SKU, Type (chip), UOM, Reorder Point, Status (Active/Inactive); filters by type/status; search by name/SKU.
- **Form:** Name, Type (radio, disabled after creation — changing an Item's type after BOMs reference it is out of scope for v1), SKU (auto-suggested, editable, live uniqueness check), UOM (searchable), Reorder Point, Default Warehouse.
- **Deactivate confirmation dialog:** if V-IM-006 blocks it, the dialog lists the exact blocking BOM/Work Order names, not just a generic "can't deactivate."

### H.1 — Design gate artifacts

**ER diagram:**
```mermaid
erDiagram
    ORGANIZATION ||--o{ ITEM : "owns"
    ITEM ||--o{ BOM_LINE : "referenced as raw material"
    ITEM ||--o{ BILL_OF_MATERIAL : "has version(s), when Manufactured"
    ITEM ||--o{ WORK_ORDER : "produced by"
    ITEM ||--o{ STOCK_LEDGER_ENTRY : "quantity tracked in"
    ITEM }o--o| WAREHOUSE : "default location"
```

**Flow diagram:**
```mermaid
flowchart TD
    A[Planner opens New Item] --> B{SKU already exists?}
    B -- yes --> C["409: SKU {sku} already exists"]
    B -- no --> D{V-IM-001..005 pass?}
    D -- no --> E[Field-level validation error, redisplay form]
    D -- yes --> F[INSERT Item, isActive=true]
    F --> G[Item appears in active pickers for BOM/Work Order]
    G --> H{Deactivate requested later?}
    H -- yes --> I{Referenced by an active BOM/Work Order?}
    I -- yes --> J["409: blocked, lists the referencing records"]
    I -- no --> K[isActive=false, item hidden from pickers, history intact]
```

- [x] ER diagram — done, above
- [x] Flow diagram — done, above
- [ ] Penpot wireframe — **not produced in this pass.** Diagrams can be authored directly; a wireframe needs either manual work in Penpot or a browser-use-driven session (2.9) to build it in the user's own Penpot account. Flagging rather than skipping silently, per the plan's own rule against declaring H.1 satisfied when it isn't (3.1.1).
- [ ] Reviewer + sign-off date — pending your review of this section.

**Implementation task breakdown (M) is not started — correctly blocked until the Penpot box above is checked, per Section 0.3.**

### I. Permissions
| Role | Create | Deactivate | Reactivate | Read |
|---|---|---|---|---|
| Production Planner | Yes | No | No | Yes |
| Inventory Manager | Yes | Yes | Yes | Yes |
| Org Admin | Yes | Yes | Yes | Yes |
| Machine Operator | No | No | No | Yes |

### J. Security checklist — same template as Work Order's (Section 3.1.J); all boxes apply identically (organizationId scoping, role checks, `requireModule` gate, server-side validation, no raw SQL, plus the voice/agent rules added in the audit pass).

### K. Test plan (representative)
| T-id | Given | When | Then |
|---|---|---|---|
| T-IM-001 | No existing item with SKU "FLG-204" | create with that SKU | Item created, Active |
| T-IM-002 | Existing item with SKU "flg-204" | create new item with SKU "FLG-204" | 409, case-insensitive collision caught |
| T-IM-003 | Item referenced by an active BOM | deactivate | 409, lists the referencing BOM |
| T-IM-004 | Item with no active references | deactivate | isActive=false, disappears from active pickers, still readable by ID |
| T-IM-005 | Org A user, Org B's item ID | GET by id | 404, not 403 |

### L. Deployment checklist
- [ ] Migration: create `Item` table (additive)
- [ ] Feature flag: `ff.manufacturing.itemMaster` — off by default
- [ ] Staging smoke test: create → appears in a BOM's material picker → deactivate blocked while referenced → deactivate succeeds once unreferenced
- [ ] Rollback: additive-only migration, safe to leave in place
- [ ] Observability: log line `item.created { orgId, itemId, sku, itemType }`

---

## 6. Frappe HR reference inventory (use as a gap-check, not a rebuild target)

Full 143-DocType inventory lives in `~/Downloads/FRAPPE-HR-Phase-1-Complete-Feature-Inventory.md`. The 15 functional module codes for cross-reference against your existing HRMS:

`SET` Setup/Settings · `ORG` Org & Core HR records · `SFT` Shift Management · `ATT` Attendance & Worktime · `LEV` Leave Management · `REC` Recruitment · `TRN` Training & Skills · `LIF` Employee Lifecycle & Separation · `PER` Performance Management · `EXP` Expenses & Advances · `TRV` Travel · `OVT` Overtime · `TAX` Tax & Benefits · `PAY` Payroll · `GRA` Gratuity.

When a Core HR gap needs filling (Section 4.1, item 3), pull the relevant DocTypes from that inventory and the fully-closed Shift Type spec (`HR-SFT-STY_Source-Closure-and-Remaining-Data.md`) as the depth reference — but write the spec against **this document's Section 3.1 template**, on **your own Prisma/Postgres schema**, not Frappe's.

### 6.1 Gap-audit result (2026-09-21) — the checkable definition of "HRMS complete end to end," per §7 item 3

Every one of the 143 DocTypes was cross-referenced against the current Prisma schema (`rag_backend/prisma/schema.prisma`), module code by module code. This is the audit §0.4/§7 called for — HRMS build-out from here works this list top to bottom, not an open-ended "make it complete" target.

| Code | Frappe scope (count) | What exists in our schema | Status | Concrete gap |
|---|---|---|---|---|
| `SET` | Setup/Settings (4) | `Organization`'s per-tenant HR fields, `PolicyConfig` | Mostly covered | No dedicated settings-screen-per-doctype equivalent, but functionally covered |
| `ORG` | Org & core HR records (6) | `Department`, `Employee` | Partial | No `EmployeeGrade`, `EmployeeHealthInsurance`, `EmployeePropertyHistory` (change audit), `EmploymentType`/`IdentificationDocumentType` as real master tables |
| `SFT` | Shift Management (6) | `ShiftProfile`, `ShiftAssignment` | Partial | No employee-initiated Shift Request, Shift Location, recurring Schedule/roster automation, bulk assignment tool |
| `ATT` | Attendance & Worktime (8) | `AttendanceRecord`, `AttendanceRegularisation`, `BiometricPunch`/`Device`/`Enrollment` | Mostly covered | Biometric coverage arguably exceeds Frappe's own Checkin; no Daily Work Summary or bulk Attendance Tool |
| `LEV` | Leave Management (16) | `LeaveApplication`, `LeaveBalance`, `LeaveAccrualLog`, `CompOffCredit`, `Holiday` | **Partial — biggest gap inside an otherwise-working module** | No Leave Encashment, no Leave Policy templating (leave-type bundles per grade), no blackout/Block List, no formal Leave Period, no bulk Control Panel |
| `REC` | Recruitment (18) | `RecruitmentRole`, `RecruitmentCandidate`, `InterviewRound`, `RecruitmentFormSubmission`, `OfferLetter`, `Agreement` | Mostly covered | A genuinely custom, more coherent pipeline than Frappe's granular split; no Employee Referral tracking, no source/channel analytics |
| `TRN` | Training & Skills (5) | — | **Complete gap — resolved 2026-09-22, see §0.5** | No skills, competency, or training-record model exists at all. Decision: closed by a standalone **Learning** System (peer to HRMS via the `User` link), not an HRMS sub-module — Frappe LMS research showed zero structural coupling to Employee anywhere in its 70-DocType graph. |
| `LIF` | Lifecycle & Separation (13) | `OnboardingSubmission`, `Grievance`, `ExitClearance`, `ExitFeedback`, `ExitCase` | Partial | No Employee Promotion or Transfer as tracked records, no itemized Full & Final settlement statement, no onboarding templates |
| `PER` | Performance Management (12) | — | **Complete gap** | No appraisal, goals, KRA, or feedback system exists at all |
| `EXP` | Expenses & Advances (7) | `Reimbursement`, `ReimbursementFile` | Partial | No cash-advance-before-expense flow, no per-line account/tax mapping |
| `TRV` | Travel (1 in HR itself) | `TravelClaim` | **Ahead of Frappe HR's own owned scope here** | — |
| `OVT` | Overtime (4) | — | **Complete gap** | No discrete, auditable overtime type/slip/component records (may be folded informally into attendance/payslip math today) |
| `TAX` | Tax & Benefits (14) | — | **Complete gap** | No tax exemption declaration/proof-submission workflow — significant for real Indian payroll compliance (80C-style declarations, HRA proof) |
| `PAY` | Payroll (25 — largest module) | `SalaryStructure`, `Payslip` | **Structural gap** | 2 models covering a 25-DocType domain: no batch "Payroll Run" with its own lifecycle, no Salary Component library, no Additional Salary/Arrears/Incentives as distinct types, no Withholding, no Cost Center allocation |
| `GRA` | Gratuity (4) | — | **Complete gap** | No gratuity rules/calculation engine — a statutory retirement benefit, legally required in India |
| `CWF` *(ours — not a Frappe code, added 2026-09-28)* | Contract workforce | `Contractor` (name, GSTIN, man-day and OT rates), `Employee.contractorId` | **Partial — no compliance logic** | Contractor workers are tracked, but nothing covers principal-employer obligations: monthly checking of contractors' PF/ESI remittance, statutory registers, contractor licences. A beachhead differentiator candidate (§1.2.6) |

**Not a gap, a strength worth noting:** `ESISubmission`, `EPFSubmission`, `NominationSubmission` (India-specific statutory onboarding forms) exceed this inventory's core 143 — Frappe pushes that into a separate regional layer this inventory doesn't cover. The gap list above should not read as "behind Frappe everywhere."

**Headline result:** `TRN`, `PER`, `OVT`, `TAX`, and `GRA` are complete zero-coverage gaps, and `PAY`'s batch-run/component-library orchestration layer is a real structural hole even though per-employee payslip generation works. `LEV` is "mostly working, missing policy templating/encashment/blackout tooling," not missing outright. This table is now the reference for scoping HRMS feature-spec work (Section 3.1 template) going forward — resolves §7 item 3.

### 6.2 HRMS statutory acceptance gate (added 2026-09-24, merged audit)

Frappe parity (§6.1) is a coverage checklist, not the definition of legal correctness. A second completion gate, required by §0.4a: **India statutory payroll acceptance.** Scope: PF/EPF, ESI, Professional Tax (per state), Labour Welfare Fund, TDS on salary (both regimes), gratuity, overtime, bonus; **contract-workforce obligations of the principal employer** (added 2026-09-28 — exact obligations confirmed by the reviewer); payroll register; the data behind Form 16/24Q and challans. Requirements: **rules stored as versioned, effective-dated data** (jurisdiction, effective date, approval), not code constants; a rule-change process (draft → diff → approval → effective date); a **regression pack of historical periods** so a rule change never silently alters a closed period; an evidence vault of generated proofs; sign-off by a qualified payroll/statutory reviewer before GA. This plan deliberately asserts no rates or thresholds — those must be verified against current law by that reviewer.

**Research input for the reviewer (2026-09-29, `INDIA-STATUTORY-GST-PAYROLL-...` Part B; official sources, unverified items flagged there).**

Two legal changes the product must already reflect:
- **The Labour Codes have been in force since 21-11-2025.** The old rules still apply until the new rules are notified. Their effects: the "wages" definition with the 50% test; the leaver's wages due within 2 working days; fixed-term gratuity after 1 year.
- **The Income-tax Act 2025 has been in force since 01-04-2026.** Salary TDS moves from s.192 to s.392 and the forms are renumbered: 16→130, 24Q→138, 12BB→124.

The 15 rules the payroll engine must model, each as an effective-dated policy key with a state dimension:
1. ESI coverage is fixed for each contribution period (Apr–Sep and Oct–Mar). An employee covered at the start of a period stays covered for the whole period even if wages rise. The current check tests only the month's gross (§9a), so this is still to build.
2. The PF wage base is a switch: the EPF Act definition or the Code definition. It also covers the ₹15,000 ceiling, the EPS split and rounding.
3. One central "Code wages" calculation with the 50% add-back. The current CTC formula sets Basic at 50% of CTC, which passes the test for the default structure.
4. Professional tax slabs with month overrides (the February rules) and gender bands, plus the ₹2,500 annual cap.
5. A mid-month rule change splits the pay period into segments, and each run keeps a frozen snapshot of the policy it used.
6. A minimum-wage check that includes the April/October VDA revisions and arrears.
7. Income tax per tax year and regime, computed in this order:
   - slabs
   - rebate with marginal relief
   - surcharge with marginal relief
   - cess

   Then the standard deduction and average-rate monthly TDS.
8. A section and form crosswalk from the 1961 Act to the 2025 Act, applied by the earlier of salary credit or payment.
9. Separation clocks: wages within 2 working days and gratuity within 30 days, on an off-cycle run using the state holiday calendar.
10. Gratuity at 15/26, with the 240-day rule, the fixed-term 1-year rule and the cap.
11. Bonus eligibility, the calculation ceiling tied to minimum wage, the 8.33–20% rate and the 8-month deadline.
12. The 50% cap on deductions, with the excess carried forward.
13. Overtime at twice the rate, with per-state hour thresholds.
14. Labour Welfare Fund rules per state.
15. Leave: carry-forward and encashment, the more favourable law winning, and the ₹25 lakh tax cap at exit.

---

## 7. Open decisions / risks

1. **Voice quality at scale (revised 2026-09-21)** — self-hosted pipeline (Whisper + open LLM + open TTS, orchestrated via LiveKit/Pipecat, or a full-duplex model like Moshi/Ultravox — §2.5) needs a real bake-off before committing more than one feature's voice intent to it; self-hosted conversational quality is not guaranteed to match Gemini Live's out of the box, that's the actual tradeoff being made for data sovereignty, not a free win. Confirm Moshi/Ultravox's multilingual maturity specifically before relying on either for non-English commands. **Also confirm the optional Tier-1 fast-path model's context budget against the real HRMS Action Registry schema before picking one** — checked 2026-09-21: Laya defaults to 512/1,024 tokens depending on checkpoint, Von has a full 8,192-token window; measure the actual schema size before assuming either is sufficient (full comparison in the separate voice-architecture research notes).
2. **Systems-only re-audit (added 2026-09-21)** — every existing dotted entitlement key in this document and the codebase (`manufacturing.itemmaster`, any `hrms.*` reference) needs a pass to confirm it's gated on the whole System key, not a stale Sub-Module key, before Manufacturing/HRMS feature work resumes under this plan.
3. ~~HRMS end-to-end scope~~ **Resolved 2026-09-21 — see §6.1.** Full 143-DocType Frappe gap-audit complete: `TRN` (Training/Skills), `PER` (Performance), `OVT` (Overtime), `TAX` (Tax/Benefits), and `GRA` (Gratuity) are complete zero-coverage gaps; `PAY` (Payroll) has per-employee payslips but no batch Payroll Run/component-library orchestration layer; `LEV` (Leave) works end to end but is missing policy templating, encashment, and blackout tooling. §6.1's table is the checkable definition — HRMS feature-spec work proceeds against it, module by module.
4. **Overproduction tolerance / rejection-threshold defaults** (Section 5, V-WO-008 and the QC trigger) — need ARC Enterprises' actual shop-floor numbers, not an invented default. Ask before hardcoding. Paused with the rest of Manufacturing (§0.4).
5. **Machine brands for sensor/MTConnect adapters (Section 4.3, item 3)** — depends on knowing ARC's actual machine brands (Haas/Fanuc/Mazak/etc.) to pick the right adapter. Confirm before scheduling that feature. Paused with the rest of Manufacturing (§0.4).
6. **CLI distribution** — decide npm-publish-private vs. a signed standalone binary before Section 4.1 item 4 is built, since that affects the oclif project setup.
7. **CV model accuracy on ARC's actual parts (Section 2.6)** — the self-hosted-model default is a cost decision, not an accuracy guarantee; needs a real trial against ARC's parts and tolerances before Section 4.3 item 6 is scheduled. Paused with the rest of Manufacturing (§0.4).
8. ~~**Activepieces vs. §2.15's Automation model (added 2026-09-23, from the first plan audit)**~~ **Resolved provisionally 2026-09-24 — see §2.9.** Original entry: §2.9 lists Activepieces as adopted for embeddable workflow automation, but §2.15's own Trigger/Action/Automation/RunLog entity model, built directly on the Action Registry, never says whether Activepieces is the runtime underneath it, is superseded by it, or covers a separate narrower case. Resolve with one sentence in §2.15 before either is built against. Full findings: `~/Downloads/GLOBALERP-PLAN-AUDIT-Claude-Pass1.md`, finding F7.
9. **H.1 design-gate compliance is still 0% (tracked here 2026-09-23, previously only noted in §3.1.1)** — Item Master has ER + flow diagrams but no Penpot wireframe; Work Order has neither. No owner or deadline exists for closing this before any Section M implementation task legitimately starts. Full findings: `~/Downloads/GLOBALERP-PLAN-AUDIT-Claude-Pass1.md`, finding F10.
10. **Platform Operations** — *status 2026-09-28: specified in §2.17 (with `scope: platform` Actions and access modes); not built.* Original entry (added 2026-09-23, from the first plan audit) — no section anywhere specs signup, payment gateway choice, trial/freemium policy, self-serve entitlement changes, or tenant data export/offboarding for GlobalERP's own customers (distinct from the `Billing`/`Collections` Systems sold *to* customers). Without this, HRMS being feature-complete still isn't sellable end to end. Full findings: `~/Downloads/GLOBALERP-PLAN-AUDIT-Claude-Pass1.md`, finding F2.
11. **No MFA/SSO, no stated backup/DR posture** — *status 2026-09-28: specified in §2.16 (MFA by GA, RPO/RTO, restore drills, production profile); not built.* Original entry (added 2026-09-23) — confirmed via direct schema check: zero MFA/TOTP/SSO fields exist. Add MFA to Core Auth's roadmap item (§4.1 item 2) and a backup/DR stance before HRMS reaches a real customer's payroll data. Full findings: `~/Downloads/GLOBALERP-PLAN-AUDIT-Claude-Pass1.md`, finding F4.
12. ~~**Existing design system not referenced**~~ **Resolved 2026-09-24 — §2.7a, and required in §3.1.H since 2026-09-28.** Original entry (added 2026-09-23) — a real, lint-enforced shadcn/ui token system already exists in the codebase; add a pointer to it in §2.7 and require its use in the H.1 gate before the next feature's UI spec is written. Full findings: `~/Downloads/GLOBALERP-PLAN-AUDIT-Claude-Pass1.md`, finding F5.
13. **HRMS competitive research has no India-native HR-tech pass (Keka/greytHR/Darwinbox) (added 2026-09-23, from the first plan audit)** — every HRMS competitive pass done so far (Zoho, BambooHR, Workday, Gusto) is Western; the actual first comparison set for an Indian buyer hasn't been researched at the same depth. Full findings: `~/Downloads/GLOBALERP-PLAN-AUDIT-Claude-Pass1.md`, finding F3.
14. **Canonical Person/Party substrate (added 2026-09-24, merged audit)** — Core owns a bare Employee, LMS links via `User`, CRM will have Contacts, and the Mailchimp "one Person shared across Systems" pattern (§0.5a) was recorded but never adopted or rejected. Decide before the second System is specced. Also decide whether HRMS-enforced training mandates (departmental compliance) bind to LMS via peer-sync of `Employee`.
15. **Owner decisions on the business model** — *defaults taken 2026-09-28, see "Start here"; the only open owner action is naming 5 businesses that fit the first-customer profile.* Original entry (added 2026-09-24) — beachhead confirmation and 5 named prospects/design partners (§1.2.6); price points and bundle ladder (§1.2.2–1.2.3); payment gateway (Razorpay vs Stripe) and GST invoicing for our own invoices (§2.17); retention window after cancellation; whether a tiny-org free tier is worth it once unit cost is known.
16. **Region topology** — *largely moot 2026-09-28: the system runs self-hosted with app and DB together (§2.1); applies again only when a hosted SaaS region is chosen.* Original entry (added 2026-09-24) — compute and database must be co-located; verify each provider's actual regions and measure real latency first (§2.16). Also verify what Supabase's chosen plan gives for PITR/RPO.
17. **Legal and statutory verifications (added 2026-09-24)** — (a) whether to obtain a one-time legal review of the research method (§2.10); (b) counsel's view on GlobalERP's DPDP processor role and obligations (§2.18); (c) the exact scope and wording of the accounting-software edit-log requirement under India's Companies (Accounts) Rules (§2.18); (d) the qualified statutory reviewer for §6.2. *Default 2026-09-28: one legal review before the first paying outside customer, not before building; (a) is prioritised because the §6 inventory is consumed first and the research sources are GPL/AGPL (§2.10).*
18. **Switch on tenant isolation (added 2026-09-28, Opus Pass-2 F01)** — the full remaining list is in §2.3a's implementation status. Blocks a second tenant and real payroll data; first in §4.1b.
19. **India HR incumbent pass (greytHR, Keka, Darwinbox, Zoho Payroll India) (added 2026-09-28)** — replaces the open part of item 13 with a sharper purpose: collect INR prices and packaging (§1.2.1), check biometric-integration depth, and test the contract-workforce hypothesis (§1.2.8e). Research only; allowed in parallel with building. **Done 2026-09-29** (`INDIA-HR-COMPETITORS-...`). Findings:
    - **Contract-workforce hypothesis supported, not yet proven.** None of the five documents a contractor master, CLRA registers or principal-employer checks; the cells are "Unclear", so confirm in demos.
    - **Biometric sync is a documented weak spot** (Keka user reports; Zoho leaves it to the customer's API calls; RazorpayX has none).
    - **The real small-headcount price with attendance** is about ₹87–90 per employee per month on greytHR, and about ₹125–175 at 20 heads once base fees are counted. Keka and Darwinbox publish no price.
    - **All five gate features by plan** (attendance, geo-fencing, multi-company, helpdesk). This supports selling the whole System with no feature gates.
    - **None documents Hindi or Marathi voice for shop-floor workers, and none offers self-hosting.**
    - **No Tally integration was verifiable** for any of them.
20. **Payroll Run + Review as the next worked spec (added 2026-09-28)** — §4.1b journey 4, full tier, with its H.1 artifacts on the design system.
21. **Replace the text-to-SQL assistant with registered report Actions (added 2026-09-28)** — §1.4 row 5, §2.20. Until then it is contained: outside AI is off unless `ALLOW_EXTERNAL_AI=true`; generated SQL runs read-only with a 5-second limit and cannot touch credential columns; the assistant requires login and takes the department from the login only.
22. **Speed fixes (added 2026-09-28)** — production frontend build, vector-index dimension, one RLS transaction per request (§2.20).
23. **Dead-code and script cleanup (added 2026-09-28)** — the list in §2.20; owner confirms before anything is deleted.
24. **Automated code review with open-code-review (added 2026-09-28)** — `@alibaba-group/open-code-review` v1.12.9 is installed; running it across the codebase (682 files, ~131k lines) was blocked by the session's data-exfiltration safeguard because it is a third-party tool processing the whole codebase. It needs the owner's explicit permission, or an AI provider configured with the owner's own key (`ocr config provider`).
25. **Workspace proof of concept before any build (added 2026-09-30)** — a one-week test: render Hindi, Marathi, Tamil, Telugu, Bengali and Gujarati text in the native editor and in Collabora Online, on a cheap Android phone and on a 4-core, 8 GB server; and get Collabora's written confirmation that its free binaries may be run in production by a SaaS vendor (its licence is MPL-2.0, but this is UNVERIFIED). See the Workspace bullet in §1.1 and `~/Downloads/WORKSPACE-SUITE-Inventory-and-Options.md` §3.7.
26. **Foundations before customer #2 (added 2026-09-30)** — the boring work that decides trust, in this order: tenant isolation (§2.3a), backups with a daily proven restore, a job queue and separate worker for polling, payroll, PDFs and imports, health checks and resource limits, migrations that stop the start-up when they fail, multi-factor sign-in for admins, and the Payroll Review screen. Full reasoning and worst-case playbooks: `RESILIENCE-AND-SCALE.md`.
27. **Enterprise-readiness track (added 2026-09-30)** — because the buyer range is 25 to 50,000+ employees, a parallel track starts once the Core control layer exists: single sign-on (SAML/OIDC) and directory sync (SCIM), delegated administration, dedicated and data-resident deployments (§2.3a Tier 2/3), sandbox environments, an API catalogue with per-customer rate limits, SOC 2 and ISO 27001 evidence, a security pack for questionnaires, and 24×7 support with contractual service levels. The revised domain order is in `DOMAIN-EXPANSION-ANALYSIS.md` §5.6; the architecture for very large customers is in `RESILIENCE-AND-SCALE.md` §4.3.
28. **Rotate every committed secret (added 2026-09-30, needs the owner)** — the database password and JWT secret sit in plain text in `docker-compose.yml` and `rag_backend/.env`, and `rag_backend/.env.company-reference.DO-NOT-USE` (the original client's third-party keys) is tracked and was pushed to GitHub (currently private). Rotate the database password, the JWT secret and every third-party key; then untrack the files and add them to `.gitignore`; then make the app refuse to start without a strong JWT secret (it now falls back to a public default). Rotating matters more than deleting: the old values stay in git history. Kept separate from other work because only the owner can rotate the third-party keys.
29. **Second country: owner decision under §0.4a (added 2026-10-03)** — the market study (`~/Downloads/MARKET-EXPANSION-Willingness-To-Pay.md`, §1.2.10) recommends the UAE second and the UK third, each only behind a gate (a named design-partner customer with a signed pilot, a named local statutory reviewer under contract, parallel runs with zero unexplained variance). It also recommends **no foreign feature work now**; only the existing designs are made country-neutral (section 4 of that file). Because this changes the plan's India-first focus, it needs the owner's explicit yes before any work starts.
30. **Retain a technology and data-protection lawyer (added 2026-10-03, needs the owner)** — one engagement to confirm `COMPLIANCE-REGISTER.md` and the UNVERIFIED items in its four research files, the green/amber/red licence approach and the self-hosted delivery terms (§2.10), the data-processing agreement and the processor-versus-controller role per country, the 13 Nov 2026 and 13 May 2027 India DPDP dates, the EU Cyber Resilience Act and NIS2 scope (our self-hosted installer is likely in scope; the reporting duty has applied since 11 Sep 2026), and the AI scope rule. Also name a privacy contact whose name appears in the product.
31. **Ten-day compliance sprint (added 2026-10-03, needs the owner's go-ahead)** — the smallest fixes that remove the most legal exposure, in `COMPLIANCE-REGISTER.md` §5.3: rotate secrets (owner), deny-by-default login, a first privacy notice with acknowledgement, narrower audit rows and masking, AI data controls with a per-customer opt-in, TLS and security headers and non-root containers, login throttling and session revocation, backups and a retention and anonymisation job, replacing PyMuPDF and `yfinance`, and the legal artefacts (security policy, breach runbook, record of processing, DPA template). It overlaps item 26 (foundations) and item 28 (secrets); do them as one programme.

## 8. Branding removal — status

**Client name ("COMPANY") — done.** 313 occurrences across 94 files → down to 38, and every remaining one is a deliberate, categorized exception, not a miss:
- `Agreement.companyData` — a real Prisma field mapped to a live migration column; left alone because renaming it needs a coordinated new migration (schema + 4 call sites together), not a text edit. Tracked as its own future small task.
- `docs/COMPANY-MoM-MoM.pdf` — binary historical meeting-minutes file, can't be text-scrubbed; owner's call whether to delete it.
- `IMPLEMENTATION_PROMPT.md` — deliberately left untouched; it documents real safety-critical facts (which files hold live prod credentials, the real GSTIN, the remote to never push to) and scrubbing it risks losing that context.
- `rag_backend/.env.company-reference.DO-NOT-USE` — correctly preserved, quarantined on purpose per an earlier explicit instruction, not a miss.
- All 7 `docs/reference/hr-forms/COMPANY_*.md` letterhead files renamed (client name dropped from filenames) and content scrubbed.
- Verified: committed as `8037b02` on the `main` branch, confirmed via the GitHub API to show `Aditya Chavan <chavanadityawork@gmail.com>` as the author — no client-identity trace in the commit itself.

**Old product name ("Global-ERP" / "Global-ERP") — done.** 496 occurrences across 93 files → 230 remaining, all deliberate exceptions: real external/infra identifiers needing a coordinated migration rather than a text edit (the `erp_app` Postgres role, the persisted `"globalerp"` theme id/DB default, seeded `@globalerp.com` demo emails, real deployed hostnames, the real `company/Global-ERP` GitHub repo, historical backup filenames/folders), plus this document and the audit log itself (which correctly quote the old name as the literal thing being described). Coincidental non-branding matches were correctly left alone too — a demo vendor named "Global-ERP Car Mix" and a Finance-module example project named "Global-ERP" are not the software's name. Verified (keyframe/localStorage/event-name consistency, no orphaned references, no secrets touched) and committed as `4588f0f`.

---

## 9. Repository & deployment status

**Track B (SaaS rebuild) repository:**
- `https://github.com/AdityaChavan02/Global-ERP.git` — created, `origin` remote set, first commit (`8037b02`, branding cleanup + this plan) pushed to `main`.
- Git identity resolved cleanly: this repo's local config uses `Aditya Chavan <chavanadityawork@gmail.com>`; the `globalerp` folder (the real, still-active COMPANY client work) correctly keeps its own isolated `company`/`ai@company.in` identity and remote — untouched, as intended.
- `gh` CLI now defaults to the `AdityaChavan02` account (confirmed active); the `company` and `amodchavan1104` accounts remain logged in on this machine but are no longer the default for any new operation.
- Open, low-priority: the machine's **global** git config (`~/.gitconfig`) default identity is still `amodchavan1104` — only matters for a brand-new repo that never sets its own local override. Not fixed yet; flag if it should be.

**Track A (father's company deployment) — updated 2026-09-28:** it runs as tenant #1 of this repository (§0.4). A self-hosted Docker deployment already exists in the repo (`docker-compose.yml`, served on the LAN through the frontend proxy); before real payroll data it needs the production profile in §2.16 and tenant isolation (§2.3a). The remaining owner facts:
1. What should the deployed instance's `{{ORGANIZATION_NAME}}` / `{{ORGANIZATION_GSTIN}}` actually be — the father's company's real legal name/GSTIN? (Distinct from "Global-ERP," which is the fixed *product* name across every deployment, confirmed 2026-09-18.)
2. ~~Where should this copy live?~~ Decided 2026-09-28: in this repository, as tenant #1 — no separate copy.
3. Hosting for this specific instance — same Supabase project as the SaaS rebuild, or a fresh one dedicated to this deployment?

None of Track B's open architecture questions (Action Registry build-out, Dynamic View Composer, Manufacturing roadmap) block this — Track A can ship on the current, already-working, de-branded codebase as soon as the three answers above exist.

---

### 9a. As-built register (added 2026-09-28 — what exists in code, whether or not it went through the gate)

Features ship; the plan must say so. Gate status: **Gated** (H.1 done before build), **Retro** (to
be documented at the lightweight tier after the fact), **Exempt** (Track A operational fix).

| Date | Commit | What shipped | Gate status |
|---|---|---|---|
| 2026-09-20 | `bf5c9b6` | Self-hosted Docker deployment; multi-tenant schema fix; pgvector migration; local file storage; HR/route fixes; rebrand | Exempt (deployment) |
| 2026-09-20 | `897d34c` | Shift/roster/contractor model, eSSL TCP poller, Company Settings API, EPC data cleanup | Retro |
| 2026-09-20 | `cc5535c` | Company Settings UI, biometric device LAN-pull config UI | Retro |
| 2026-09-20 | `5d5e67c` | Company configurations (product overhaul) | Retro |
| 2026-09-28 | (uncommitted) | RLS client fails closed in production + test `rlsFailClosed.test.ts` | Exempt (security fix) |
| 2026-09-28 | (uncommitted) | Chat endpoints require login and ownership, no longer return password hashes; outside AI gated behind `ALLOW_EXTERNAL_AI`; TLS certificate checks re-enabled (3 files had disabled them process-wide); AI-written SQL read-only, time-limited, credential columns blocked; AI search requires login and takes the department from the login. Test `aiSafety.test.ts`. Backend rebuilt; verified live (anonymous chat and AI search → 401) | Exempt (security fix) |
| 2026-09-28 | (uncommitted) | **ESI rule corrected** in the backend salary service, the frontend CTC calculator and the backend test: ESI now applies when *gross* monthly wages are at or below the ceiling (₹21,000) and is charged on gross — previously it applied *above* the ceiling and was charged on basic (inherited from the original client's tool). Backend type-check passes; needs the statutory reviewer's confirmation (§6.2). Also added `docs/official/PRODUCT-FUNCTION-MAP.md` (every built and planned function) | Exempt (statutory correctness fix) |
| 2026-09-29 | (uncommitted) | Exit checklist updated for the Income-tax Act 2025 and the Labour Codes: "Form 130 (formerly Form 16)", and final wages due within 2 working days of exit (`ExitProcessPage.tsx`). Known gap recorded: ESI contribution-period continuity (§6.2 engine rule 1) is not built yet | Exempt (statutory label fix) |
| 2026-09-30 | (uncommitted) | **Security and correctness fixes from the code-grounded audit (`RESILIENCE-AND-SCALE.md` §3), backend rebuilt and verified live.** (1) Storage: every path is confined to its bucket (`resolveInside`), upload folder names must match a strict pattern (`safeFolder`, 400 otherwise), and the list, delete and test routes plus `/api/mail/send` now require login; upload stays open by design for candidates. Six new tests (`tests/hrms/storagePathGuard.test.ts`) pass; anonymous requests to the closed routes return 401; traversal folders return 400; a normal upload still returns 200. (2) The backend container now runs in `Asia/Kolkata` (Compose file and Dockerfile), before any attendance rows exist. This rebuild also put the 2026-09-29 ESI fix live. **Still open from the audit:** run as non-root, deny-by-default auth on about 60 handlers, tenant isolation in the data model, backups, secret rotation (§7 item 28), payroll dated rules, attendance self-heal, payslip queue | Exempt (security fix) |
| 2026-10-03 | (uncommitted) | **Resilience fixes from the fault-injection tests (`RESILIENCE-AND-SCALE.md` §3.5), rebuilt and verified live.** (1) `GET /api/health` returns 200 only when the database answers within 3 seconds, else 503 "degraded" (checked both ways), used as the Docker health check; (2) a last-in-chain Express error handler answers with a plain message and never exposes a stack trace; (3) graceful shutdown on SIGTERM and SIGINT (a `docker stop` now takes 1 second with a clean-exit log); (4) every service keeps at most three 10 MB log files; (5) the API waits for a healthy database before starting. Type-check clean; 162 rows in 116 tables before and after; all services healthy. Changes in `app.ts`, `server.ts` and `docker-compose.yml`. Also this day: the first proven restore (dump 2 s, restore 4 s, counts matched), and the full compliance research and audit (§2.22) | Exempt (resilience fix) |

| 2026-12-01 | (uncommitted) | **Asset management, built on the owner's direct instruction** although company machines and fixed assets sit with later Systems in this plan (§0.4): company and employee assets, history, QR/barcode scan, maintenance schedule and log, schedule-based cost forecast with senior-management approve/raise, consumable stock. Also: notification day groups, punch screen shows today's In/Out. New libraries @zxing/browser (MIT) and @zxing/library (Apache-2.0). Migration `20261217000000_assets` | Retro (to be documented at the lightweight tier) |
| 2026-12-24 | (uncommitted) | **Training space and student register, built on the owner's direct instruction** although Learning is a separate System that this plan places after HRMS (§0.4). Training has its own space on the dark rail; staff of the training department get it. Students are kept apart from employees (tables `tr_students`, `tr_courses`, `tr_batches`, `tr_enrolments`, `tr_attendance`), with their own sign-in page (`/student`), session and routes (`/api/student`, `/api/training-centre`); under-18 sign-in stays shut until a guardian's consent is recorded. Test `studentPortal.test.ts`. ER and flow: `docs/hr-training-recruitment-gap-map.md` §6. Published 2026-12-24 | Retro |
| 2026-12-24 | (uncommitted) | Department skill matrix with the workbook's four skill lists, rating history (`hr_skill_ratings`) and six-monthly review flag. Test `skillMatrix.test.ts`. Published 2026-12-24 | Retro |
| 2026-12-24 | (uncommitted) | HR workbook forms (training needs, attendance, fees, KRA, appraisal, probation, candidate review, handover, exit notes), organisation chart, HR MIS. Test `hrForms.test.ts`. Not yet published | Retro |

Rule going forward: HRMS journey work (§4.1b) goes through its spec tier before build; urgent Track A
fixes may ship first and are then listed here as Exempt or Retro within the same week.

## 10. Documentation review workflow (interim, until the Dynamic View Composer exists)

Decided 2026-09-18: live voice discussion of this document happens in **NotebookLM** (upload this file + `IMPLEMENTATION_PROMPT.md` as sources, use its voice/audio mode to discuss section by section), and the resulting decisions are brought back here for Claude Code to actually apply as edits — a two-step loop, not a connected one, until Section 2.2.2's own Dynamic View Composer eventually closes that gap for real. AionUi and ChatGPT Canvas were both evaluated and explicitly not pursued for this (2.9) — NotebookLM plus this manual reconciliation step is the standing process.

---

## Next step

The execution discipline changed (Section 0.3): **implementation does not come next.** Per the two-pass gate model, and per the Track A/B split in Section 0.4:

**Track A (do this first — it's simpler and a real business is waiting):** answer the three questions in Section 9 (company identity, deployment location, hosting target) so the father's-company copy can actually be created and deployed.

**Track B, once Track A is handled — HRMS only (§0.4, §0.4a):**
1. **Gate 0:** review the [Architecture Map artifact](https://claude.ai/artifact/2AedhqZxsBQtHB59TxPHAt) and confirm it, then export it into the repository as Mermaid so it is versioned and reviewable (§2.7a).
2. **Close the plan-level blockers that decide whether HRMS is sellable and safe:** sign off §2.17 (Platform Operations), confirm the §2.16 NFR/DR numbers and the region topology (§7 item 16), review the §2.18 data-protection matrix, and settle the §1.2 owner decisions (§7 item 15).
3. **Switch on tenant isolation (§2.3a status list; §7 item 18)** — before a second company or real payroll data.
4. **Then, per HRMS journey in §4.1b, starting with Journey 4 (Payroll run + review):** produce its ER diagram + flow diagram + Penpot wireframe (the H.1 gate, on the existing design system, §2.7a), review it, and only then start its Section M tasks. **Manufacturing's Item Master (§5A) is paused — do not start it under this plan (§0.4).** (Corrected 2026-09-24: this section previously named Item Master as the first feature, contradicting §0.4.)
