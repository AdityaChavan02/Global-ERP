# GlobalERP — Master Implementation Plan
**Status:** Living document. This is the governing plan for the product going forward — the one referenced above every future "build feature X" session.
**Supersedes-in-spirit, does not delete:** `PRD.md`, `SRS.md`, `FRS.md`, `ARCHITECTURE.md` etc. in this folder document the *original single-tenant build* this codebase started from (built for one architecture/construction firm client), frozen as of the private-fork split (see `IMPLEMENTATION_PROMPT.md` at repo root). They remain useful as historical reference and as a working example of the existing HRMS/PMG UI, but they describe a single-tenant product built for one company. All identifying references to that original client are being removed from the codebase and documentation as a standing rule (see Section 0.3) — this product has no client name baked into it anywhere. This document describes the **go-forward product**: a modular, multi-tenant SaaS ERP, sold module-by-module, controllable by CLI and voice, starting from the same codebase.
**Created:** 2026-09-18 · **Last revised:** 2026-09-19 (two-level Module Catalog — hundreds of Module Systems, thousands of Sub-Modules; AI Agents & Teams architecture adapted from Colossal's already-validated agentic-team plan; honest H.1 diagram-gate compliance status)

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

This means the per-feature template in Section 4 gains a new subsection between H (UI specification) and J (Security checklist): **H.1 — Design gate artifacts (ER diagram, flow diagram, Penpot wireframe link, reviewer sign-off date)**. No feature is "ready to build" without it filled in.

### 0.4 Two tracks — read this before picking any next action

Everything in this conversation ladders up to exactly two goals, and they should not be treated as one queue:

- **Track A — Get your father's company running.** Urgent, real, blocking nothing else. Uses the *current, already-working, de-branded* codebase as-is. Needs almost none of the architecture below — it needs the branding cleanup (done, see Section 8), a company-identity decision, and a hosting decision for that one instance. Status and open items: **Section 9**.
- **Track B — The GlobalERP SaaS rebuild.** Everything else in this document: modular entitlements, the Action Registry, voice/CLI control, the Manufacturing/AI-Hardware roadmap. Not urgent in the sense that no real business is waiting on it today. This is the roadmap.

**Working rule going forward (added 2026-09-18 after explicit feedback):** before starting nontrivial research or execution, name which track it serves. If it doesn't visibly serve either, say so before doing it rather than after. Track A does not need Track B's open architecture questions resolved to ship — don't let Track B research block Track A action.

---

## 1. Product vision and business model

**Vision:** one system where every kind of company data — people, money, sales, decisions, defects, blockages, everything currently tracked in someone's head, a spreadsheet, or not tracked at all — lives centrally, so a manager can see the real state of the business and decide faster, with better information, than competitors running on spreadsheets and phone calls.

**Business model:** modular SaaS, at two levels of granularity, not one — revised 2026-09-19 per explicit direction to make this "so comprehensive people don't need to go anywhere."

### 1.1 The Module Catalog — two-level, not flat

**Level 1 — Module Systems.** A complete product area someone could plausibly buy as its own thing: `HRMS`, `Manufacturing ERP`, `Billing`, `Collections`, `CRM`, `Procurement`, `Fleet Management`, and so on. Realistically hundreds over time, each independently purchasable, each its own entry in Section 4's roadmap.

**Level 2 — Sub-Modules.** Inside a Module System, the individual chargeable pieces: `HRMS` breaks into `hrms.attendance`, `hrms.payroll`, `hrms.recruitment`, `hrms.leave`, `hrms.performance`, etc. — a customer can license `hrms.attendance` alone without `hrms.payroll`. Realistically thousands across the whole catalog over time.

**This is a real data model, not a marketing tier list:**

```
ModuleCatalog(id, key /* e.g. "hrms" or "hrms.payroll" */, parentKey /* null for a top-level
              Module System, the parent key for a Sub-Module */, displayName, description,
              defaultPriceModel, isActive)

Organization.entitlements: string[]   // e.g. ["hrms", "hrms.attendance", "manufacturing.workorder"]
```

- Holding a parent key (`"hrms"`) does **not** automatically grant every child (`"hrms.payroll"`) unless the pricing plan explicitly bundles them — a customer can buy the Module System as an all-in bundle, or à la carte by Sub-Module. Both are just different entries landing in the same `entitlements` array; the entitlement check (2.2) doesn't care which purchase path produced the array.
- The Action Registry's `requiresModule` (2.2.1) becomes `requiresModule: "hrms.payroll"` — a dotted key checked directly against `Organization.entitlements`, no special-casing needed for the hierarchy at the enforcement layer. The hierarchy lives in the catalog (for pricing/bundling logic), not in the runtime check.
- Existing Section 4 roadmap items become the first entries in this catalog: `manufacturing` (Module System) with `manufacturing.workorder`, `manufacturing.bom`, `manufacturing.quality`, etc. as its Sub-Modules; `hrms` (Module System, mostly already built) with `hrms.attendance`, `hrms.leave`, etc.

**Full catalog, revised:**

- **Core (every client gets this, always on, not separately priced):** Organization/tenant management, Auth/RBAC, base Employee record, Notifications, the CLI, the voice-control layer, the BI/dashboard shell, the AI Agents & Teams layer (2.13).
- **HRMS** (Module System) — Attendance, Leave, Payroll, Recruitment, Performance, Employee Lifecycle, etc. as independently chargeable Sub-Modules. Largely already built; audit against Section 6's Frappe inventory Sub-Module-by-Sub-Module.
- **Manufacturing ERP** (Module System) — Work Orders, BOM, Raw Material Inventory, Machine & Tooling, Quality/NCR, CAD/CAM Library as Sub-Modules (Section 4.2). (ARC Enterprises' pack.)
- **Billing** (Module System) — invoicing, recurring billing, dunning, tax calculation. Not yet speced; joins the roadmap in dependency order once Core is stable.
- **Collections** (Module System) — AR aging, follow-up workflows, payment-plan tracking. Same status as Billing.
- **Architecture/Construction** (Module System) — the existing PMG/design-department cluster, already built (the pack this codebase originated from — the reusable template for "how a Module System looks" end to end).
- **Future Module Systems** (CRM, Procurement, Fleet, Trading, Retail, etc.) — follow the same shape, added as demand justifies building them; the catalog structure doesn't change per addition.
- **AI & Hardware layer** (cross-cutting, independent of any one Module System — 2.6): computer vision, device connectivity, predictive maintenance. Any Module System can reference it; none require it.
- **Other cross-cutting add-ons:** advanced BI/analytics, extra voice-control seats, API/integration access, extra storage/retention tiers.

**How this becomes real, not a marketing phrase:** every feature build declares which `ModuleCatalog` key it belongs to (Section 4.1) and is gated by `requireModule(key)` server-side (2.2) — never a client-side check a browser dev-tools edit could bypass. An org without `hrms.payroll` gets a 403 from the API, not just a hidden menu item, even if it does hold `hrms.attendance`.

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

- The **web UI** button calls `handler` directly.
- The **CLI** command (2.4) calls the same registry entry.
- The **voice agent** (2.5) is handed the entire registry as its function-calling tool list — no per-feature voice work, ever. Add a feature to the registry and it is automatically voice- and CLI-controllable.
- **No separate API layer → service layer → repository layer → ORM chain.** One function per Action, talking to Prisma directly. This is the literal mechanism behind "minimum friction between functions and data" — fewer hops, not a slogan.
- **Modularity is enforced structurally, not by discipline.** A feature cannot exist without going through the registry, so there is no way to build a one-off UI button whose logic isn't also CLI- and voice-reachable. "Build once, use everywhere" stops being a rule people have to remember.
- This is also why a full ground-up rewrite was not adopted (see the discussion in this document's history): the Kernel is a layer added on top of the existing HRMS/PMG code, not a replacement of it. Existing service functions become registry handlers with minimal rework; new Manufacturing/AI-Hardware features are built registry-first from day one.

### 2.2.2 Dynamic View Composer — an addition to the normal app, not a replacement of it (corrected 2026-09-19)

**Correction, stated plainly because it's easy to misread this section otherwise:** the product is, and remains, a normal SaaS application. Every screen is designed the normal way — through the H.1 gate (Penpot wireframe, real buttons, real forms) — and a user can always use it exactly like any other software: click into a record, edit a field, navigate a menu, no voice required, ever. The Dynamic View Composer is **one additional way to reach the same screens/data faster**, not a different product experience layered over or replacing the designed one. If voice/agents disappeared tomorrow, the app underneath is still a complete, normal, directly-usable SaaS product.

**Scope, exactly as clarified:** the icon sidebar and the top navbar stay structurally fixed — always visible, never regenerated. What can *also* be composed dynamically based on voice/typed intent is the **main content area, the right-hand drawer, and popups/modals** — as an option, alongside the normal navigation path to the same place, not instead of it. Both the sidebar and navbar remain reachable by voice/AI too, just as fixed navigation Actions in the registry (`nav.openModule`, `nav.openNotifications`) rather than as dynamically-composed Views.

**Mechanism:** a **View** in the registry isn't a fixed screen — it's a spec: what data, what visual shape (table/chart/card/timeline), what filters. When a user says "show me overdue work orders and today's attendance," the voice agent doesn't invent a new UI — it composes the main content area from two registered View definitions, each one still built and reviewed the normal way. This is a shortcut to an assembled view, not a way to skip designing views in the first place.

This gets its own full Section 3.1 spec (including the H.1 design gate) in its own turn on the roadmap; it is not assumed to work by just being described here.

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
| **Activepieces** | **Adopted** for embeddable workflow automation | MIT license — freely embeddable/resellable in a SaaS. n8n's "Sustainable Use License" explicitly forbids reselling as SaaS; Windmill is AGPLv3 (see 2.10, not safe to embed as a running service). | Business-rule automations (e.g. "Work Order completes → notify → update") |
| **oclif** | **Adopted** | See 2.4. | CLI |
| **Gemini Live API** | **Adopted** as default voice provider | See 2.5. ~10-30x cheaper than OpenAI Realtime, free dev tier. | Voice control layer |
| **OfficeCLI** (`iOfficeAI/OfficeCLI`) | **Adopted** for document generation | Apache 2.0, 30.8k stars, actively developed. AI-agent-native control of Word/Excel/PowerPoint — real editable Office files instead of hand-rolled PDF/HTML-to-doc generators. Has MCP server integration, so it can be called directly as a tool, not just used inside another app. | Replaces the jsPDF/HTML-to-PDF generators in offer letters, NDAs, exit forms, vendor forms, and Excel-style table exports |
| **browser-use** (`browser-use/browser-use`) | **Adopted, narrow use only** | Apache-family license, 97k+ stars, lets an AI agent literally drive a browser. **Not used for the product's own voice control** (the Action Registry is faster and doesn't depend on screen-scraping code we already own) — used only for controlling *third-party* web apps that have no API, e.g. driving Penpot's own web UI to build a wireframe on the user's behalf. | Operating Penpot (2.7) when a wireframe needs to physically exist in the user's own Penpot account |
| **AionUi** (`iOfficeAI/AionUi`) | Evaluated, not pursued further | Apache 2.0, 32.9k stars — a genuinely good open-source "Cowork" desktop app wrapping OfficeCLI with 30+ AI-model support. Does have voice **input** (mic button, live-streaming STT via Deepgram/OpenAI presets, Cmd/Ctrl+M shortcut) but no spoken output and no full-duplex live conversation. Fixing that gap was assessed and explicitly deprioritized by the user ("leave the live document editing, it's a waste of time — I'll just use NotebookLM"). Real validation, though: even a well-funded, actively-developed competitor hasn't closed the voice-conversation gap — that's the Dynamic View Composer's actual market opening. | Not integrated; noted as competitive validation only |
| **Feynman** (`advaitpaliwal/feynman`) / **LangChain `open_deep_research`** | Evaluated, pattern validated, not adopted as a framework | Both are real open-source multi-agent research pipelines (researcher/reviewer/writer/verifier roles, source-grounded citations) — exactly the "research team" pattern requested. Not installed separately because the same pattern is already available directly via this session's Agent tool and its specialist personas (software-architect, security-engineer, ai-engineer, database-optimizer, etc.) — see 2.12. | Validates the research protocol in 2.12 |
| n8n | Rejected for embedding | Fair-code "Sustainable Use License" explicitly prohibits reselling as part of a hosted SaaS. | Reference/UX ideas only |
| Windmill | Rejected for embedding | AGPLv3 — see the license policy in 2.10; legally risky to run as an embedded service in a closed-source product. | Reference/UX ideas only |

### 2.10 License policy (standing rule, every future tool/reference decision)

- **MIT / BSD / Apache-2.0 projects:** freely copy, adapt, or embed. Keep the license/attribution file as required. This covers Activepieces, InvenTree, most of the Frappe HR/CRM ecosystem, Ever Gauzy, Twenty CRM, OfficeCLI, AionUi, browser-use, Supabase's components.
- **AGPL / GPL projects (Carbon, Windmill, most self-hosted MES tools):** **do not read their source and port "similar" functions** — this was the original instinct and it had to be corrected. AGPL specifically closes the "SaaS loophole": serving a *modified* AGPL work over a network obligates releasing the modified source. Worse, legal reviewers are explicitly skeptical of "clean-room reimplementation" claims when an AI did the reading, because the model was very likely trained on that same source — undermining the clean-room defense entirely. **The safe version:** study only the project's published docs, README, blog posts, and the observed behavior of the running app — never its source files — and design an independent implementation from that behavioral understanding. Same rigor as the Frappe reverse-engineering research, but the "ground truth" for an AGPL project must be its behavior and docs, not its code, or the clean-room claim doesn't hold.
- Every feature's Section 3.1 spec should note which bucket any reference material came from when it cites prior art.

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
3. **Task execution is visible to the user live, in real time, not just as a before/after result.** When the system or an agent performs a task, the user watching sees it happen — live status/step updates as the task progresses (e.g. "Agent: checking stock → reserving material → releasing Work Order WO-2026-00048"), not a spinner that silently resolves. Mechanism: `AgentTask.lastHeartbeatAt` (already needed for hang detection, below) also emits a realtime event over the stack's existing Supabase Realtime channel (2.1 — no new infrastructure needed) carrying the current step/status; the UI subscribes and renders it in the right-hand drawer or main content area, per the Dynamic View Composer's addressable surfaces (2.2.2), or a dedicated Activity/Live Execution view. This isn't agent-only — the same live-progress pattern applies to any synchronous action that takes visible time (a bulk import processing 500 rows), not just autonomous agent work.

Requested directly: agents/teams as a real product capability, not just the voice layer talking to the Action Registry. Rather than design this from zero, this is adapted from **Colossal** (`Colossal_Agentic_Team_Implementation_Plan.md`, a separate prior project of the owner's, already planned and partially built/audited) — a genuinely-thought-through, already-validated agentic-team architecture. Provenance matters here: this is the owner's own prior work being reused across their own products, not a license question (2.10 doesn't apply to reusing your own IP).

**Core principle carried over unchanged, and it should govern every future agent feature here too:** don't claim an agent capability exists because something superficially similar is in the codebase — check whether it actually achieves the same goal, and if it doesn't, say so and design the real thing. Applied here: a `User` row is not an `Agent` (see below); an approval checkbox is not a review chain; a chat log is not cost governance.

**Data model (Prisma/Postgres terms, `organizationId`-scoped like every other table, per 2.3):**

```
Agent(id, organizationId, name, roleTitle, personaPrompt,
      reportsToAgentId → Agent [nullable, self-referencing — the real org chart],
      trustScore, status[active|probation|suspended], modelProfile, createdAt)

AgentSkill(id, agentId → Agent, skillKey /* aligns with the Module Catalog's key
           namespace, 2.1 — a licensed Sub-Module can ship an installable "skill"
           its org's agents can activate */, activatedAt, activatedBy → User)
           UNIQUE(agentId, skillKey)

AgentTask(id, organizationId, agentId → Agent, actionName /* the Action Registry entry
          this task is executing, 2.2.1 */, status[queued|in_progress|awaiting_review|
          approved|rejected|failed], startedAt, lastHeartbeatAt, dueAt, outputSummary,
          riskTier[low|high], riskReasons, createdAt)
          INDEX(organizationId, status)

AgentTaskReview(id, agentTaskId → AgentTask, reviewerAgentId → Agent [nullable —
                null means a human reviewer], verdict[approve|flag|request_changes],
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

**Skills marketplace tie-in:** a Sub-Module in the Module Catalog (1.1) can ship one or more installable `AgentSkill` entries — buying `manufacturing.quality` could mean an org's agents can activate a "QC triage" skill, tying the licensing model and the agent architecture into one purchase, not two separate systems that happen to coexist.

**Not adopted from Colossal, and explicitly out of scope for now:** the workspace cross-project memory/learning-loop mechanism (Colossal §9/L4) — genuinely novel and valuable, but it's the least load-bearing piece and the most speculative; revisit only once the core agent/task/review/cost machinery above is real and in use.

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
- [ ] **Voice is a client, not a trust boundary** — this Action's registry entry (2.2.1) runs through the exact same auth/RBAC/module-entitlement check whether invoked by click, CLI, or spoken command; no voice-only bypass exists
- [ ] Every agent/voice-triggered call to this Action writes an audit log entry including a transcript/text of the triggering command and the authenticated session it came from
- [ ] If this Action is destructive or bulk (delete, mass update, payment), it requires an explicit confirmation step before executing when triggered by voice/agent, not a single ambiguous utterance
- [ ] Any prebuilt package/library newly introduced for this feature is checked against the license policy (2.10) and for supply-chain risk (maintained, no unexpected postinstall/telemetry) before being added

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

### 3.1.1 Honest current SOP compliance status (as of 2026-09-19)

Checked directly rather than assumed: **zero features have completed the H.1 gate.** Only Gate 0 exists — the whole-system [Architecture Map artifact](https://claude.ai/artifact/2AedhqZxsBQtHB59TxPHAt) (ER diagram + request-flow diagram at the system level). The Work Order feature in Section 5 has a full prose spec (steps, validations, formulas, state machine) but **no actual Mermaid ER diagram, no actual Mermaid flow diagram, and no Penpot wireframe have been produced for it** — Section 3.2 already flagged this explicitly when Section 5 was written, before H.1 existed as a rule. Do not read Section 5's existing prose as satisfying H.1; it doesn't. The next real action against this plan is producing Item Master's H.1 artifacts from scratch, and then retroactively producing Work Order's.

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

## 5A. Feature spec — Item Master (Manufacturing Pack, Order 1 — the actual next feature to build)

*(This is the first feature to go through the full H.1 gate as it's meant to work — diagrams produced alongside the spec, not retrofitted after. Penpot wireframe is still a manual/separate step — see the end of this section.)*

### A. Identity
- **Module:** Manufacturing (entitlement: `manufacturing.itemmaster`, per the two-level catalog in 1.1)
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
| `/api/manufacturing/items` | POST | `manufacturing.itemmaster` | `gerp item create` | "create a raw material item called..." |
| `/api/manufacturing/items/:id/deactivate` | POST | `manufacturing.itemmaster` | `gerp item deactivate <id>` | "deactivate item Flange-204" |
| `/api/manufacturing/items/:id/reactivate` | POST | `manufacturing.itemmaster` | `gerp item reactivate <id>` | "reactivate item Flange-204" |
| `/api/manufacturing/items` | GET | `manufacturing.itemmaster` | `gerp item list --type --active` | "list all raw materials" |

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
- [ ] Feature flag: `manufacturing.itemMaster` — off by default
- [ ] Staging smoke test: create → appears in a BOM's material picker → deactivate blocked while referenced → deactivate succeeds once unreferenced
- [ ] Rollback: additive-only migration, safe to leave in place
- [ ] Observability: log line `item.created { orgId, itemId, sku, itemType }`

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

**Track A (father's company deployment) — blocked on real-world facts only the owner can supply, not on any architecture work above:**
1. What should the deployed instance's `{{ORGANIZATION_NAME}}` / `{{ORGANIZATION_GSTIN}}` actually be — the father's company's real legal name/GSTIN? (Distinct from "Global-ERP," which is the fixed *product* name across every deployment, confirmed 2026-09-18.)
2. Where should this copy live — a new folder/repo separate from both `globalerp` and the `Global-ERP` SaaS repo?
3. Hosting for this specific instance — same Supabase project as the SaaS rebuild, or a fresh one dedicated to this deployment?

None of Track B's open architecture questions (Action Registry build-out, Dynamic View Composer, Manufacturing roadmap) block this — Track A can ship on the current, already-working, de-branded codebase as soon as the three answers above exist.

---

## 10. Documentation review workflow (interim, until the Dynamic View Composer exists)

Decided 2026-09-18: live voice discussion of this document happens in **NotebookLM** (upload this file + `IMPLEMENTATION_PROMPT.md` as sources, use its voice/audio mode to discuss section by section), and the resulting decisions are brought back here for Claude Code to actually apply as edits — a two-step loop, not a connected one, until Section 2.2.2's own Dynamic View Composer eventually closes that gap for real. AionUi and ChatGPT Canvas were both evaluated and explicitly not pursued for this (2.9) — NotebookLM plus this manual reconciliation step is the standing process.

---

## Next step

The execution discipline changed (Section 0.3): **implementation does not come next.** Per the two-pass gate model, and per the Track A/B split in Section 0.4:

**Track A (do this first — it's simpler and a real business is waiting):** answer the three questions in Section 9 (company identity, deployment location, hosting target) so the father's-company copy can actually be created and deployed.

**Track B, once Track A is handled:**
1. **Gate 0:** review the [Architecture Map artifact](https://claude.ai/artifact/2AedhqZxsBQtHB59TxPHAt) — the whole-system ER diagram, request-flow diagram, and module map — and confirm it's right before anything else proceeds.
2. **Then, per feature, starting with Item Master (Section 4.2, item 1):** produce that feature's own ER diagram + flow diagram + Penpot wireframe (the H.1 gate), get it reviewed, and only then move to its Section M implementation tasks.
