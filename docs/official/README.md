# Global-ERP — Official Documentation

The stable blueprint of Global-ERP (the organization's internal ERP). Read these in
order and you have the product end to end: why it exists, what every part
does step by step, how it is built, and how it is run.

| # | Document | Read it for |
|---|---|---|
| 0 | [00-AUTHORING-GUIDE.md](00-AUTHORING-GUIDE.md) | how this documentation set is written — the house format, the "account for every step and every possibility" method, the diagram standards. Read first if you are adding to these docs. |
| 1 | [PRD.md](PRD.md) | the product case: problem, vision, personas, feature set (MoSCoW), success metrics, roadmap, risk register. |
| 2 | [SRS.md](SRS.md) | the functional description: domain intro, purpose, scope, the general system representation, the role/escalation matrix, every integration, and every module written as a numbered process flow with all branches and exceptions. **The centre of the set.** |
| 3 | [FRS.md](FRS.md) | the testable requirements: `FR-*` items per module with priority, acceptance criteria, validation and error states. |
| 4 | [ARCHITECTURE.md](ARCHITECTURE.md) | how it is built: C4 context / container / component views, the request lifecycle, the full ERD, the tech-stack ADRs, the infrastructure constraints, the frontend architecture and IA. |
| 5 | [SECURITY-RLS.md](SECURITY-RLS.md) | the security model: authentication, the claims contract, the six-role model, project access, department scope, the per-table policy summary, the RLS build pipeline, and the STRIDE threat model. |
| 6 | [API-REFERENCE.md](API-REFERENCE.md) | every HTTP endpoint: method, path, auth, purpose, and its RLS effect. |
| 7 | [RUNBOOK.md](RUNBOOK.md) | how it is deployed and operated: build pipeline, environments, the production migration + RLS apply procedure, backup / restore, scheduled jobs, incident playbooks, the release checklist. |
| 8 | [TEST-PLAN.md](TEST-PLAN.md) | the test strategy, per-module cases, the RLS isolation suite (the safety net), and the FR → SRS → API → data → test traceability matrix. |
| 9 | [GLOSSARY.md](GLOSSARY.md) | every domain term, role, status enum and technical term, defined once. |

## Status

Core set **v1.0, 2026-09-03**; a rolling **v1.1** catch-up is in progress
(2026-09-10) bringing the docs level with what is built. Increment 1 (this
pass): the Recruitment & hiring pipeline (SRS §9.1.A0). Still to fold in:
biometric attendance (eSSL ADMS), attendance regularisation, compensatory-off,
reimbursements, the offer/CTC breakdown detail, reminders, and the theme
gallery. Each doc's change log lists what landed.

The v1.0 baseline describes the system as built through Phase 2
(project-centric RBAC, the six-role model, department scope, task management
with time tracking and calendar events, the clean-aesthetic UI redesign) and
marks Phase 3+ items as backlog.

The living task list stays in
[`../reference/rollout-backlog.md`](../reference/rollout-backlog.md); the
official docs are the stable reference.

## Maintaining these

- One fact, one place. The role model lives in `SECURITY-RLS.md`; the ERD in
  `ARCHITECTURE.md`; terms in `GLOSSARY.md`. Everything else links.
- Keep the section numbers stable so `FR-` items and test cases keep citing
  the same place.
- Every figure is a named Mermaid block. No screenshots where a diagram will
  do.
- No em dashes, no marketing language, no "TBD" without an owner and a date.
- When you change a module, update its SRS §9 flow, its FRS `FR-*` items, and
  its row in the `TEST-PLAN.md` traceability matrix together.
