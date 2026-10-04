# GlobalERP — Project Instructions

## Mandatory first read for any architecture, planning, or roadmap work

Before proposing, designing, or implementing anything that touches product scope, module/System boundaries, entitlements/licensing, multi-tenancy, the Action Registry, CLI, voice, or the Manufacturing/AI-Hardware roadmap: **read `docs/official/MASTER-IMPLEMENTATION-PLAN.md` in full — starting with its one-page "Start here" and the §1.3 product principle (deep inside, simple outside) — and its linked Gate-0 architecture diagram, before doing anything else.** The research record lives separately in `docs/official/RESEARCH-LOG.md` (same §0.5x numbering); read it when a task depends on a specific research finding. That document is the living, governing plan for this product — not `docs/official/ARCHITECTURE.md`/`PRD.md`/`SRS.md`/etc., which describe the frozen, historical single-tenant build this codebase started from and are reference-only.

This rule exists because this plan has already been revised multiple times as real decisions were made (Systems-only entitlements superseding a granular Sub-Module model; self-hosted-first voice superseding a cloud-API default; HRMS-first sequencing pausing Manufacturing). Proposing or building against a stale mental model of this plan — rather than the current text of the document — creates exactly the kind of self-contradicting architecture this file exists to prevent. Always re-read it fresh; do not rely on memory of an earlier version from a prior session or an earlier point in the same conversation.

## What lives where — do not conflate these

- **`globalerp` repo** — the original client's live system (separate identity `company`/`ai@company.in`). Untouched by this repo's work unless explicitly asked.
- **Track A** (per the plan's §0.4) — getting the owner's father's company running. Decided 2026-09-28: it runs as **tenant #1 of this repo**, not as a separate copy.
- **Track B** — this repo (`Global-ERP`), the multi-tenant SaaS. Everything in `MASTER-IMPLEMENTATION-PLAN.md` describes it.

## Current build focus (see the plan's §0.4 for the authoritative, up-to-date statement)

As of the plan's last revision: **HRMS only, end to end, as a complete proof of concept**, before any other System. Manufacturing, CRM, Billing, Collections, etc. are real and scoped but paused. Do not start implementation work on a paused System without checking the plan's current status first — it may have changed since this file was written.

## Standing rule

If a request seems to conflict with something in `MASTER-IMPLEMENTATION-PLAN.md`, say so explicitly and ask before proceeding, rather than silently picking one interpretation. Silent conflicts between what gets built and what the plan says are exactly the failure mode this file exists to prevent.

## Standing rule: reference-product research is additive only

Any research pulled from Frappe/ERPNext or any other external product (structure, DocTypes, feature checklists, business vocabulary) is used **only to improve or extend existing GlobalERP functions, or to add genuinely missing ones — never to replace or rewrite something that already works.** We take structure and business logic, never code. The Frappe applications are GPL-3.0/AGPL-3.0, so only the allow-list in the plan's §2.10 carries into specs. See `MASTER-IMPLEMENTATION-PLAN.md` §2.10 and §6 for how this is applied.

## Standing rule: deep inside, simple outside

Every feature adds depth to the logic the system carries, never to the steps or settings the user carries. Each spec passes the plan's §3.1 H.2 simplicity check before it is built.

## Standing rule: compliance before building

Before building or changing anything that touches personal data, biometrics, children, AI features, sign-in and accounts, third-party components or open-source libraries, read `docs/official/COMPLIANCE-REGISTER.md` and meet the strictest common denominator in it (the plan's §2.22). The licence tiers in the plan's §2.10 decide which libraries may be used: green freely, amber with a lawyer's note, red never inside the product. The AI scope rule (register item R2) lists the AI features that must not be built. This is research for the owner's lawyer, not legal advice, and a lawyer confirms it before general availability.
