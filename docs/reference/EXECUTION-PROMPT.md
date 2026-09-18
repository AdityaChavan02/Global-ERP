# Execution prompt - Global-ERP HR + tasks build-out

Paste everything below the line into a fresh Claude Code session at the
repo root. Self-contained.

---

You are continuing **Global-ERP**, the internal ERP for the organization Design &
Build. Repo: `C:\Users\Aditya\Desktop\globalerp` (Windows, PowerShell
primary, Bash tool also available).

- Frontend: React 18 + Vite + TS + Tailwind v4 + shadcn/ui, in `Frontend/`.
- Backend: Node + Express + TS + Prisma, in `rag_backend/`.
- DB: Postgres on Supabase (prod). Deploy: Render (API), Cloudflare Pages (web).
- `main` is green and deployed. All feature work goes through a branch + PR
  + merge (see rules). `origin/feat/ux-refresh` was the second agent's
  branch and is fully merged.

## Your job

Work through the implementation plan in
**`docs/reference/hr-master-requirements.md`** - the master requirements
list for the HR / My-HR build-out - one feature (or one closely related
set) at a time, in the order given there (Phase 0 -> Phase 4). Also fold in
**`docs/reference/tasks-followups.md`** (T1-T3) when convenient - small,
independent.

Before starting each feature: read its section in the plan, check the
"State" tag, and open the files it names to see what already exists. A lot
of scaffolding is present (models + screens + routes for leave, attendance,
reimbursement-adjacent, documents, grievance, IT asset, policy, exit) - the
behaviour and the design-system polish are what is missing.

### Read first, in order

1. `docs/reference/hr-master-requirements.md` - the plan you are executing.
2. `docs/reference/tasks-followups.md` - T1 (list group-by), T2 (checklist
   list rows), T3 (copilot checklist).
3. `docs/reference/hr-flow-ux-batch-plan.md` - the earlier HR/UX batch;
   its section B (foundations) and E (audit log) are the same work as F0
   here - do not duplicate, treat this plan as the authority.
4. `docs/reference/onboarding-asset-flow-plan.md` - the onboarding ->
   agreement -> policy -> account -> asset flow; F8 / F9 / F11 / F12
   overlap it.
5. `docs/reference/e2e-chat-encryption-plan.md` - separate security
   workstream, not part of this run; build only if the user asks.
6. `docs/official/RUNBOOK.md` section 5 - the production schema-change
   procedure. You will use it.

### Source material for the document-generation features

- `docs/reference/hr-forms/` - the five exit documents, the interview
  forms, and the IT asset issuance format. F9 / F12 / F0.7 templates come
  from studying these.
- The reimbursement expense-sheet format was shown to the user as an image
  (company logo + address block + the organization blue + Travel/Conveyance and
  Accommodation/Refreshment tables + subtotals + grand total + a signature
  row). Match it.

## Standing rules (never break)

1. **Plain ASCII only** in every file and commit message: `-`, `...`, `'`,
   `"`. No em/en dash, ellipsis char, curly quotes, non-breaking space.
   Grep before any commit touching copy:
   `LC_ALL=C.UTF-8 grep -nP '[\x{2010}-\x{2015}\x{2018}-\x{201F}\x{2026}\x{00A0}]'`
   over the files you changed.
2. No AI-sounding phrasing in product copy or commits.
3. No `Co-Authored-By: Claude` trailer on commits. PR bodies end with a
   plain-text line `Generated with Claude Code` (no emoji, no markdown link).
4. `rag_backend/.env` points at PROD Supabase. Never run `prisma migrate` /
   `prisma db push` / any seed against it. Local DB = the scratch container
   `globalerp_test` on `localhost:55432`, db `hrms_test`, user `postgres`,
   password `test`. Prove migrations there with `psql ... -1 -v
   ON_ERROR_STOP=1 -f migration.sql`.
