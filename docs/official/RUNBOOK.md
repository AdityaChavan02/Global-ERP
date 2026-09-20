# Global-ERP — Deployment & Operations Runbook

| | |
|---|---|
| **Document** | Deployment & Operations Runbook — Global-ERP |
| **Document ID** | GLOBALERP-RUNBOOK |
| **Version** | 1.0 |
| **Version date** | 2026-09-03 |
| **Status** | Draft |
| **Owner** | Engineering / DevOps |

### Change log
| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-09-03 | — | Initial. Codifies the migration + RLS apply procedure established after the 2026-09-02 deploy incident. |

---

## 1. Environments

| Environment | Frontend | API | Database |
|---|---|---|---|
| Production | Cloudflare Pages (main branch) | Render service (Docker, main branch) | Supabase Postgres (pooled `:6543`, direct `:5432`) |
| Preview | Cloudflare Pages per-branch preview | — (points at prod API or a manual preview) | prod (read-mostly) |
| Local dev | `vite dev` | `npm run dev` in `rag_backend` | **scratch container**, never prod — see §3 |

**Important:** `rag_backend/.env` points at **production** Supabase. Never run
`prisma migrate` / `db push` / seed scripts against it from a dev machine.

---

## 2. Build & deploy

### 2.1 Frontend (Cloudflare Pages)

- Build command: `cd Frontend && npm ci && npx vite build`
- Output: `Frontend/dist`
- Every branch gets a preview URL; `main` publishes production.
- CORS: the API allows the Pages origin with credentials.

### 2.2 API (Render, Docker)

`rag_backend/Dockerfile` ends with:

```dockerfile
CMD ["sh", "-c", "timeout 210 npx prisma migrate deploy || echo '[startup] prisma migrate deploy did not finish cleanly; starting server anyway (apply pending migrations manually)'; exec node dist/server.js"]
```

- The `timeout 210 … || echo …` wrapper means a slow or failing
  `migrate deploy` **never blocks** the server from starting (NFR-AVAIL.1).
  This was added after a migration hung on lock contention during Render's
  zero-downtime swap and caused a "Port scan timeout".
- Render auto-deploy on `main` sometimes appears to stall; use **Manual
  Deploy → Deploy latest commit**.
- For any non-trivial schema change, apply it by hand **before** merging to
  `main` (§5) so the Render `migrate deploy` is a no-op.

### 2.3 Environment variables (API)

| Var | Purpose |
|---|---|
| `DATABASE_URL` | pooled connection (`:6543`), must include `?pgbouncer=true` (the client also forces it) |
| `DIRECT_URL` | direct connection (`:5432`) for migrations and hand-applied SQL |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | token signing |
| `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` | storage |
| `QDRANT_URL`, `QDRANT_API_KEY` | vector store |
| `PCA_ENABLED`, `PCA_MODEL_PATH` | RAG dimensionality reduction (`rag_backend/models/pca_model.json`, Git LFS) |
| `LLM_API_KEY`, `EMBEDDINGS_*` | AI chat |
| `OCR_*` | invoice OCR provider |
| `SMTP_*` | outbound email |

---

## 3. Local development

```bash
# 1. clone + LFS
git clone <repo> && cd global-erp
git lfs install && git lfs pull        # materialises pca_model.json

# 2. scratch database (never prod)
docker run -d --name hrms-scratch-pg -e POSTGRES_PASSWORD=postgres \
  -p 55432:5432 postgres:17
# point a LOCAL .env at postgresql://postgres:postgres@localhost:55432/postgres

# 3. schema onto the scratch DB
cd rag_backend
npx prisma db push          # migrate deploy is broken from zero; use db push locally

# 4. run
npm run dev                 # API
cd ../Frontend && npm run dev
```

- Two pre-existing local test failures are known and unrelated to new work.
- The Prisma client build guard throws if built during vitest with an unset
  or Supabase `DATABASE_URL` — this is intentional.

---

## 4. Frontend verification gates

Run before every frontend commit:

```bash
cd Frontend
npx tsc -b            # must exit 0
npx vite build        # must print "✓ built"
npx eslint <changed files>   # finding count must not increase
```

- `no-restricted-syntax` bans hex in `className`, `text-[Npx]`,
  `rounded-[…]`, and slate/gray/zinc/neutral/stone ramps in `src/app`.
