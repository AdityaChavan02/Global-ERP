# Multi-Tenant, Multi-Industry ERP — Architecture Discussion Notes

Working notes from a design discussion, not a spec. Captures the reasoning and
decisions-in-progress for turning Global-ERP into a sellable, module-based,
multi-tenant SaaS product. Revisit and prune as decisions firm up; promote the
settled parts into `docs/official/ARCHITECTURE.md` and
`docs/official/MASTER-IMPLEMENTATION-PLAN.md` when they're no longer moving.

Date: 2026-09-21

---

## 1. The core idea

- **One codebase, one core platform.** Auth, org/user management, notifications,
  audit log, file storage, chat/RAG are shared by every client regardless of
  industry.
- **Everything domain-specific is a module.** A client buys a subset of modules;
  activation is a data toggle (which org has which module on), not a fork or a
  deploy.
- **Industry differences are handled two ways:**
  - *Phase 1 (now):* the modules every company needs regardless of industry —
    HRMS, Finance/Accounting, PMG (generalized project management), Admin, etc.
    These are close to industry-agnostic already.
  - *Phase 2 (later, with domain experts):* industry-specific modules bolted on
    top — manufacturing (BOM, quantity/inventory, shop floor), medical, etc.
    Each is its own module built once real industry input exists, not guessed
    at now.

This sequencing is deliberate: don't build manufacturing-specific data models
without a manufacturing person in the room. Phase 1 is about hardening and
modularizing what's cross-industry; Phase 2 is additive.

---

## 2. Phase 1 scope: the common departments/modules

What every company needs, independent of industry, roughly in order of how
universal they are:

| Module | Status in this codebase | Notes |
|---|---|---|
| **Auth / Org / User management** | Built (`User`, `Organization`, RBAC) | Core platform, not a toggleable module |
| **HRMS** (employees, attendance, leave, payroll structure, exit, onboarding) | Built, extensive | Biggest existing module |
| **Recruitment / Hiring pipeline** | Built | Could be split out as its own toggle from core HRMS — some small clients won't want it |
| **PMG (Project Management)** | Built, but **coupled to construction/EPC** (`PmgDrawingRevision`, `PmgDesignBimModel`, `PmgDesignInspection`) | Needs the generic/EPC split discussed last time before it's sellable outside construction |
| **Finance / Accounting** | Partially built (`financeRoutes`, `SalaryStructure`, `ProjectFinanceRecord`) | Needs the most work to become a standalone, industry-agnostic accounting module (ledgers, invoicing, expense categories) rather than HR/PMG-adjacent finance bits |
| **Procurement / Vendor management** | Built (`Vendor`, `VendorRegistration`, `ExportVendor*`) | Currently has export/inquiry-specific flavor — check how much is generic procurement vs. this company's original trading business |
| **Asset management** | Built (`AssetAssignment`, `ITAssetDetail`, `GeneralAssetDetail`) | Generic enough already |
| **Admin / Company Settings** | Built | This *is* the per-tenant configuration surface — extend rather than replace |
| **Tasks / Calendar / Reminders** | Built | Cross-cutting utility, probably always-on rather than a toggle |
| **Communication (Channels/Chat)** | Built | Same — likely always-on core, not a toggle |
| **Document management / Policy docs** | Built (`HrDocument`, `PolicyDocument`) | Generic |
| **Grievance / Compliance** | Built | HR-adjacent, generic |
| **Audit log** | Built | Core, not a module |
| **CRM / Sales pipeline** | **Not built** | Common gap — most companies buying an ERP also want basic customer/deal tracking. Worth scoping for Phase 1 if it's cheap, since its absence is a common reason SMBs choose an all-in-one competitor. |
| **Generic Inventory / Stock** | **Not built as generic** | Distinct from manufacturing BOM (Phase 2). A simple "track stock, reorder levels, locations" module is cross-industry (a consultant needs office supplies tracking, a services company needs equipment stock) — worth having a *thin* generic version now, and letting Phase 2 industry packs (manufacturing) extend it rather than replace it. |
| **Reporting / Analytics** | Ad hoc per module | Worth a first-class "reports" module eventually, but not blocking Phase 1 |

**Action for Phase 1:** the engineering work isn't "build 10 new modules" — most
already exist. It's:
1. Give modules a first-class identity (`Module` / `OrgModuleActivation` —
   discussed last session) so they can be sold and toggled independently.
2. Split PMG into generic-project-management + construction-extension.
3. Decide if Finance needs to become a real standalone accounting module vs.
   staying a thin layer under HR/PMG.
4. Scope whether CRM and generic Inventory are in Phase 1 or a fast-follow.

---

## 3. Tenant isolation: shared RLS today, dedicated schema/DB on demand

Current state: **shared database, shared schema, Postgres Row-Level Security**
scoping every query by `organizationId`. This is the right default — cheapest
to run, easiest to migrate, one connection pool, one place to patch. Keep it
as the default tier for every new client.

The question: what happens when a client (usually an enterprise or a
regulated one — healthcare, finance, government) demands physical isolation?

### 3.1 Three isolation tiers, chosen per tenant

| Tier | What it means | When to offer it |
|---|---|---|
| **Tier 1 — Shared schema + RLS** (default) | What exists today. One DB, one schema, `organizationId` + RLS on every table. | Everyone, by default. Cheapest, fastest to provision (a row insert), easiest to run migrations against (once). |
| **Tier 2 — Schema-per-tenant** | Same Postgres instance/server, but each tenant gets its own Postgres *schema* (namespace). Tables are structurally identical across schemas; routing is by `search_path` or a per-tenant connection string pointing at that schema. | A client wants "our data physically separate" without paying for a dedicated server. Middle ground: still one server to operate, but no shared tables, no RLS policy to get wrong. |
| **Tier 3 — Database-per-tenant (or instance-per-tenant)** | Fully separate Postgres database, potentially a separate server/region. | Enterprise/regulatory clients demanding data residency, dedicated backups, or contractual non-comingling of data. Note `Organization.dataResidency` already exists as a field — this is the natural home for "which region/instance is this tenant's Tier-3 database in." |

Higher tiers cost more to operate (more connections to manage, migrations to
run N times instead of once, backups to orchestrate per tenant) — which is
also a legitimate **pricing lever**: Tier 2/3 isolation is an Enterprise-plan
feature, not something offered by default.

### 3.2 The architectural trick: make the app not care which tier a tenant is on

The mistake to avoid is writing business logic that assumes "there is one
shared Postgres connection." Instead:

1. **A tenant registry (control plane).** A table (or eventually a separate
   lightweight control-plane service) that, per `organizationId`, records:
   isolation tier, connection info (schema name, or full connection string /
   secret reference for Tier 3), status, region. This is *metadata about
   where the tenant's data lives*, distinct from the tenant's actual business
   data.