5. **Prod schema changes**: author `prisma/migrations/<yyyymmddhhmmss>_<name>/`
   (additive + guarded: `ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT
   EXISTS`, `DO $$` guards, every new column nullable or defaulted; a
   separate `RLS_apply.sql` for policies). Then follow RUNBOOK section 5:
   `pg_dump -Fc` backup to `globalerp-backups/`, `psql -f` the
   migration against `DIRECT_URL` from `rag_backend/.env`, insert a row
   into `_prisma_migrations` with `checksum = git blob sha256 of
   migration.sql`, verify `npx prisma migrate status` says up to date.
   Then `npx prisma generate` locally so `tsc` sees the new client. The
   user has authorised you to run this flow without asking; pause only for
   something genuinely irreversible (a drop, a data backfill that loses
   information).
6. **One feature per branch + PR + merge.** `git checkout -b <type>/<name>
   origin/main`. When the feature is done and gated, `gh pr create` into
   `main`, then `gh pr merge <n> --merge`. After merging, re-verify `main`
   from a clean checkout (there is a `main` worktree at
   `../globalerp-main`; junction its `node_modules` from the primary
   checkout if missing). Do not batch unrelated features into one PR.
7. **Gates before every commit / merge**:
   - `cd Frontend && npx tsc -b` -> exit 0
   - `cd Frontend && npx vite build` -> prints "built in"
   - `cd Frontend && npx eslint src` -> the total problem count must not
     increase vs `main` (baseline is around 1103; capture it at branch
     start). New files add zero `no-explicit-any` and zero
     `set-state-in-effect` (default a loading flag, only `setState` inside
     `.then` / `.finally`, use an `alive` guard).
   - `cd rag_backend && npx tsc --noEmit` -> exit 0 (run `npx prisma
     generate` first if the schema changed)
   - If a backend flow changed: run the flow tests against the scratch DB
     (see `docs/official/RUNBOOK.md` section 3); the vitest baseline is
     `5 failed | 151 passed | 30 skipped` - must not regress.
8. Design-system work is className + JSX only, never logic. Reuse the F0.1
   shared table, the F0.3 drawer, the F0.7 doc generator once they exist -
   do not hand-roll a second one.
9. When a feature is a UI change the user will want to see, open a PR and
   let the Cloudflare Pages preview build; give the user the branch alias
   URL (`https://<branch-slug>.example.invalid`) - the preview
   runs against the prod API + prod DB, so test with disposable data.

## Order of work

Follow `hr-master-requirements.md` "Implementation order":

**Phase 0 (foundations, unblocks everything):** F0.2 white theme -> F0.1
shared table -> F0.3 drawers -> F0.7 doc generator engine -> F0.5 audit log
-> F0.4 notification popover + `/inbox` -> F0.6 idle timeout -> F0.8 asset
bucket.

**Phase 1:** F1 payroll -> F3 leave/comp-off employee + F3.6 holiday
container + F10 holiday editor -> F4 leave HR -> F3.7 lateness.

**Phase 2:** F2 reimbursements (+ template) -> F5 attendance HR register.

**Phase 3:** F6 documents -> F7 issues -> F8 IT assets.

**Phase 4:** F9 onboarding form generation -> F11 company policies -> F12
exit process (+ its five templates).

Fold in **T1 / T2 / T3** from `tasks-followups.md` between phases or when
touching the tasks area anyway.

## Blocked on the user (get answers before building the affected feature)

From `hr-master-requirements.md` "Open questions":
1. The gender-specific leave-type list (types + quotas per gender) - blocks
   F3.3.
2. The leave (and reimbursement) rejection-remark dropdown options -
   blocks F3.5 / F2.
3. Balances display as `left / total` vs `used / total` - blocks F3.1.
4. Attendance compliance-score formula + late definition (grace minutes) -
   blocks F5.
5. Attendance analytics chart set (proposed: calendar heat strip +
   present/late/absent bar + compliance-trend line) - blocks F5.
6. Whether Finance keeps its Travel Claims screen or F2 replaces it.

If the user has not answered a blocker when you reach that feature, ask
once with the specific options, then move to the next unblocked feature
while you wait - do not guess on leave quotas or a compliance formula.

## Reporting

After each merged feature: a short report - what shipped, the checklist
items from the plan now ticked, the gate results, the preview URL if UI,
any prod migration applied (with the backup filename), and what is next.
Keep `docs/reference/hr-master-requirements.md` checkboxes updated as you
complete them (check them in the same PR as the feature).
