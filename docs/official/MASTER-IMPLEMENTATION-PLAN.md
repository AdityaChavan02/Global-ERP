# GlobalERP — Master Implementation Plan
**Status:** Living document. This is the governing plan for the product going forward — the one referenced above every future "build feature X" session.
**Supersedes-in-spirit, does not delete:** `PRD.md`, `SRS.md`, `FRS.md`, `ARCHITECTURE.md` etc. in this folder document the *original single-tenant build* this codebase started from (built for one architecture/construction firm client), frozen as of the private-fork split (see `IMPLEMENTATION_PROMPT.md` at repo root). They remain useful as historical reference and as a working example of the existing HRMS/PMG UI, but they describe a single-tenant product built for one company. All identifying references to that original client are being removed from the codebase and documentation as a standing rule (see Section 0.3) — this product has no client name baked into it anywhere. This document describes the **go-forward product**: a modular, multi-tenant SaaS ERP, sold module-by-module, controllable by CLI and voice, starting from the same codebase.
**Created:** 2026-09-18 · **Last revised:** 2026-09-18 (added AI/Hardware pillar, design-freeze execution model, diagramming tool decisions)

**Architecture review artifact (Gate 0 — read this first):** [GlobalERP Architecture Map](https://claude.ai/artifact/2AedhqZxsBQtHB59TxPHAt) — whole-system ER diagram, request-flow diagram, module map, and the design-tool decisions from Section 2.6/2.7 below, rendered visually. Walk through this before reading the rest of this document.

---

## 0. What this document is, and how it's meant to be used

This is not a spec you read once. It is the **spine** every future feature build attaches to. The working rule is:

> **One feature at a time.** Pick the next feature off the roadmap in Section 5. Write its full atomic spec using the template in Section 4. Build it. Secure it. Test it. Deploy it. Check it off. Only then move to the next feature.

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

Your actual codebase (`Frontend/` React+Vite+TS, `rag_backend/` Node+Prisma+Postgres) already has a working HRMS with attendance, leave, employee master, and a PMG (Project Management Group) cluster for the architecture-firm workflow. The Frappe HR inventory in Section 5.1 is your checklist of what a *complete* HR module looks like — cross it against what you've already built, module by module, rather than re-deriving it from scratch. Do not rebuild what you already have; use the inventory to find gaps.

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

This means the per-feature template in Section 4 gains a new subsection between H (UI specification) and J (Security checklist): **H.1 — Design gate artifacts (ER diagram, flow diagram, Penpot wireframe link, reviewer sign-off date)**. No feature is "ready to build" without it filled in.

---

## 1. Product vision and business model

**Vision:** one system where every kind of company data — people, money, sales, decisions, defects, blockages, everything currently tracked in someone's head, a spreadsheet, or not tracked at all — lives centrally, so a manager can see the real state of the business and decide faster, with better information, than competitors running on spreadsheets and phone calls.

**Business model:** modular SaaS.

- **Core (every client gets this, always on):** Organization/tenant management, Auth/RBAC, Employee master, basic HR (attendance, leave), basic Finance (invoicing, expenses), Notifications, the CLI, the voice-control layer, the BI/dashboard shell.
- **Industry packs (sold separately, toggled per organization):**
  - **Manufacturing Pack** — Work Orders, BOM, Raw Material Inventory, Machine & Tooling, Quality/NCR, CAD/CAM library. (This is ARC Enterprises' pack.)
  - **Architecture/Construction Pack** — the existing PMG/design-department cluster, already built (the pack this codebase originated from, now a reusable template for "how a pack looks").
  - Future packs (Trading, Retail, etc.) follow the same shape.
- **AI & Hardware layer (cross-cutting, independent of industry — see Section 2.6):** computer vision (QC inspection, part counting), hardware/device connectivity (machines, sensors, scanners, biometric terminals), predictive maintenance. Any pack can use it; no pack requires it to function.
- **Other cross-cutting add-ons (sold independently of industry):** advanced BI/analytics, voice-control seats, API/integration access, extra storage/retention tiers.

**How "modules" become real, not just a marketing phrase:** every feature build in this plan must declare which module it belongs to (Section 4.1) and must be gated by an entitlement check server-side (Section 3.2) — never a client-side "if industry === manufacturing" that a browser dev-tools edit could bypass. This is a security requirement, not a nice-to-have: an org without the Manufacturing entitlement must get a 403 from the API, not just a hidden menu item.

---

## 2. Architecture decisions

### 2.1 Stack (confirmed — do not re-litigate per feature)

| Layer | Choice | Why |
|---|---|---|
| Frontend | React + Vite + TypeScript (existing) | Already built; matches Carbon/Eryxon Flow/Twenty CRM reference stacks researched earlier — cheap to port UI ideas from them. |
| Backend | Node.js + Express-family + Prisma (existing) | Already built. |
| Database | PostgreSQL, single shared DB, `organizationId` column per tenant table + RLS | Per `IMPLEMENTATION_PROMPT.md`'s confirmed multi-tenant direction (2026-09-15). |
| Hosting | Cloudflare Pages (frontend) + Render (backend) + Supabase (Postgres/pgvector/storage) | Confirmed in `IMPLEMENTATION_PROMPT.md`; India-resident data (Supabase Mumbai), compute in Singapore (closest Render region). |
| Queue/background jobs | Node-native (BullMQ or equivalent) against Postgres/Redis | Needed for the scheduled-job patterns in Section 4 (attendance processing, NCR escalation, etc.) — Frappe's RQ/scheduler is the reference behavior model, not the reference implementation. |
| CLI | **oclif** (TypeScript, plugin architecture) | See 2.4. |
| Voice | **Gemini Live API** as the default provider | See 2.5. |

Every feature spec in Section 4 must map its "Implementation notes" subsection onto this table — no feature gets to introduce a new framework/library without a one-line justification here first.

### 2.2 Modular entitlement architecture

- `Organization` table carries a `plan` and a `modules` set (e.g. `["core", "manufacturing"]`).
- Every module-specific API route is wrapped in a single shared middleware, `requireModule("manufacturing")`, checked **before** the RBAC role check, not instead of it. Two failure modes must both return the correct error: no entitlement (403 `MODULE_NOT_LICENSED`) vs. entitlement present but role lacks permission (403 `FORBIDDEN`).
- Every module-specific Prisma model is still just a normal table with `organizationId` — modules are an **authorization concept**, not a separate schema/database. This avoids the trap of "manufacturing schema" vs "architecture schema" diverging over time.
- The CLI and voice layers (2.4/2.5) call the exact same API, so entitlement is enforced once, centrally — a voice command "create a work order" for a non-manufacturing org gets the same 403 a browser click would.

### 2.3 Multi-tenant model

Already decided in `IMPLEMENTATION_PROMPT.md`: `Organization` becomes first-class, every tenant table gets `organizationId`, RLS is extended with an org dimension layered on top of the existing role dimension. This plan does not re-decide that; every new feature's data model (Section 4.6) must include `organizationId` on every new table from day one — retrofitting it later is the expensive path.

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

Researched current (Sept 2026) pricing before deciding, not from memory:

| Provider | Audio in | Audio out | Free tier | Verdict |
|---|---|---|---|---|
| **Gemini Live API** | ~$0.005/min (Flash Live tier, $3/M audio tokens) | ~$0.018/min ($12/M tokens) | Yes — Google AI Studio, no credit card needed for development | **Chosen default.** Roughly 10–30x cheaper than OpenAI at scale; free tier means zero cost while building and demoing. |
| OpenAI Realtime API | ~$0.06/min | ~$0.24/min | None found | Rejected on cost — ~12x pricier than Gemini on input, ~13x on output. |
| Grok (xAI) voice | Not independently verified at comparable granularity | — | — | Not chosen: no clear cost/quality edge over Gemini was found in current research; revisit only if Gemini's tool-calling/function-calling quality proves insufficient. |
| Open-source (Whisper STT + local TTS, or browser Web Speech API) | Free (self-hosted compute or browser-native) | Free | Yes | **Phase 0 fallback**, not the target architecture — lower conversational quality, no true "live" barge-in/interruption handling, but genuinely $0 and works today for a basic "say a command, get a confirmation" loop. |

**Recommended rollout, cheapest-first:**
1. **Now (near-zero cost):** browser-native `Web Speech API` for basic dictation ("create work order for part X, quantity Y") parsed into a structured command and confirmed before executing — good enough for a first voice-control demo, zero API cost, works in Chrome-family browsers.
2. **Once revenue justifies it:** swap in Gemini Live API for true conversational voice (interruption, follow-up questions, "what's blocking Order #4521 right now" style ad-hoc queries against live data) — same $0 to start via the AI Studio free tier, pay-as-you-go beyond that.
3. **Function-calling contract:** whichever provider is active, voice commands resolve to the exact same typed action schema the CLI (2.4) uses — one "intent → API call" mapping shared by voice, CLI, and any future chat interface, so business logic is never duplicated a third time.

Sources: [Gemini pricing in 2026 (CloudZero)](https://www.cloudzero.com/blog/gemini-pricing/), [Google Gemini pricing vs OpenAI (Solvimon)](https://www.solvimon.com/pricing-guides/openai-vs-gemini), [Realtime Voice API Cost Calculator (induwara.lk)](https://induwara.lk/tools/ai-realtime-api-cost-calculator), [Building a production TypeScript CLI in 2026: oclif vs commander vs custom](https://dev.to/thegdsks/building-a-production-typescript-cli-in-2026-oclif-vs-commander-vs-custom-9ah), [Best CLI Frameworks for Node.js in 2026 (PkgPulse)](https://www.pkgpulse.com/guides/best-cli-frameworks-nodejs-2026)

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
- Screen-by-screen: list view (columns, filters, indicators), form (fields, mandatory, auto-fill/fetch behavior, disabled-when), buttons (label, confirm text, what they call), empty/loading/error states, mobile behavior if applicable.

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

**K. Test plan**
- One test per validation, one per formula, one per edge case, one per job, from Section C/E/F. Include at least one test that deliberately tries to violate the security checklist (e.g. org A user hitting org B's record ID).

**L. Deployment checklist (mandatory, every feature)**
- [ ] Migration written and reviewed (additive, no destructive column drops without a backfill plan)
- [ ] Feature flag/entitlement wired so it can be toggled off instantly if broken in prod
- [ ] Staging smoke test of the happy path + at least one edge case
- [ ] Rollback plan stated (revert migration path, or forward-fix plan if migration is one-way)
- [ ] Observability: what log line / metric proves this feature is working in prod

**M. Implementation task breakdown**
- Ordered task list (schema → business logic functions → jobs → API → UI → CLI → voice intent → tests), each small enough to build in one sitting, each with a "definition of done."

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
| 1 | Organization model + `organizationId` scoping | **In progress per IMPLEMENTATION_PROMPT.md** | Foundational — nothing below is safely buildable until this exists. |
| 2 | Auth/RBAC + module entitlement middleware (`requireModule`) | To build | Implements Section 2.2. |
| 3 | Employee master, Attendance, Leave (existing HRMS) | **Mostly exists** | Audit against the Frappe HR inventory (Section 6) for gaps; do not rebuild what already works. |
| 4 | CLI skeleton (`gerp` + oclif core plugin) | To build | Auth login + one read command (`gerp employee list`) as the first proof. |
| 5 | Voice skeleton (Web Speech API → intent → API call) | To build | One command end-to-end ("mark attendance") before expanding. |
| 6 | BI/dashboard shell (Metabase pointed at Postgres, or an in-app equivalent) | To build later | Needs real module data to be worth building first. |

### 4.2 Manufacturing Pack (ARC Enterprises — the new work)

Dependency-ordered; each row becomes a Section 3.1 spec when its turn comes:

| Order | Feature | Depends on |
|---|---|---|
| 1 | **Raw Material / Item Master** (steel, MS blocks, aluminum, scrap — the base "thing" everything else references) | Core Org/RBAC |
| 2 | **Bill of Materials (BOM)** — finished part → raw material breakdown | Item Master |
| 3 | **Work Order (Job Card)** — the core production directive | BOM, Item Master |
| 4 | **Raw Material Inventory / Stock Ledger** — consumption on Work Order start, receipt on PO | Item Master, Work Order |
| 5 | **Machine & Tooling Master** — machine list, tooling life/wear tracking, maintenance schedule | Work Order (machine assigned to job) |
| 6 | **Quality Inspection / NCR** — ±0.005mm tolerance logs, reject rate, ISO 9001 non-conformance | Work Order |
| 7 | **CAD/CAM Library** — versioned CNC programs and models linked to Item/BOM | Item Master |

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

### E. Business logic — see F-WO-001, F-WO-002, V-WO-001..008 inline in Section C above (kept next to the step that uses them, per the anti-vagueness rule in the original methodology — no formula/validation is stated without its exact predicate).

### F. Automations
- **Job: `flagOverdueWorkOrders`** — daily 00:00 org-local time. Selects `WorkOrder WHERE status='In Progress' AND plannedEndDate < today`. Sets a `isOverdue` flag (does not change `status`) and enqueues a notification to the assigned Planner. Idempotent: re-running it just re-confirms the flag, never double-notifies within the same day (dedupe key = `workOrderId + date`).

### G. API / CLI / voice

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
- [ ] Feature flag: `manufacturing.workOrder` — off by default, on only for orgs with the entitlement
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
8. Voice: `workorder.create` intent (Web Speech API phase, per 2.5) — *DoD: spoken command produces a confirmed Draft order*
9. `flagOverdueWorkOrders` job — *DoD: manually back-date a test order, run the job, confirm the flag + notification*
10. Security/deployment checklist items (J/L) — *DoD: every box checked or explicitly deferred with a tracked follow-up*

---

## 6. Frappe HR reference inventory (use as a gap-check, not a rebuild target)

Full 143-DocType inventory lives in `~/Downloads/FRAPPE-HR-Phase-1-Complete-Feature-Inventory.md`. The 15 functional module codes for cross-reference against your existing HRMS:

`SET` Setup/Settings · `ORG` Org & Core HR records · `SFT` Shift Management · `ATT` Attendance & Worktime · `LEV` Leave Management · `REC` Recruitment · `TRN` Training & Skills · `LIF` Employee Lifecycle & Separation · `PER` Performance Management · `EXP` Expenses & Advances · `TRV` Travel · `OVT` Overtime · `TAX` Tax & Benefits · `PAY` Payroll · `GRA` Gratuity.

When a Core HR gap needs filling (Section 4.1, item 3), pull the relevant DocTypes from that inventory and the fully-closed Shift Type spec (`HR-SFT-STY_Source-Closure-and-Remaining-Data.md`) as the depth reference — but write the spec against **this document's Section 3.1 template**, on **your own Prisma/Postgres schema**, not Frappe's.

---

## 7. Open decisions / risks

1. **Voice quality at scale** — Web Speech API is free but browser-dependent and lower quality; confirm Gemini Live API's function-calling reliability with a small prototype before committing more than one feature's voice intent to it.
2. **Overproduction tolerance / rejection-threshold defaults** (Section 5, V-WO-008 and the QC trigger) — need ARC Enterprises' actual shop-floor numbers, not an invented default. Ask before hardcoding.
3. **Machine brands for sensor/MTConnect adapters (Section 4.3, item 3)** — depends on knowing ARC's actual machine brands (Haas/Fanuc/Mazak/etc.) to pick the right adapter. Confirm before scheduling that feature.
4. **CLI distribution** — decide npm-publish-private vs. a signed standalone binary before Section 4.1 item 4 is built, since that affects the oclif project setup.
5. **CV model accuracy on ARC's actual parts (Section 2.6)** — the self-hosted-model default is a cost decision, not an accuracy guarantee; needs a real trial against ARC's parts and tolerances before Section 4.3 item 6 is scheduled.

## 8. Branding removal — in progress

A repo-wide sweep for the previous single-tenant client's name is running (grep found 286 occurrences across 91 files as of 2026-09-18: official docs, HR letterhead templates, PDF/email generators, and a handful of code-level identifiers). Safe cosmetic references (docs, UI strings, letterhead documents — including renaming the `docs/reference/hr-forms/` files that carried the old name) are being fixed directly. Any occurrence that turns out to be a functional identifier (a Postgres role name in an RLS migration, for instance) is being left in place and flagged in a separate report rather than renamed blind, since that class of change needs a coordinated migration, not a text edit. Check the report from that pass before assuming this is fully closed — "no mention anywhere" is the target, verify it rather than trust this paragraph.

---

## Next step

The execution discipline changed (Section 0.3): **implementation does not come next.** Per the two-pass gate model:

1. **Gate 0 (do this first):** review the [Architecture Map artifact](https://claude.ai/artifact/2AedhqZxsBQtHB59TxPHAt) — the whole-system ER diagram, request-flow diagram, and module map — and confirm it's right before anything else proceeds. Flag anything missing or wrong now, while it's cheap to fix.
2. **Then, per feature, starting with Item Master (Section 4.2, item 1):** produce that feature's own ER diagram + flow diagram + Penpot wireframe (the H.1 gate), get it reviewed, and only then move to its Section M implementation tasks.

Say "go" once the Architecture Map is reviewed, or flag corrections to it first.
