# HRMS Continuation Prompt

Paste everything below into a new Claude Code session in `C:\Users\Aditya\Desktop\globalerp`.

---

I'm continuing development of the HRMS module inside Global-ERP (repo: {{ORGANIZATION_NAME}}/Global-ERP, historical — this fork now lives in its own private repo). Read `HRMS_Implementation_Plan.md` in the repo root first if it exists, then read this whole prompt before making changes.

## Where things stand right now

**Stack**: Node/TypeScript/Express backend in `rag_backend/`, React/Vite/TypeScript/Tailwind/shadcn-ui frontend in `Frontend/`. Prisma ORM against Postgres on Supabase (`DATABASE_URL` = pooled port 6543, `DIRECT_URL` = direct port 5432, both in `rag_backend/.env`). Local dev via `docker-compose`. Production: Render (backend) + Cloudflare Pages (frontend), both auto-deploy on push to `main`.

**Completed**:
- Phase 1 (Employee Master, RBAC middleware, Notification Engine, audit log reuse)
- Phase 2 (CTC Calculator/Salary Structure, statutory form validation, Offer Letter RBAC/versioning, upload security)
- Phase 3 (generic Approval Workflow Engine, full Leave system with accrual/year-end/comp-off jobs) — **backend only, no frontend screens exist for Leave/Comp-off/Approvals yet**
- Design system compliance pass: all HRMS frontend components use theme tokens (`bg-primary`, `bg-sidebar`, etc.) instead of hardcoded colors, dark mode works via `ThemeToggle`
- RBAC middleware in `rag_backend/src/middleware/rbac.ts`: `requireAuth`, `requireRole(...)`, `loadEmployeeContext`, `canAccessEmployeeResource`, `getEmployeeAccessLevel` (FULL/BASIC/NONE), `requireEmployeeOwnership(paramName, {allowManagerOfTarget})`
- 118 vitest integration tests in `rag_backend/tests/hrms/`, all passing against an isolated scratch Postgres (never against production — see Testing section below)
- `Frontend/src/app/components/hrms/HrmsShell.tsx` now shows HR/Admin users **both** their own "My HR" self-service nav section and the "HR Admin Panel" section (previously showed only one or the other based on role — this was just fixed)
- `hr@globalerp.com` (password `123456`) is the only account with `role = HR` right now. Everyone else (`admin@globalerp.com`, `export@globalerp.com`, `finance@globalerp.com`, `pmg@globalerp.com`, `delivery@globalerp.com`, `procurement@globalerp.com`, `structural@globalerp.com`, `architecture@globalerp.com`, `mechanical@globalerp.com`, `electrical@globalerp.com`, `plumbing@globalerp.com`, `arch@globalerp.com`) is `role = EMPLOYEE` and is a real production login for a different, unrelated part of the existing app (not HRMS test data) — do not delete or repurpose these without asking first.
- No `Employee` HRMS master record exists yet for `hr@globalerp.com` (`employee_id = EMP_HR_01`), so their own "My HR" self-service section will show empty states until one is created. That's expected, not a bug.

**Just fixed** (commit `6b46867`, pushed to `main`):
- `rag_backend/src/routes/payslipRoutes.ts` had no role/ownership check at all — any logged-in user could generate, view, or delete any other employee's payslip by empNo. Now generate/list-all/delete require HR/Admin, and single-employee reads require ownership (self, manager, or HR/Admin).
- `rag_backend/Dockerfile`'s production start command had been changed (by another contributor, not me) from `prisma migrate deploy` to `prisma db push --accept-data-loss`. Root cause: a migration (`20260811113000_add_pmg_billing_collection_tracker`) had failed against production and was permanently blocking `migrate deploy`, so `db push` was used as a workaround — but `db push` bypasses migration history entirely and `--accept-data-loss` can silently drop columns/tables on future schema changes. I resolved the actual root cause (baselined the stuck migration plus two other untracked-but-already-applied ones via `prisma migrate resolve --applied`, added the missing `Payslip` table migration) and reverted the Dockerfile to `migrate deploy`. Verified `prisma migrate status` reports clean against production before pushing.
- Added `rag_backend/prisma/migrations/20260821200000_add_payslip_table/` — the `Payslip` model existed in `schema.prisma` (added by another contributor for a payslip-generation feature under `rag_backend/src/controllers/payslipController.ts` and `Frontend/src/app/utils/payslipCalculator.ts`) but had no migration file until now.

