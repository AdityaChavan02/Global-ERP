# ERP — Method, licensing and provenance

Status: DRAFT 1, 2026-12-13. Owner: Aditya. Governs every file under `docs/erp/`.

## 1. What this folder is

A spec-driven design set for our own ERP (working name "ERP"). One file per feature, plus the cross-cutting
architecture. No code is written until a feature's spec passes its design gate (master plan §3.1 H.1).

The set was prompted by studying Carbon (carbon.ms), an open-source manufacturing ERP. We learn *what a
manufacturing ERP must do and why*, then design our own, for Indian manufacturers, with better foundations.

## 2. The licence problem, stated plainly

- Carbon is AGPL-3.0, plus "Enterprise" files under a separate commercial licence (its LICENSE file, items 1–2).
- AGPL: if we copy or derive from Carbon code and offer it over a network, we must publish our full source.
  We sell commercially. So **no Carbon code, schema text, query text, field-level validation text, UI strings
  or screenshots enter our product or these specs.**
- Master plan §2.10 already says: for AGPL products the ground truth is **published docs and observed behaviour,
  never source files**, because "clean-room" claims are weak when an AI did the reading.

## 3. Rules we follow (checked at review of every spec)

1. **Source of ideas, in order:** (a) first principles and accounting/MRP/quality standards that are public
   knowledge (double entry, MRP netting, ISO 9001, GST law, Ind AS); (b) Carbon's *published documentation*
   (docs.carbon.ms, mirrored in its repo under `docs/content`) for behaviour, vocabulary and state machines;
   (c) our own master plan and existing product.
2. **Allowed to carry over** (plan §2.10 allow-list): entity names and cardinalities, state machines, feature
   checklists, business vocabulary, statutory concepts.
   **Not carried over:** exact field names/columns, validation message text, query text, code structure, UI copy.
3. **Our own names.** Every table is `erp_*` with our own column names; every status label is ours. Where a
   concept is universal (journal, invoice, purchase order) we use the universal term.
4. **Every spec carries a provenance line** (see template §A): `Provenance: first-principles | Carbon docs |
   statute | existing-product`. Anything derived from Carbon docs is restated at design level, never quoted.
5. **No reading Carbon source from here on.** The `reference/carbon` clone stays closed. If a question
   cannot be answered from docs, we decide it from first principles and write down the decision.
6. **Libraries:** green/amber/red policy of plan §2.10 applies to anything we depend on. Nothing from Carbon's
   `packages/` is reused, even where individually MIT, without a separate review.
7. **Trademarks:** we never use the name "Carbon" or its logos in the product.

## 4. Disclosure — exposure already incurred (honest record)

Before the plan's rule was re-read, the session cloned the repository and read: the top-level directory
listing, the list of module folders, the **names** of database tables from migration files (entity names only,
no column definitions, no SQL bodies), `package.json` dependency names, the README, the LICENSE, and
published docs pages. No TypeScript source or SQL logic was read.

Consequence: the entity-name list was seen. Under the plan's allow-list entity names are permitted, but the
claim is weaker than "never saw anything". Mitigations: (a) our table names are our own and differ; (b) our
designs follow first principles and docs; (c) **recommended:** the owner's lawyer reviews this method before
first paying customer (plan §2.10 already schedules one); (d) **recommended:** keep the clone out of the
repo and, if the lawyer wants, delete it. We do not delete it without the owner saying so.

## 5. How a feature moves (spec-driven)

```
Spec draft (this folder)  ->  Design gate (ER + flow + wireframe, master plan 3.1 H.1)
   ->  Task breakdown (section M)  ->  Build (schema -> logic -> jobs -> API -> UI -> tests)
   ->  Verify against the spec's test list  ->  Ship behind ff.erp.<feature>
```

## 6. Conflict with the master plan (flagged, per CLAUDE.md standing rule)

Master plan §0.4 says current build focus is HRMS only and Manufacturing is paused. The owner has
explicitly instructed (2026-12-13) to design the whole ERP now and develop rapidly afterwards. This folder is
**design only**; it does not start implementation of a paused System. Implementation sequencing is in
`90-roadmap-and-sequencing.md` and still needs the owner's go on the §0.4 change.

## Appendix A — per-feature template (our house shape)

Every feature file uses these headings, so they can be diffed and tested:

0. Header: key, System, phase, depends-on, provenance
1. Purpose and 5-whys
2. Actors and entry points
3. What a competent reference does (behaviour only) and where we go further
4. Process flow and state machine
5. Data model (tables, key fields, indexes)
6. Business rules (V-n validations, F-n formulae)
7. Automations and events
8. API / action surface
9. UI
10. Permissions
11. India specifics
12. Security, tests, deployment notes
13. Simplicity check (plan §1.3) and open questions