2. **A connection resolver, not a hardcoded client.** The existing
   `attachRlsDb` middleware already does something similar in spirit (attach
   the right scoped Prisma client to `req.db` per request). Generalize it:
   given the authenticated org, look up its tier in the registry, and attach
   the correct client —
   - Tier 1 → the shared Prisma client, RLS does the filtering (today's
     behavior).
   - Tier 2 → a Prisma client configured with that tenant's schema
     (`search_path` or Prisma's multi-schema support).
   - Tier 3 → a Prisma client instantiated against that tenant's own
     connection string (pool these, don't open one per request).
3. **Route/controller code never changes.** It always does
   `req.db.employee.findMany(...)` — it has no idea which tier it's talking
   to. That's the whole point: isolation tier becomes an infrastructure
   decision, invisible to business logic.
4. **Migrations run against a list, not a single target.** Once Tier 2/3
   tenants exist, `prisma migrate deploy` needs to run once per schema/database
   in the registry, not once globally. This needs a small migration-runner
   script that iterates the tenant registry — worth building before you sign
   the first Tier 2/3 client, not after.

### 3.3 Moving a client between tiers (the actual "how do I give them isolation" answer)

When an existing shared-tenant client asks for isolation, it's a **data
migration**, not a re-architecture, if 3.2 is in place:

1. Provision the new schema/database, run migrations against it so its
   structure matches.
2. Copy that tenant's rows (`WHERE organization_id = X`) from the shared
   tables into the new schema/database.
3. Verify row counts / spot-check.
4. Flip the tenant registry entry for that org from Tier 1 → Tier 2/3.
5. Confirm the resolver now routes that org's requests to the new location.
6. Revoke/garbage-collect the old rows from the shared schema after a safe
   retention window.

This is a well-defined, scriptable runbook — worth writing once, reusing every
time a client upgrades isolation tier, rather than improvising it per client.

---

## 4. Remote onboarding: how you actually get a new client live

This is the "control plane" side of the product — the tooling *you* use to
bring a client on, distinct from the product the client's own users see.

### 4.1 What's already half-built for this

- `PlatformUser` / `PlatformRole` (`PLATFORM_OWNER`, `PLATFORM_SUPPORT`)
  already exists — a platform-team identity separate from any org's own
  users. This is exactly the seed of an internal admin console.
- `employeeImportController` already exists — bulk data import tooling, which
  is one of the biggest onboarding pain points (clients rarely start from
  zero, they're migrating off Excel or another system).
- Company Settings (branding, week-off days, shift defaults, employee code
  prefix) is already a self-serve-style configuration surface.

What's missing is the thing that ties these together: an onboarding
*pipeline*, and a place for your own team to drive it.

### 4.2 The onboarding pipeline (typical shape for B2B SaaS, adapted here)

1. **Sales/CS creates the account** (not self-serve at first — ERP deals are
   usually sales-assisted, at least until the product is mature). Inputs:
   company name, chosen plan, chosen modules, industry template (once
   Phase 2 templates exist), data residency requirement, isolation tier.
2. **Provisioning** (automatable, should be a script/internal API, not manual
   SQL):
   - Create the `Organization` row.
   - If Tier 2/3 isolation was sold: create schema/DB, run migrations (see
     §3.3).
   - Create `OrgModuleActivation` rows for the purchased modules.
   - Seed defaults from the chosen industry template (default departments,
     default policy docs, default labels).
   - Create the first admin `User` for that org, trigger an invite email
     (set-password flow) rather than emailing a plaintext password.
3. **Client-side setup** (self-serve, by the client's own admin, using what's
   already built): Company Settings — logo, address, shift rules, department
   structure, employee code prefix.
4. **Data migration** — bulk import of employees/vendors/etc. via the
   existing import tooling, or a guided CSV upload if the client is manual.
   This step is usually the actual bottleneck in ERP onboarding, more than
   any infra concern.
5. **Access rollout** — invite remaining users (bulk invite, not one-by-one),
   assign roles.
6. **Go-live checklist + support handoff** — a checklist (module activation
   verified, branding verified, first payroll/leave cycle dry-run, etc.)
   before calling it "live," then handoff from onboarding/CS to regular
   support.

### 4.3 Two things worth building early, not late

- **A tenant lifecycle status**, not just `isActive: boolean`. Something like
  `PROVISIONING → ACTIVE → SUSPENDED → OFFBOARDING → ARCHIVED`. This makes the
  onboarding pipeline itself trackable/debuggable ("why isn't this client
  live yet" becomes a query, not a Slack thread) and gives you a clean state
  for offboarding/churn later.
- **An internal platform-admin app** (even a bare-bones one) built on top of
  `PlatformUser`/`PlatformRole` — a screen where your own team can see all
  orgs, their tier, their module activations, their lifecycle status, and
  trigger the provisioning steps above. This is the tool *you* live in every
  time you sign a client; it's worth investing in before you have more than a
  handful of manual onboardings, since manual SQL onboarding does not scale
  and is easy to get wrong on a paying client.

### 4.4 Where self-serve fits later

Self-serve signup (client fills a form, picks a plan, gets a live org with no
human in the loop) is a later-stage optimization once:
- The module/template system is mature enough that "pick modules, get a
  working org" doesn't need a human sanity-check.
- Billing is wired up (`Organization.stripeCustomerId` already has a
  placeholder for this).
- Support load is low enough that unassisted onboarding doesn't create a
  support burden.

Not a Phase 1 concern — sales-assisted onboarding via the platform-admin
console is the right target for now.

---

## 4.5 [SUPERSEDED BY §4.8] Modules vs. sub-modules: packaging Finance (and everything else) correctly

> **Superseded.** This section explored selling sub-modules à la carte
> (a `Module` tree with per-node `OrgModuleActivation`). Decided against it
> in favor of selling whole **Systems** — see §4.8. Kept here for the
> reasoning trail; the DAG-of-contracts idea in §4.7 survives, just demoted
> from a *packaging* mechanism to an *internal engineering* one.

Follow-up question: Finance isn't one feature, it's several big ones (AP, AR,
invoicing, expenses, GL, tax). Should those be independently selectable and
priced, like modules are?

**Yes — model it as a tree, not a flat list.** Don't create two separate
concepts ("Module" and "Feature/SubModule") with different tables. Use one
self-referential structure instead:

```
Module (nullable parentId)
  - id, code, name, parentId, category
```

`Finance` is a row with `parentId = null`. `Accounts Payable`, `Invoicing`,
`Expense Management`, `Payroll`, `Project Costing`, `Tax/GST Compliance` are
rows with `parentId = Finance`. `OrgModuleActivation` then just activates
*nodes* — a client can have `Finance` active with only `Invoicing` and
`Expense Management` turned on underneath it, nothing more.

Why a tree over two separate tables:
- It doesn't hardcode "modules are 2 levels deep." Some sub-features will
  eventually want their own children (e.g., `Tax/GST Compliance` → `GSTR
  filing` vs `TDS`) without a schema migration.
- Activation-check middleware, nav rendering, and the plan/pricing mapping
  all become one recursive concept instead of three.

**Two things a flat list would miss, that a tenant actually cares about:**

1. **Dependencies between nodes.** `Payroll` (a Finance sub-module) needs
   `HRMS` active to mean anything — it reads `Employee`, `SalaryStructure`.
   `Project Costing` needs `PMG` active — it's built on `ProjectFinanceRecord`
   which hangs off `PmgProject`. So activation isn't just "turn this row on,"
   it's "turn this row on, and validate its declared prerequisites are also
   active" (a `requiresModuleId` or `requiresModuleIds[]` field, checked at
   activation time, not just at query time). This is a real constraint
   already visible in the schema, not a hypothetical.
2. **Plan bundles vs. add-ons.** A `Plan` (Starter/Pro/Enterprise) maps to a
   *default set* of module-tree nodes. `OrgModuleActivation` is the
   *actual* set for a given org — normally equal to their plan's default set,
   but can include extras purchased à la carte (a Starter client who just
   wants to add `Tax/GST Compliance` without upgrading the whole plan). Keep
   "what the plan includes" and "what this org actually has on" as two
   separate concepts from day one, even if they're identical for every org
   at first — collapsing them later, once real orgs have overridden their
   plan defaults, is the painful migration to avoid.

**Granularity heuristic — not everything should be a paid toggle.** Splitting
too finely creates a confusing pricing page and a support burden ("why can't
I see this button" × 40 possible toggles). A sub-module earns its own
toggle only if it clears most of:
- It has standalone value (a client could plausibly want *only* this,
  without the rest of its parent module).
- It's substantial enough engineering scope that "build it" and "someone
  pays extra for it" are both true statements.
- There's an actual dependency boundary (it needs different permissions, or
  different underlying data, from its siblings).

If it fails those, it's a **feature within a sub-module**, not a sub-module
itself — e.g., "email vs. in-app notification for a new invoice" is a
setting, not a toggle; "Accounts Payable" vs. "Accounts Receivable" is a real
sub-module split because they're genuinely separable capabilities.

**What this means for Finance concretely.** The codebase's current "Finance"
is already, in effect, several disconnected pieces wearing one name — travel
claims and reimbursements (expense management), project-linked invoice OCR
upload (`financeInvoiceController`, AP-flavored), project cost ledger entries
(`ProjectFinanceRecord`, tied to PMG), and separate `gst_service` /
`currency_service` microservices (tax compliance and multi-currency, each
naturally a shared *capability* other sub-modules call into, not a
sub-module a client activates on its own). Turning "Finance" into a real
top-level module means giving these pieces the tree structure above rather
than leaving them as loosely-related routes under one name:

- **Finance** (top-level)
  - **Accounts Payable** — vendor bills, the existing invoice-upload/OCR flow, payment tracking
  - **Accounts Receivable / Invoicing** — client-facing invoices, billing
  - **Expense Management** — reimbursements, travel claims (currently HR-adjacent; arguably belongs under Finance instead, or is shared/linked from both)
  - **Payroll & Salary Structures** — *requires* HRMS
  - **Project Costing** — the existing `ProjectFinanceRecord` — *requires* PMG
  - **Tax / GST Compliance** — GST verification/filing support, backed by `gst_service`
  - **General Ledger** — not built yet; the piece needed if a client wants Finance as real double-entry accounting rather than cost-tracking bolted onto HR/PMG

This also directly informs the open question below about how big a
standalone accounting module Finance needs to be in Phase 1: probably not a
full GL/double-entry system on day one, but the tree above gives you a
realistic, sellable path from "cost tracking bundled with HR/PMG" (what
exists now) to "real accounting module" (add GL later) without renaming or
re-architecting anything in between.

---

## 4.6 Phase 1.1: narrow to HRMS first, on purpose

Confusion surfaced when Finance/CRM scope questions and module-architecture
questions got tackled as one lump. They need different treatment:

- **Content decisions** ("what sub-modules does Finance need," "how deep does
  GL go," "what does CRM need") are blocked on domain input we don't have yet
  (real finance-department client conversations, eventually a domain expert).
  Not being able to answer these right now isn't a planning failure — it's
  correctly noticing the decision depends on information that doesn't exist
  yet. They stay open until that input exists.
- **Architecture decisions** ("how do sub-modules depend on each other," "how
  is activation structured," "how do modules talk to each other") are
  expensive to redo later because everything else builds on top of them —
  and HRMS is where we have enough real, deep domain knowledge to get them
  right, tested against a system we can actually verify correctness against.

**Decision: Phase 1.1 = HRMS only.** Design and build the module-tree,
dependency/contract pattern, and activation machinery (§4.5, §4.7 below)
completely against HRMS, to ~90%, before extending to Finance/CRM/PMG
cleanup. Those other systems reuse the same scaffolding once built — only
their *content* waits on domain input, not the mechanism itself.

---

## 4.7 Intra-system dependencies: a DAG of contracts, not a tree of toggles

> **Note (post-§4.8 revision):** since Systems are now sold whole (§4.8), the
> dependency graph below is no longer a *pricing* concern for anything
> inside one System — a client who buys HRMS gets Attendance and Payroll
> together, so there's no "sold separately" question inside HRMS anymore.
> The DAG and the contract-based decoupling still matter, just as an
> internal engineering discipline (testability, swappable implementations,
> and — importantly — *cross-System* soft integrations, see §4.8). Read
> "dependency" below as "internal wiring," not "purchase requirement,"
> except where a `requires` edge crosses a System boundary.

The concrete trigger for this: **payroll doesn't work without attendance
data.** This is the general case of every system having internal sub-modules
that depend on each other's output, and it needs to be modeled honestly
rather than pretending every sub-module is an independent plugin.

### The dependency graph is real — draw it

For HRMS: **Employee Master** is the hub almost everything requires.
**Recruitment/Onboarding** feeds it. **Attendance** and **Shift/Roster**
feed **Leave** and **Payroll**. **Payroll** requires both Attendance
(days present, OT) and Leave (loss-of-pay days). **Exit** requires both
Employee Master and Payroll (full-and-final settlement). Documents/Policy,
Grievance, and Reimbursement are lighter-coupled — mostly just require
Employee Master.

This is a **DAG** (directed acyclic graph) of `requires` edges, not a strict
tree. The module tree from §4.5 is for *pricing/catalog display* (which
top-level system a sub-module is sold under) — dependency edges can cross
outside that display grouping entirely. **Payroll is the clearest example:
it straddles HRMS and Finance.** It's catalogued under HRMS, but once a real
General Ledger exists under Finance, Payroll will have a `requires` edge
into Finance too. A module can have one "home" in the sales catalog and
dependency edges anywhere.

### Two kinds of dependency — and packaging follows from which kind it is

1. **Hard dependency** — no reasonable substitute exists (Payslip generation
   with no Employee Master at all makes no sense in any form). These
   sub-modules should either be bundled as one purchasable unit, or
   activation should be blocked until the prerequisite is active.
2. **Soft dependency with a fallback contract** — a reasonable manual/
   degraded substitute exists. Payroll needing attendance data is this case:
   define the *interface* Payroll actually consumes (e.g., per employee per
   pay period: days present, LOP days, OT hours), and let there be **two
   implementations** — one computed automatically by the Attendance module
   if it's active, one filled by manual entry/import if it isn't. Payroll's
   code only ever talks to the interface, never to Attendance's tables
   directly, and never cares which implementation is behind it.

The engineering discipline this implies: **a sub-module depends on another
sub-module's declared contract, never its raw tables/implementation** — even
inside one shared database/monolith. In code terms: `PayrollService` calls
something like `AttendanceService.getPayPeriodSummary(orgId, employeeId,
period)`; it never runs its own query against `AttendanceRecord`. This is
what makes the soft-dependency fallback possible, keeps the module
boundaries real instead of cosmetic, and is the same pattern that will let
Finance consume HRMS data (or PMG consume Finance's project-costing data)
later without directly coupling to each other's schemas.

**Packaging follows from the dependency kind, not the other way around:**
decide "can these be sold separately" only after classifying the dependency.
Hard-dependency pairs get bundled into one purchasable unit even if they're
two engineering sub-modules. Soft-dependency pairs *can* be sold separately,
because the fallback contract implementation covers the case where the
prerequisite wasn't purchased.

### What to actually build in Phase 1.1

- Map every HRMS sub-module and its `requires` edges (as above), each marked
  hard or soft.
- For each soft edge, define the interface shape (not the query) that the
  dependent module consumes, and build both implementations (automatic +
  manual fallback) where the fallback is realistic.
- Wire the `Module` tree + `OrgModuleActivation` + an activation-time check
  that validates hard dependencies are active before allowing activation.
- Treat this as the reusable pattern — Finance/PMG/CRM plug into the same
  DAG-of-contracts mechanism later; only their specific `requires` edges and
  interface shapes need domain input to fill in.

---

## 4.8 Decision: sell whole Systems, not sub-modules

Revising §4.5. A client buys **HRMS**, or **Finance**, or **Accounting**, or
**PMG**, or **CRM** — a whole coherent System, everything inside it included,
nothing gated behind a further toggle. Reasoning: partial coverage of a
business process isn't something a client can extract value from or wants to
be nickel-and-domed over, and per-sub-module packaging turned every
dependency edge into a pricing negotiation we didn't have information to
make. Selling wholes removes that problem almost entirely.

### 4.8.1 What this simplifies

- **Commercial/activation model becomes flat.** No `Module` tree, no
  per-node activation, no plan-vs-override distinction at sub-module
  granularity. Just: `System` (a short, fixed catalog — HRMS, Finance,
  Accounting, PMG, CRM, plus the always-on core: auth/org/notifications/
  audit/chat) and `OrgSystemActivation` (org × system → on/off). One row per
  org per System, full stop.
- **Internal dependency wiring stops being a pricing question.** Everything
  in §4.7 (Attendance→Payroll, etc.) still gets built — it's good
  architecture regardless — but it's now purely about code organization
  (clean internal interfaces, swappable implementations, testability), not
  about what a client is or isn't allowed to see. No more "is this a hard or
  soft dependency for packaging purposes" judgment call *inside* one System.
- **No `OrgModuleActivation` row is needed for anything below the System
  level.** Sub-modules (Attendance, Leave, Payroll, Exit, ...) are just code
  structure, not data rows a client's plan references.

### 4.8.2 What moves up a level, and stays a real design question

The dependency-graph thinking from §4.7 doesn't vanish — it moves from
"sub-module ↔ sub-module inside one System" to "System ↔ System," and it's a
much smaller graph (a handful of Systems, not dozens of sub-modules). For
every pair of Systems, two questions:

1. **Does System A deliver complete, standalone value without System B?**
   The test to apply: could a client run this business function entirely,
   end to end, with only this System active? If HRMS alone gives a client
   full payroll (payslips, statutory compliance, bank file generation),
   Payroll fully belongs inside HRMS and needs nothing from Accounting —
   settled. If "posting payroll as journal entries into a general ledger" is
   considered part of *core* payroll value (not just a nice-to-have), then
   HRMS has a real edge into Accounting to resolve.
2. **If A does need B, is it a hard bundle or a soft integration?** Hard:
   activating A requires B to already be active (e.g., maybe PMG requires
   Finance/Accounting — a client can't do project management with zero cost
   tracking). Soft: A works standalone with a manual/degraded fallback
   inside A itself (manual cost entry in PMG), and auto-syncs richer data
   if B is *also* active — same fallback-contract pattern as §4.7, just
   applied at System granularity instead of sub-module granularity.

This is genuinely a smaller problem than the sub-module version: a handful of
System pairs to reason about, using a test ("does it deliver complete value
alone?") that doesn't require deep domain expertise to apply — versus the
sub-module tree, which needed a judgment call on every internal edge.

### 4.8.3 What's still correctly deferred

- Whether **Finance** and **Accounting** are one System or two (you already
  listed them separately) — needs domain input to draw the line correctly
  (e.g., AP/AR/invoicing/expense in "Finance," GL/journal-entries/statutory
  books in "Accounting"? Or some other split?). Once drawn, apply the
  4.8.2 test to the pair.
- Whether Payroll's "complete value" includes GL posting (the concrete
  Payroll↔Accounting edge above) — same, needs the Finance/Accounting
  boundary settled first.
- The full System catalog beyond HRMS/Finance/Accounting/PMG/CRM — revisit
  once HRMS is built out and the pattern is proven.

---

## 4.8.4 Resolved: Accounting is one System, not "Finance" + "Accounting"

Answering §4.8.3's first deferred question, using our own §4.8.2 test rather
than waiting on more domain input — and checked against Frappe/ERPNext as a
reference point, since it's a mature, widely-deployed modular ERP whose
module boundaries are already battle-tested in production.

**Frappe/ERPNext's shape:** there is no separate "Finance" module distinct
from "Accounting." **Accounting is one module** covering Chart of Accounts,
General Ledger, Sales Invoices (AR), Purchase Invoices/Bills (AP), Payment
Entries, Bank Reconciliation, Cost Centers, Budgeting, and Financial
Statements. Separately, **Payroll lives under HR**, not under Accounting —
it calculates salaries as an HR function, and *posts* into Accounting's
General Ledger as GL entries when Accounting is also present. Selling (sales
orders/quotations) and Buying (procurement) are their own modules that also
post into Accounting. Projects is its own module, usable standalone, with
optional cost/billing ties into Accounting.

**Why that shape is correct, independent of Frappe copying it — it's what
our own test says:** apply §4.8.2's question ("does this deliver complete,
standalone value without the other?") to "Finance" (AP/AR/invoicing) vs.
"Accounting" (GL/statutory books) as two separate Systems, and it fails —
an invoice is a subsidiary ledger entry that only means something once it
resolves against a chart of accounts and a general ledger. "Finance" without
"Accounting" isn't a complete system delivering its own end-to-end value,
it's an incomplete fragment of one system — exactly the case §4.8.2 said
should be one System, not two peers. Splitting them would recreate the
sub-module packaging problem we already moved away from in §4.8, just at a
coarser grain.

**Decision:**
- **Accounting** = one System: Chart of Accounts, GL, AP (vendor bills/
  payments), AR (customer invoicing), Bank Reconciliation, Budgeting,
  Tax/GST Compliance. Internally structured as sub-modules (same pattern as
  HRMS's Attendance/Leave/Payroll — sold whole, organized well internally),
  not further split for sale.
- **Payroll stays inside HRMS**, complete on its own (confirms the §4.8.2
  example from before) — and syncs into Accounting via the §4.9
  peer-enrichment pattern (`PayrollRunCompleted` → GL entries) only when a
  client has both.
- **PMG and CRM** are separate Systems, each usable standalone, each getting
  richer (cost tracking, deal-to-invoice automation) via the same §4.9
  peer-sync pattern once Accounting is also active — mirrors how Frappe's
  Projects and Selling/CRM modules relate to its Accounting module.

**Where Frappe stops being a useful blueprint:** its module boundaries are a
good sanity check for *domain shape* — what counts as one coherent system —
but Frappe wasn't built around an agent/voice-control layer, so it has
nothing to say about §4.10's service-function/tool-registry discipline or
the confirm-before-execute safety model. Borrow the domain map, not the
interaction paradigm — the voice-first layer sitting on top of this same
module map is exactly the differentiation Frappe (and everyone else in this
space) doesn't have.

---

## 4.8.5 Accounting's internal sub-module list is intentionally incomplete — and that's safe now

Real concern raised: Accounting isn't just Chart of Accounts/GL — it also
has Billing & Collections, Expense Management, and likely more we haven't
thought of yet. Under the old sub-module-packaging model (§4.5) this would
have been a real problem — you can't sell what you haven't scoped. Under
§4.8 (sell whole Systems), it isn't: a client buys "Accounting" complete,
so discovering a new internal capability six months from now is just adding
to a System already sold as whole, not a re-architecture or a
re-negotiation. The not-knowing is safe to leave open-ended here, unlike the
System*-boundary* question in §4.8.4, which had to be resolved because it
affects the catalog/pricing.

Two things worth doing now regardless:

1. **Build the hub first.** Every Accounting sub-part — AP, AR, Billing &
   Collections, Expense Management, whatever surfaces later — ultimately
   posts somewhere. That's Chart of Accounts + General Ledger, playing the
   same role Employee Master plays for HRMS (§4.7). Get that right first;
   every future sub-module, known now or not, is just "a thing that writes
   entries into the GL" — a bounded integration point regardless of how many
   such things eventually exist.
2. **Accounting's starting scope is partly "harvest what already exists,"
   not invent from zero** — the codebase already has finance-shaped data
   living in the wrong System:
   - `PmgBillingCollectionEntry` / `PmgBillingCollectionMonth` — project
     order value and monthly collection tracking, currently entirely inside
     PMG. This is Accounts Receivable / Billing & Collections in substance,
     just homed under the wrong System today.
   - `Reimbursement` / `TravelClaim` — expense tracking, currently
     HR-adjacent.
   - The invoice-upload/OCR flow (`financeInvoiceController`) — Accounts
     Payable in substance.
   - `ProjectFinanceRecord` — project cost entries, tied to PMG.

   None of this has to move immediately, but it means Accounting's sub-module
   list isn't a blank page — it's "formalize what's already here, connect it
   to a real GL, and stay open to adding more as it surfaces," not "enumerate
   the entire domain of accounting before writing any code."

---

## 4.9 Cross-System data sharing: a third relationship, alongside hard/soft dependency

Refinement to §4.8.2. Payroll data mattering to Finance is a different
relationship from the hard/soft dependency cases already covered — worth
naming as its own category:

| Relationship | Example | Standalone value? | What happens when only one side is active |
|---|---|---|---|
| **Hard dependency** | (hypothetical) PMG requiring Finance for cost tracking | No — A is incomplete without B | Activating A requires B already active |
| **Soft dependency** | Attendance→Payroll inside one System | Yes, via a fallback | A works with a manual/degraded substitute for what B would have provided |
| **Peer enrichment / sync** (new) | HRMS Payroll ↔ Finance/Accounting ledger | **Yes, independently, on both sides** | Each System is fully complete alone; when *both* are active, data automatically cross-references between them |

Peer enrichment is the right model for "getting access to both systems
should automatically reflect HR payroll/salary data into Finance." Neither
System requires the other to deliver its own complete value — a client with
only HRMS gets full payroll, a client with only Finance/Accounting can enter
payroll journal entries manually — but activating both unlocks automatic
reflection, which is a genuine upsell: more automation and faster
decision-making, sold as a benefit of the combination rather than a
requirement of either part.

### 4.9.1 How to build it: domain events, not direct calls

Do **not** have Payroll's code call Finance's code directly (or vice versa) —
that would silently turn a "peer" relationship into a hidden hard dependency,
and break the moment a client has only one of the two Systems active. Instead:

1. **Each System publishes domain events for anything another System might
   care about** — e.g., HRMS emits `PayrollRunCompleted` (with employee,
   amount, department, pay period) whenever a payroll run finalizes. A
   simple outbox-table + worker is enough at this scale; no need for
   Kafka/message-broker infrastructure yet.
2. **Integration handlers subscribe per event type, and check activation
   before acting.** A `SyncPayrollToLedger` handler listens for
   `PayrollRunCompleted`; on receipt, it checks `OrgSystemActivation` for
   that org — if Finance/Accounting isn't active, it no-ops (or doesn't even
   run); if it is, it writes the corresponding journal entries into Finance's
   tables, tagged with where they came from.
3. **Every synced record carries provenance and an idempotency key** — e.g.,
   a Finance-side `JournalEntry` created from payroll stores
   `sourceSystem: "HRMS"`, `sourceRecordId: payrollRunId`, so re-processing
   the same event never double-posts, and any finance user can trace an
   entry back to the payroll run that produced it.
4. **This is the same shape as a third-party integration**, not a different
   problem — "sync payroll into our own Finance System" and "sync payroll
   into a client's external Tally/QuickBooks instance" are both just
   subscribers to `PayrollRunCompleted`, one internal, one an outbound
   webhook. Building the event/subscriber layer generically now means
   external integrations later aren't a separate architecture — they're
   just another subscriber.
5. **Batch vs. real-time**: payroll-to-ledger sync is naturally
   per-pay-run (a discrete event, not a stream), so a same-day batch/event
   trigger is fine — no need for real-time sync pressure here. Other pairs
   (e.g., PMG cost updates → Finance) may want tighter latency; decide per
   pair, not globally.

This pattern — events out, activation-gated subscribers, provenance +
idempotency on write — is the general answer any time two Systems are peers
that enrich each other rather than depend on each other. Revisit per System
pair as they're built (HRMS↔Finance now; PMG↔Finance/Accounting later once
those boundaries are drawn, §4.8.3).

---

## 4.10 AI-native architecture: building for voice/agent control from the ground up

New requirement, and a significant one: the product should be controllable
by voice/natural language as a first-class interface, not a bolted-on
chatbot — explicitly called out as the intended market differentiator (a
"Jarvis"-style voice assistant over the whole ERP). This needs to shape
architecture decisions now, not be retrofitted later, because retrofitting
voice/agent control onto business logic that isn't structured for it is a
much bigger project than building it in from the start.

### 4.10.1 What already exists — this isn't starting from zero

The codebase already has real AI infrastructure to build on:
- A **RAG pipeline** (`rag_backend/src/services/rag`) with document
  ingestion, embeddings, and answer generation — the "ask a question in
  natural language, get an answer" read path already exists.
- A **natural-language-to-database-query path**
  (`databaseQueryGenerator.ts`, `queryAnalyzer.ts`,
  `answerGenerationService.ts`) — the system already turns NL questions into
  structured queries against real data, with multi-provider LLM fallback
  (Groq primary, OpenRouter/others as fallback).
- **Chat session infrastructure** (`ChatSession`, `Message` models,
  `chatController`) — conversation history and threading already modeled.
- **Vision/OCR already in production use** (`invoiceOcr.service.ts`) — the
  team already ships an AI feature end-to-end, this isn't a new discipline
  for the org.

What's missing for the voice-control vision isn't "AI capability" — it's
**write-capable, permissioned action execution**. The existing NL-to-query
path answers questions (reads); voice control needs to also *do things*
(writes) — "approve Rahul's leave," "run payroll for engineering," "flag
this invoice for review" — safely, and through the same rules a human
clicking a button would be subject to.

### 4.10.2 The load-bearing architectural principle this creates

**Every meaningful business action must be a named, schema-typed,
permission-checked service function — because it is simultaneously the
implementation behind a REST endpoint, a UI button, *and* an AI-agent tool
call.**

This isn't a new idea introduced for AI's sake — it's the exact same
discipline as §4.7's "depend on contracts, not raw tables," just extended
one layer further: instead of stopping at "Payroll calls
`AttendanceService.getPayPeriodSummary()` instead of querying
`AttendanceRecord` directly," the same service functions (`runPayroll()`,
`approveLeaveRequest()`, `createInvoice()`) become the literal tool
definitions an LLM agent calls — the same pattern this very session runs on
(a tool-call layer between a model and real actions, with typed inputs and a
permission gate before execution). Building clean service interfaces for
internal cross-module reasons and building them for agent-callability are
**the same engineering work**, done once. This raises the priority of the
service-layer discipline from "good practice" to "load-bearing for the
product's core USP" — worth being deliberate about from the first HRMS
service written, not something to clean up later.

### 4.10.3 What a voice-control layer concretely needs, on top of what exists

1. **Speech-to-text / text-to-speech at the edge** (browser Web Speech API,
   or a provider like Whisper/Deepgram for STT and a TTS provider for
   responses) — feeds into and out of the existing chat pipeline. This is
   the most swappable, least architecturally risky piece.
2. **A tool/action registry**, generated from the service layer in §4.10.2 —
   each service function exposes a name, a typed schema for its inputs, and
   the permission/role it requires. The agent's available tools for a given
   request = the service functions whose System is active for that org
   (`OrgSystemActivation` gates tool availability exactly the way it gates
   UI nav and API routes — one source of truth for "what can this org's
   users do" across UI, API, and voice/agent).
3. **A confirm-before-execute step for high-stakes or irreversible actions**
   — payroll runs, terminations, financial transfers, deletions. Mirrors
   exactly the safety pattern this session itself operates under: read-only
   or easily-reversible actions execute directly from a voice command,
   destructive/high-blast-radius ones get confirmed back to the user before
   executing. This should be a declared property on each tool (`reversible:
   true/false` or similar), not a judgment call made ad hoc per feature.
4. **Audit trail distinguishing AI-initiated from human-initiated actions.**
   The existing `AuditLog` model needs to record actor type (human vs.
   voice/agent) and, for agent-initiated actions, which user authorized it —
   this matters doubly for HR/Finance actions, which are often legally
   sensitive and need to show who (or what, acting on whose authority) did
   what.
5. **Multi-turn disambiguation** — "run payroll for engineering" needs the
   agent to resolve "engineering" against the real department list, confirm
   the pay period, and handle the case where it's ambiguous — this lives in
   the agent/orchestration layer, not in the service functions themselves,
   which should stay simple and fully-specified (the agent's job is turning
   fuzzy human intent into a fully-specified, valid call to the service
   layer; the service layer's job is executing a well-formed request
   correctly and safely).

### 4.10.4 Dispatch: deterministic router first, LLM fallback second

Explicit requirement: voice control needs to feel instant and always-correct
for known commands — an LLM generating a response token-by-token is too
slow and too non-deterministic to be the *primary* path for "run payroll for
engineering" or "approve this leave." This is standard in production voice
assistants (Alexa/Google Assistant-style systems), not a compromise:

1. **Tier 1 — deterministic intent router (default path). Concrete choice:
   Jev, from TypeSafe AI** (researched 2026-09-21). Jev is a "System One"
   model — transformer-based but explicitly *not* an LLM: it doesn't
   generate text. It takes program state plus a set of typed questions and
   returns typed, calibrated probabilistic decisions in one parallel pass —
   70-500ms end-to-end, ~$0.00002/decision ($0.042/M input tokens, output
   free). This maps directly onto the tool-registry design in §4.10.2: the
   "typed questions" sent to Jev are literally the service-function schema
   (which tool, which parameters), and Jev returns the selected tool +
   extracted slot values with a confidence score — not prose to parse.
   Available via OpenRouter, which fits directly into the multi-provider
   client pattern already used in `rag_backend`'s RAG/query services (Groq
   primary, OpenRouter/others as fallback) — this is an additional client in
   an existing pattern, not new integration plumbing. Already used in the
   wild for exactly this category of problem: a Home Assistant conversation
   agent, an always-listening macOS voice-control tool (on-device STT → one
   Jev call per utterance → picks a command → drives the OS), and a
   browser-control tool where Jev decides intent + target in ~300ms per
   spoken word, often acting before the user finishes speaking.

   **Vendor-risk caveat (researched 2026-09-21):** Jev is entirely
   proprietary — hosted-only via TypeSafe's API, no published weights, no
   on-prem option today, and currently behind an early-access waitlist.
   Real implications: (a) no self-hosting, so every voice command's program
   state goes to a third-party API — fine for Tier 1 shared-DB clients
   (§3.1), but undercuts the isolation guarantee for Tier 2/3 clients who
   specifically pay to keep their data off third-party processors; (b) GA
   timing, pricing, and terms aren't settled yet; (c) single vendor, no open
   alternative with the same interface today. Mitigation: keep the
   `IntentRouter` role behind a real interface (not a hardcoded call to
   TypeSafe's API) with Jev as one swappable implementation, and make Tier 1
   **optional per tenant, gated by isolation tier** — Tier 1 (shared)
   clients can default to Jev, Tier 2/3 (isolated) clients default to
   LLM-fallback-only (or a self-hosted alternative, once one exists) unless
   they explicitly opt in. This reuses the isolation-tier machinery from §3
   for a second purpose: which AI backends are allowed to see a tenant's
   data, not just where the data physically lives.

   **Update (researched 2026-09-21): open, self-hostable alternatives
   already exist**, days after Jev's launch — the underlying idea
   (non-autoregressive typed-decision models) has real multi-year academic
   roots (non-autoregressive joint intent-detection + slot-filling
   research), Jev just productized it well, and the open-source community
   moved fast:
   - **Von** — claims literal drop-in compatibility with Jev's
     `/v1/systemone` API shape, sub-15ms, runs locally.
   - **Laya** (Convai Innovations) — open weights on Hugging Face,
     multilingual, ~33ms on a Tesla T4 — genuinely self-hostable.
   - **Verdict / OpenJev** — built on ModernBERT (151M params — small enough
     for CPU, a consumer GPU, or even in-browser WebGPU), calibrated
     uncertainty, published benchmark audit against Jev.
   - An independent benchmark repo (`open-system-one`) compares Jev against
     these on 10,000 decisions with raw results published — worth checking
     before picking one.

   **License check (researched 2026-09-21) — results are mixed, verify
   before depending on any of them:**
   - **Von** — Apache-2.0, confirmed. Permissive, commercial use allowed.
   - **Laya** — Apache-2.0, confirmed, and explicitly tagged
     "commercial-use" on its Hugging Face model card. The
     cleanest-confirmed option of the three so far.
   - **Verdict / OpenJev (Heman10x-NGU)** — **real red flag, don't trust the
     badge.** The repo/model card claims Apache-2.0, but there's a live,
     specific public GitHub issue on the "Verdict 2.0" checkpoint titled
     "checkpoint is unobtainable (LFS 404, HF 401), and LICENSE is not
     Apache-2.0" — i.e. someone already checked and reports the actual
     LICENSE file doesn't match the claimed badge, *and* the model weights
     themselves aren't currently downloadable. Do not depend on this one
     without personally verifying the LICENSE file and confirming the
     weights actually download — an earlier/sibling checkpoint from the same
     org may be fine, but "2.0" specifically has an open, unresolved report
     against exactly the two things that matter for shipping commercially.

   **Performance vs. Jev — an independent benchmark exists, and it's
   nuanced, not a clean "yes" or "no":** the `open-system-one` benchmark
   (10,000 decisions, raw results published) found open alternatives
   *competitive with, and sometimes better than,* Jev on accuracy, but it
   varies by task: a ModernBERT-embed+head approach scored **+11.0 points
   above Jev on BANKING77** (88.8% vs 77.8%), +0.9 on AG News, +7.2 on
   Emotion classification — but **−5.8 (worse) on SST-2** sentiment. With a
   better architecture choice (scoring text+option jointly via a
   cross-encoder, rather than embedding separately and comparing cosine
   similarity), a 149M-parameter open model landed within 0.1 percentage
   points of Jev. On latency, the benchmark's own finding is worth
   understanding precisely: Jev's measured ~381ms was *almost entirely
   network round-trip to TypeSafe's cloud API*, not model compute — so
   "local is 7x faster" reflects skipping the network hop, not necessarily
   a smaller/better model out-computing Jev. That's still a real, relevant
   win for us (self-hosted always avoids that round-trip, whichever model
   we pick), just not evidence that open models are inherently more
   efficient than Jev's actual architecture.

   **Caution:** this ecosystem is days old — one benchmark's methodology,
   not independently reproduced elsewhere yet, and the Verdict license/weight
   issue above is a live example of why badges need verifying, not trusting.
   Treat as "run our own bake-off before committing," not "adopt one today."

   **Decision: Laya as the primary Tier 1 pick, Von tested in parallel,
   Verdict/OpenJev out for now.** Reasoning specific to this product, not
   generic: Laya's multilingual coverage (51 languages) is a genuine fit for
   an India-market ERP where voice control needs to reach shop-floor/site
   staff and regional HR teams, not just English-speaking corporate users —
   this matters more here than in a generic voice-app context. It also has
   the cleanest-confirmed license signal (Apache-2.0 + explicit
   "commercial-use" tag on the model card). Start with the standard English
   checkpoint from the original `convaiinnovations` org (not a third-party
   ONNX/MLX port from a different account) now, move to the multilingual
   checkpoint once multi-language voice support is actually being built.
   **Von** stays in the evaluation specifically because its drop-in
   compatibility with Jev's `/v1/systemone` shape makes it the cheapest of
   the three to test against the same `IntentRouter` interface — run both
   through a bake-off against real HRMS commands (neither has accuracy
   numbers confirmed against our actual command set yet, only generic
   benchmarks). **Verdict/OpenJev stays excluded** until its license/
   checkpoint issue is independently resolved and re-checked. All three
   remain preferable to Jev as the default specifically because self-hosting
   removes the Tier 2/3 data-residency conflict entirely rather than working
   around it. Building an in-house version later, fine-tuned on the actual
   HRMS tool schema/domain vocabulary, is realistic, not a
   moonshot — these are ~150M-parameter models with published academic
   architectures to start from, not frontier-scale training.
2. **Tier 2 — LLM fallback, only when Jev's confidence is low or the
   utterance doesn't match a known intent** — genuinely novel phrasing,
   ambiguous requests, or multi-step compound asks. Slower, but only
   invoked for the minority of cases that need actual reasoning.

**Both tiers dispatch to the same typed, permission-checked service
functions from §4.10.2.** Jev's decision *is* a selection over the tool
registry — this adds a fast, deterministic front-end in front of the same
tools an LLM would otherwise call more slowly. The service-function layer
was the real architectural investment; which dispatcher picks which function
is a swappable detail on top, and can start simple (Tier 2/LLM-only) and
gain Jev-based Tier 1 routing for the highest-frequency commands first,
rather than needing both tiers on day one.

### 4.10.5 Tool-registry generation: CLI-Anything as a candidate accelerator

Researched 2026-09-21: **CLI-Anything** (and forks, e.g. "CLI-Everything") is
a real, open-source family of tools built around "making all software
agent-native." The core tool is a Claude Code plugin with an automated
pipeline that generates a production-grade CLI (structured commands, JSON
output, tests, docs) for an existing application — either from source code,
or, for web apps specifically, by capturing live HTTP traffic against a
running instance and generating a CLI from that.

**Relevance:** this targets exactly the "tool/action registry" step in
§4.10.3(2) — instead of hand-writing the typed schema for every service
function, point a tool like this at the REST API and get a structured,
scriptable, JSON-in/JSON-out CLI largely generated. That CLI's structured
commands are a reasonable stand-in for the typed tool schema Jev/the LLM
layer would call against.

**Caveats before adopting:**
- **It sits on top of §4.10.2's service-layer work, it doesn't replace it.**
  Generating a CLI by crawling today's REST endpoints as-is inherits
  whatever's messy about them (some existing controllers, e.g.
  `financeController`, are thin/ad hoc). The discipline of writing clean,
  typed, permission-checked, multi-tenant-scoped service functions is still
  the real work — this class of tool accelerates *exposing* them once
  they're right, it isn't a shortcut past making them right.
- **Third-party open-source tooling, varying provenance** (multiple forks
  turned up with near-identical descriptions) — worth reading before running
  against the source, standard due diligence for a dev-time generator. Lower
  stakes than the Jev vendor question since it's build-time tooling, not a
  runtime dependency touching customer data.

**Recommendation:** evaluate once HRMS's service functions exist (sequencing
step 3, §5) as a way to speed up building the tool registry — not adopted
now, and not a reason to skip writing clean service functions first.

**How this composes with the Tier 1 decision model (Jev/Von/Laya/etc.):**
they're complementary, different layers of the same pipeline, not
competing choices. CLI-Anything's job is generating the *typed action
surface* from the service functions; the decision model's job is picking
*which* item on that surface applies to a given utterance and extracting its
parameters. Pipeline: service functions → CLI-Anything generates the
structured schema/registry from them → that schema is the "typed questions"
handed to the Tier 1 model → the model returns a choice → execute it.

**One thing to get right:** don't wire runtime execution to shell out to the
generated CLI as a subprocess per voice command — process-spawn and stdio
overhead adds latency that partially defeats the point of choosing a
sub-100ms decision model in the first place. Use the generator as a
build-time tool for the schema and in-process bindings; call the service
function directly, in-process, at runtime. The generated CLI is still worth
keeping around for scripting, testing, and ops — just not as the hot path
for voice.

### 4.10.6 Fine-tuning, side-by-side evaluation, and safe testing

**Context window — checked (2026-09-21), and it's a real differentiator, not
a footnote:**

| Model | Practical context budget |
|---|---|
| Jev (reference only, not used by default) | ~32,000 tokens (of 64,000/request) |
| **Von** | **8,192 tokens**, full window, no asterisk (ModernBERT-Large + FlashAttention-2) |
| **Laya** | **512 tokens (English checkpoint), 1,024 (multilingual)** by default — the underlying ModernBERT-large encoder can go to 8,192 if `head_max_len` is raised at runtime, but that exceeds what the decision head was actually trained/calibrated for; treat as unverified, not a safe assumption |

What actually needs to fit in one Tier-1 call: the utterance (short) plus
the typed action schema it's choosing between. Since the exposed action set
is already scoped to only the org's *currently activated* Systems (not the
whole product's registry), and Tier 1 only ever handles single atomic
commands (compound requests already route to Tier 2, §4.10.7), the realistic
per-call payload is closer to "one System's action list + one utterance"
than "everything" — probably fits Laya's default budget, but this is now an
explicit thing to *measure* in the bake-off (§4.10.6 below), not assume.
**Practical implication for the bake-off:** build the real HRMS action
schema first, measure its actual token count, then test both Laya and Von
against it — including the realistic scoped-down case, not just a short
synthetic prompt. If the real schema comfortably clears Laya's 512/1,024
budget, the multilingual advantage still makes it the better default; if it
doesn't, Von's unrestricted 8,192 window becomes the stronger pick on this
axis specifically, independent of the license/commercial-use comparison
already done.

**Increasing Laya's context window — do it via fine-tuning, not a runtime
hack.** `head_max_len` can be raised mechanically, up to the shared
ModernBERT-large ceiling of 8,192 (same as Von), but Laya's default
(512/1,024) almost certainly reflects what the decision head was actually
trained/calibrated on — raising it on the pretrained checkpoint without
retraining runs it outside its verified range (won't crash, accuracy/
calibration not guaranteed to hold). Correct path: fine-tune at the larger
length from the start, as part of the fine-tuning pass below, not as a
separate config hack after the fact. This dissolves the earlier Laya-vs-Von
context tradeoff *if* the bake-off confirms it holds up — multilingual
strength and adequate context headroom in one model, rather than choosing
one property over the other.

**Multilingual input, canonical execution — why this falls out of the
existing design rather than needing new architecture.** Requirement: a
command spoken in Marathi (or any supported language) must execute the
exact same Action Registry entry as the same command in English. This works
by construction, because Action Registry keys (`leave.approve`,
`payroll.run`, etc.) are fixed, canonical, language-neutral identifiers
chosen once by us — the decision model never generates or translates text,
it classifies an utterance into one of these fixed choices and extracts
parameters. A multilingual classifier outputting from a fixed label set
regardless of input language is exactly the well-understood case this is.
Two things need to be got right, not zero:
1. **Parameter normalization regardless of spoken language** — dates to
   ISO format, named entities (e.g. an employee reference) resolved to a
   canonical ID via **fuzzy/phonetic matching**, not exact string matching —
   a name spoken in Marathi may transliterate differently than how it's
   stored in the employee database.
2. **The fine-tuning set needs real target-language examples**, not just
   reliance on Laya's pretrained multilingual generalization — domain
   vocabulary (department names, HR terms) in Marathi/Hindi/regional
   languages won't reliably transfer from generic pretraining alone; the
   ~10-20-phrasings-per-intent set below needs real phrasings in each
   target language, not only English ones expanded via paraphrase.

**Resolved 2026-09-21: yes, the spoken response must match whatever language
the user used, no matter which one.** This is a separate pipeline stage from
execution (which stays canonical/English internally regardless of input
language, per above) — it's the output side: detect the input language from
the STT stage (or an explicit user language setting), and route the TTS
response through a voice/model for that same language. Since the
self-hosted pipeline (§4.10.4-adjacent, Whisper + open LLM + open TTS via
LiveKit/Pipecat) already separates STT/reasoning/TTS into swappable stages,
this is a routing decision at the TTS stage, not new architecture — pick the
TTS voice/checkpoint matching the detected input language per response, same
per-language coverage question as the STT/decision-model side (Marathi and
other target languages need to actually be covered by the chosen open TTS
component, e.g. Kokoro/Chatterbox/etc. — verify per-language voice
availability during the bake-off alongside the other context/accuracy
checks already planned).

**Fine-tuning expectation:** fine-tuning Laya/Von on our own labeled
examples (real or LLM-paraphrased HRMS commands mapped to correct
tool+parameters) should meaningfully beat any generic checkpoint — the
benchmark numbers found in §4.10.4's update are generic-domain tasks
(BANKING77, SST-2), nothing like our actual command set. Practical start:
~10-20 hand-written phrasings per intent, expanded to hundreds via
LLM-generated paraphrases, as the fine-tuning set. Since these are decision
models, not generative LLMs, this is closer to tuning a classifier/decision
head than fine-tuning a full LLM — cheaper, faster. **Ceiling:** fine-tuning
raises in-distribution accuracy, it does not grant planning/decomposition
ability for request shapes never seen — this is why Tier 2 stays mandatory
regardless of how well Tier 1 is tuned (§4.10.7).

**Side-by-side evaluation harness:** one harness, not two setups — (1) a
labeled test set: realistic utterances with ground-truth correct
tool+parameters (held out from any fine-tuning data); (2) one thin adapter
per candidate model, both implementing the same `IntentRouter` interface;
(3) a script running every test utterance through both, recording chosen
tool, extracted parameters, confidence, and latency; (4) compare against
ground truth for accuracy, p50/p95 latency, and calibration (does
confidence track actual correctness — needed to set the Tier 1→Tier 2
fallback threshold). Cheap to build, doubles as the regression suite once a
model is picked and fine-tuned.

**Safe testing — a seeded test tenant, not a product copy.** The codebase
already has what's needed: `rag_backend/prisma/seedHrmsDemoData.ts` builds a
comprehensive synthetic dataset (demo employees with logins, leave
balances/applications, ~15 days of attendance, salary structures, payslips,
documents, grievances, project staffing, billing figures, policies/
acknowledgments, offer letters) and `purgeHrmsDemoData.ts` has a dry-run/
commit mode for safely tearing it down. Run voice-command testing against a
dedicated seeded test organization in a non-production environment — never
against a real client's org (the schema comments already flag "Sukhakarta"
as a real tenant, §3.1's Organization model). The isolation that matters
here is *data* isolation (a synthetic test org), not a second copy of the
codebase/deployment.

**Testing against half-built features — decouple understanding from
execution.** Run the decision layer in **dry-run mode**: it still picks a
tool and extracts parameters against the real (even partially-implemented)
tool schema, but instead of executing the service function, it logs/returns
"would have called `X(params)`" without a full implementation behind it.
This lets voice-layer evaluation and fine-tuning proceed in parallel with
HRMS being finished, rather than gating one on the other.

### 4.10.7 Multi-step / compound commands require Tier 2 planning — Tier 1 cannot do this by design

Concrete trigger: *"schedule an interview with [candidate] at [email], on
[date/time], and send them an approval."* This is several actions (create
the interview record, resolve the candidate reference to an actual record,
send an invite/email, trigger an approval workflow), with entities to
resolve and steps to sequence — not one bounded decision. A "System 1"
model (Jev/Laya/Von) is architecturally built to answer **one typed
question in a single forward pass** — it cannot decompose an open-ended
compound instruction into an ordered plan, no matter how well it's
fine-tuned (§4.10.6's ceiling). Forcing this case through Tier 1 either
fails outright or silently executes only the first recognized action.

**Design: compound requests are exactly the case that routes to Tier 2.**

1. **Detection** — low Tier 1 confidence, or an utterance that doesn't
   cleanly match one known intent (multiple clauses, conjunctions, multiple
   named entities) routes straight to Tier 2 instead of forcing a Tier 1
   guess.
2. **Planning** — the LLM decomposes the instruction into an ordered list of
   tool calls, which may itself require read-only lookup steps first (e.g.,
   resolve a name/email to an actual candidate/employee record before the
   write steps can be correctly parameterized).
3. **Sequential execution** — call the same §4.10.2 service functions one at
   a time, in order, checking each result before proceeding. If an earlier
   step fails (candidate not found), don't blindly continue to a later step
   (sending an approval for a interview that was never created).
4. **Consolidated confirmation** — report back once, covering the whole
   compound action, not silent multi-step execution with no feedback.
5. **Partial-failure handling** — if a middle step fails, say so explicitly
   and offer to retry that step, rather than leaving the user unsure what
   actually happened.

This is the same agentic loop this session itself runs on — a multi-step
request decomposed into an ordered sequence of tool calls, each executed
with its result checked before the next runs. That's the correct pattern
for this class of problem, not a coincidence. It also confirms the two-tier
design (§4.10.4) is a **functional requirement, not just a latency
optimization**: compound, multi-step voice commands are categorically
outside what a single-shot typed-decision model can do, which is why Tier 2
has to exist alongside Tier 1 regardless of how well Tier 1 is tuned.

### 4.10.8 Sequencing implication

This doesn't mean building the voice assistant before HRMS's business logic
— it means writing HRMS's business logic in service-layer form (§4.10.2)
from the start, so that when voice/agent control is built (can be a later
phase), it's an integration project against existing clean interfaces, not a
rewrite. Add "does this service function have a clear name, typed
input/output, and an explicit permission/reversibility declaration" as a
review criterion for HRMS service code now, even before any voice UI exists.

---

## 5. Suggested sequencing (engineering)

Revised per §4.6 (HRMS-first), §4.8 (sell whole Systems), §4.9 (peer sync),
and §4.10 (AI-native/voice):

1. `System` + `OrgSystemActivation` — the flat, per-org, per-System on/off
   table (§4.8.1). Small enough to build immediately; not blocked on
   anything else in this list.
2. Map HRMS's internal sub-modules and `requires` DAG, classify each edge
   hard/soft (§4.7) — now purely for internal code organization, not pricing.
   Do this analysis before writing the internal service interfaces.
3. **Write HRMS business logic as named, typed, permission-checked service
   functions from the start** (§4.10.2) — not a separate step so much as a
   coding standard applied to every step from here on. This is what makes
   both §4.7's internal contracts and §4.10's future voice/agent control
   possible without a rewrite.
4. For each soft dependency, define and build the interface + its two
   implementations (automatic + manual fallback) — Attendance→Payroll is the
   first and most important one.
5. Activation-check middleware at the System level only (does this org have
   HRMS active) — much simpler than the sub-module version, no dependency
   validation needed since everything inside one System ships together.
6. Tenant registry table + generalize `attachRlsDb` into a tier-aware
   connection resolver (§3.2) — infrastructure-level, doesn't need to wait on
   System content, worth doing in parallel with 1-5.
7. Tenant lifecycle status + a minimal platform-admin screen (§4.3) — needed
   the moment onboarding volume exceeds "founder does it by hand."
8. Once HRMS's internal DAG/contract pattern is solid (~90%, per §4.6):
   apply the same *internal* discipline to PMG (split generic core from
   construction extension) and then Finance/Accounting — and resolve the
   System-boundary questions in §4.8.2/4.8.3 for each new System as domain
   input becomes available.
9. Once Finance/Accounting exists: build the HRMS↔Finance peer-sync event
   (`PayrollRunCompleted` → activation-gated ledger sync, §4.9) as the first
   proof of the cross-System integration pattern.
10. Migration-runner script for N-schema/N-database migrations — build
    before the first Tier 2/3 client, not before it's needed.
11. Voice/agent layer (§4.10.3): tool registry generated from the service
    functions written in step 3, STT/TTS at the edge, confirm-before-execute
    for irreversible actions, AI-vs-human audit distinction. Deliberately
    late in sequencing — but only possible this cleanly *because* step 3 was
    done early and consistently, not bolted on now.
12. Phase 2: industry-specific modules (manufacturing BOM, medical, etc.),
    built with domain experts, sold as their own Systems using the same
    pattern.

---

## 6. Open questions — sorted by why they're open

Splitting these into buckets so "open" doesn't mean "unresolved confusion" —
each bucket has a different, correct reason for being open right now.

### 6.1 Being resolved now, via HRMS (architecture — decide first, applies everywhere)

- How sub-modules *within one System* declare and satisfy internal
  dependencies on each other (§4.7, now an internal-engineering concern only)
  — in progress, HRMS is the proving ground.
- The `System` + `OrgSystemActivation` shape (§4.8.1) — small, build now.
- Whether HRMS's own internal edges (Attendance→Payroll, Payroll→Exit) need
  the manual-fallback contract or can just be wired directly, now that
  packaging pressure is gone — likely: build the fallback anyway for
  Attendance (useful for clients with non-standard attendance sources
  regardless of packaging), skip it for edges with no realistic substitute.
- The service-function/tool-registry discipline (§4.10.2) applied to every
  HRMS service written from here on — this is being decided and enforced
  now specifically because it's the prerequisite for voice/agent control
  later, not something to retrofit.

### 6.2 Genuinely deferred — blocked on domain input we don't have yet

Not a planning gap — these can't be answered responsibly without more
information (real client/prospect conversations, eventually domain experts
for Phase 2 industries). Revisit once that input exists, not before.

- ~~Finance vs. Accounting: one System or two?~~ **Resolved: one System,
  called Accounting** — see §4.8.4.
- ~~Does Payroll's "complete value" include GL posting?~~ **Resolved: no** —
  Payroll stays fully complete inside HRMS alone (payslips, statutory
  compliance, bank file); GL posting is the §4.9 peer-enrichment sync into
  Accounting when a client also has it active, not a requirement for
  Payroll to function. See §4.8.4.
- Apply the §4.8.2 test (complete value alone? hard bundle or soft
  integration?) to Accounting↔PMG and Accounting↔CRM once those two are
  built out — likely both peer-enrichment (§4.9), by analogy with
  Frappe/ERPNext's Projects and CRM/Selling modules, which work standalone
  and only get richer when Accounting is also present.
- CRM scope — resolved as **in scope for Phase 1**, but the actual feature
  set (basic contact/deal pipeline vs. something larger) still needs a pass
  against real prospect conversations.
- Generic Inventory — its own System, or folded into Finance/PMG? Phase 1 or
  fast-follow?
- Phase 2 industry content (manufacturing BOM, medical, etc.) — explicitly
  waiting on domain experts, not a current concern.

### 6.3 Deferred — low urgency, no information needed, just not the bottleneck

- Subdomain-per-tenant (`client.yourapp.com`) vs. single domain with org
  selection at login — affects branding/white-label story.
- SSO/SAML for enterprise clients — interacts with the `User` model and
  invite flow whenever it happens, but no current client is blocking on it.