## Critical things to know before you touch anything

1. **`rag_backend/.env` points at production Supabase by default (`DATABASE_URL` and `DIRECT_URL` both).** There is no separate local dev database configured in `.env`. Before running ANY `prisma migrate`, `prisma db push`, or ad hoc script against a database, stop and confirm which database you're actually pointed at. When you need to test schema changes locally, use the existing scratch container:
   ```
   docker ps --filter name=hrms-scratch-pg
   ```
   It runs on `localhost:55432`, user `postgres`, password `devpass`, database `hrms_dev`. When running commands against it, **override both `DATABASE_URL` and `DIRECT_URL`** — overriding only one and leaving the other to fall through to `.env` is exactly how a production incident happened earlier in this project. If you don't see that container, ask before creating a new one or running anything against production.

2. **`rag_backend/src/prisma/client.ts` (`new PrismaClient()`, no override) is the client every service/controller uses, and it always reads `DATABASE_URL` from `.env`.** The test suite's `testPrisma` (in `rag_backend/tests/helpers/testDb.ts`) is a *separate* client that requires `TEST_DATABASE_URL` and explicitly refuses to run if that URL contains `supabase.com`. But `testPrisma` only guards fixture setup in test files — it does NOT guard the service-layer code under test, which still goes through the production-pointed client unless you also override `DATABASE_URL` for the test process. **Always run the test suite as:**
   ```
   cd rag_backend
   DATABASE_URL="postgresql://postgres:devpass@localhost:55432/hrms_dev" TEST_DATABASE_URL="postgresql://postgres:devpass@localhost:55432/hrms_dev" npx vitest run
   ```
   Setting only `TEST_DATABASE_URL` will cause service-layer writes to attempt hitting production and fail (or worse, succeed against production) — verify this is fixed properly before relying on test results, or better, fix `src/prisma/client.ts` to itself throw if invoked outside a request context with an unset/production-looking URL during test runs (this is a real gap worth closing — nobody has fixed the root architectural issue yet, only worked around it per-invocation).

3. **Never use `prisma db push` or `prisma migrate reset`/`--force-reset` against anything without first confirming with me which database it targets.** `--force-reset` in particular is hard-blocked by Prisma's own AI safety guard and will refuse to run without an explicit `PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION` env var containing my literal consent text — don't try to work around that guard.

4. **Commit messages must never contain em dashes.** Use periods, commas, or separate sentences instead.

5. Git identity for commits: `{{ORGANIZATION_NAME}} <ai@example.com>`.

## What to do next

Work through these in order, writing tests before moving to the next item (per the original plan's Section 0 execution discipline), and show me a preview after each significant chunk before moving on:

1. **Close the RBAC/test-isolation gap properly** (see point 2 above) rather than just remembering to pass the right env vars every time — this is a real footgun for future work.
2. **Build the Phase 3 frontend screens** — Leave application/approval, comp-off request, and the approval queue UI. The backend (`rag_backend/src/services/leaveApplication.service.ts`, `compOffWork.service.ts`, `approvalWorkflow.service.ts`, routes in `rag_backend/src/routes/leaveRoutes.ts`) is complete and tested; nothing exists yet under `Frontend/src/app/components/hrms/` for these. Follow the existing `EmployeeMasterList.tsx` / `MySalaryStructure.tsx` pattern for API calls (`Frontend/src/app/services/adminApi.ts`) and theme tokens. Wire the nav items in `HrmsShell.tsx` (currently marked `available: false` with a "Soon" badge for `leave`, `attendance`, `documents`, `grievance`, `policy`) to real routes as each is built.
3. **Give `hr@globalerp.com` a proper Employee record** so their own self-service HR section isn't empty, or confirm with me first if you think a different approach is better (e.g., a real HR staff member's account instead of a generic shared login).
4. **Continue the plan's remaining phases** per `HRMS_Implementation_Plan.md` Section 12 phased order: Attendance, Document Center, Grievance/Issue Management, Policy Configuration (Section 5.9-5.17 for HR, remaining Section 6 items for Employee panel), then Section 8-11 (security hardening pass, full test coverage review, audit log completeness).
5. Before any further push to `main`, run both `npx tsc --noEmit` in `rag_backend/` and `Frontend/`, and the full vitest suite (with both env vars set, per point 2 above), and report results to me before I ask.

Confirm you've read and understood the "Critical things to know" section before starting, then begin with item 1.