- `setState`-in-effect and `any` warnings in pre-existing code are "not ours
  to fix" unless the task is about them.

---

## 5. Production schema change procedure

This is the **only** approved way to change the prod database. It exists
because Render's `migrate deploy` can wedge during a deploy.

### 5.1 Author the migration folder

`rag_backend/prisma/migrations/<yyyymmddhhmmss>_<name>/`:

- **`migration.sql`** — additive and guarded only:
  `ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`,
  `DO $$ … $$` blocks for anything conditional. No drops, no type changes,
  every new column nullable or defaulted. Prisma wraps this in a
  transaction.
- **`RLS_apply.sql`** — idempotent policy DDL:
  `DROP POLICY IF EXISTS …; CREATE POLICY …;` and
  `CREATE OR REPLACE FUNCTION` for helpers. Runs as one transaction.
- If you add enum values, split into two folders: one
  `ALTER TYPE … ADD VALUE IF NOT EXISTS` migration, then a separate
  `SET DEFAULT` migration (`ADD VALUE` cannot be used in the same
  transaction that then uses it).

### 5.2 Prove it locally

```bash
# against the scratch DB
psql "$LOCAL_DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f migration.sql
psql "$LOCAL_DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f RLS_apply.sql
cd rag_backend && npx tsx prisma/rls/generate.ts --check   # rule count == table count (83 == 83)
```

### 5.3 Back up production

```bash
pg_dump -Fc "$PROD_DIRECT_URL" -f "globalerp_public_$(date +%Y%m%d_%H%M%S).dump"
# also dump the schema and the rls schema separately for a fast partial restore
```

Store under `globalerp-backups/`.

### 5.4 Apply to production by hand

```bash
psql "$PROD_DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f migration.sql
psql "$PROD_DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f RLS_apply.sql
```

### 5.5 Record the migration so Prisma treats it as applied

```bash
# checksum = git blob SHA-256 of migration.sql with LF endings
CK=$(git show HEAD:rag_backend/prisma/migrations/<folder>/migration.sql | sha256sum | cut -d' ' -f1)

psql "$PROD_DIRECT_URL" -c "INSERT INTO _prisma_migrations
  (id, checksum, migration_name, started_at, finished_at, applied_steps_count)
  VALUES (gen_random_uuid(), '$CK', '<folder>', now(), now(), 1);"
```

### 5.6 Verify

```bash
cd rag_backend && npx prisma migrate status   # -> "Database schema is up to date!"
```

### 5.7 Merge

Merge the branch to `main`. Render's `migrate deploy` on the next deploy is
now a no-op for this migration. If you rebased the branch after recording,
re-check the checksum still matches the git blob.

### 5.8 RLS regeneration checklist (after any `prisma/rls/config.ts` edit)

```bash
cd rag_backend
npx tsx prisma/rls/generate.ts
npx tsx prisma/rls/generate.ts --check     # MUST report rule count == schema table count
git diff prisma/rls/generated/              # review every policy change
```

---

## 6. Backup & restore

- **Scheduled:** Supabase daily automated backups (retention per plan).
- **Before every schema change:** manual `pg_dump -Fc` (§5.3).
- **Restore (full):**
  ```bash
  pg_restore --clean --if-exists -d "$PROD_DIRECT_URL" globalerp_public_<ts>.dump
  ```
- **Restore (one table / the rls schema):** restore from the partial dumps
  taken alongside the full one.
- After a restore, run §5.6 to confirm migration state, then
  `generate.ts --check`.

---

## 7. Git LFS

- `.gitattributes`: `rag_backend/models/*.json filter=lfs diff=lfs merge=lfs -text`
- After clone: `git lfs install && git lfs pull`
- If the working tree has a 133-byte pointer instead of the model:
  `git lfs checkout rag_backend/models/pca_model.json`
- `git push --force` is blocked by the Claude Code classifier — a human runs
  force-pushes.
- After everyone re-clones post-migration: `git gc --prune=now` (backlog).

---

## 8. Incident playbooks

### 8.1 `26000 / prepared statement "sNN" does not exist`

**Cause:** parameterised prepared statement issued on a pooled connection;
the Supabase transaction pooler dropped it between checkouts.
**Fix:** the offending code must use `$executeRawUnsafe` (simple protocol)
or a Prisma model method, not a parameterised `$executeRaw`. Confirm the
connection string has `?pgbouncer=true`.
**Known remaining offenders:** two raw-loop `$executeRaw` calls and a
runtime `ALTER TABLE` in `financeController.ts` (empty-table only, low
urgency).

### 8.2 Render deploy "Port scan timeout"

**Cause:** `prisma migrate deploy` in the start command hung on lock
contention with the still-serving old instance during the zero-downtime
swap.
**Fix:** already mitigated by the `timeout 210 … || echo …; exec node`
wrapper — the server starts regardless. If a migration is genuinely pending,
apply it by hand (§5) and redeploy.

### 8.3 `42P17 infinite recursion detected in policy`

**Cause:** two tables' RLS policies reference each other inline (tasks ↔
task_assignees, calendar_events ↔ attendees, approval_requests ↔
approval_steps).
**Fix:** express the check as a `SECURITY DEFINER` helper in schema `rls`
with a pinned `search_path` that reads the tables directly and never
re-enters RLS. Re-run `generate.ts --check`.

### 8.4 `generate.ts --check` fails (rule count ≠ table count)

**Cause:** a schema table was added without a `config.ts` rule, or vice
versa.
**Fix:** add the missing rule (or remove the stale one) so the counts match
before any deploy that touches RLS. Never deploy with the check red.

### 8.5 A migration was applied by hand but Prisma still shows it pending

**Fix:** the `_prisma_migrations` row is missing or its checksum does not
match the git blob. Recompute per §5.5 (`git show HEAD:<path> | sha256sum`)
and insert / update the row. Re-run `prisma migrate status`.

### 8.6 A user reports "I can't see a project I should"

**Diagnose in order:**
1. Is there a `pmg_project_assignments` row for them on that project? (a
   junior needs one)
2. Are they a head (`is_head()` true) — should see it regardless.
3. Is the project in scope for their design department
   (`pmg_project_department_scope` row)? For Mechanical, is their
   `designSubDiscipline` band in the row's `sub_disciplines`?
4. Is their `pmg_project_access` row `is_active`?
5. Reproduce with their claims set:
   `SELECT set_config('request.jwt.claims', '{...}', true); SELECT rls.project_visible('<pid>');`

### 8.7 AI chat returns nothing / wrong department

**Diagnose:** check the `IngestionJob` reached `COMPLETED`; check the Qdrant
filter is the asker's department; check `PCA_ENABLED` matches how the
documents were ingested (a query embedded without PCA cannot match
PCA-reduced vectors).

---

## 9. Scheduled jobs

| Job | Cadence | Effect | Idempotency |
|---|---|---|---|
| Leave accrual | monthly | credit `hr_leave_balances` from policy rates, apply caps, lapse expired | re-run safe (accrual log keyed) |
| Comp-off expiry | daily | `CREDITED → EXPIRED` past `expiryDate` | date-based, re-run safe |
| Birthday / anniversary bonus | daily | credit the bonus leave, send a notification | `dedupeKey` = `birthday:<year>:<EMPNO>` |
| Deadline notifications | daily | flag drawings whose deadline is near/breached; notify the HOD | `dedupeKey` per drawing per state |
| Grievance SLA check | daily | notify HR on breach | `dedupeKey` per grievance |
| Approval SLA check | daily | flag overdue stages, auto-escalate HR-stage lapses | step-state based |

---

## 10. Release checklist

- [ ] `Frontend`: `tsc -b` green, `vite build` green, eslint count not increased
- [ ] `rag_backend`: `tsc` green, tests (2 known failures only)
- [ ] If schema changed: migration folder authored, proven locally, prod
      backup taken, applied by hand, recorded, `migrate status` green
- [ ] If RLS changed: `generate.ts --check` green, policy diff reviewed
- [ ] RLS isolation smoke test for the touched cluster (`TEST-PLAN.md` §7)
- [ ] Merge to `main`
- [ ] Render Manual Deploy → confirm the service is healthy (`/api/test`)
- [ ] Cloudflare Pages production build succeeded
- [ ] Post-deploy smoke: login, dashboard, one create/edit in the touched module
- [ ] Update `docs/reference/rollout-backlog.md`
