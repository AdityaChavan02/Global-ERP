# Global-ERP

Internal ERP: HRMS, PMG (project management), Finance, Procurement, Export,
and a RAG assistant.

## Layout

| Path | What |
|---|---|
| `rag_backend/` | Node/Express + Prisma API (deploys to Render). Prisma schema, migrations and RLS policies under `rag_backend/prisma/`. |
| `Frontend/` | React + Vite + Tailwind SPA (deploys to Cloudflare Pages). `Frontend/functions/api/[[catchall]].ts` proxies `/api/*` to the backend. |
| `currency_service/` | Currency conversion microservice. |
| `gst_service/` | GST verification microservice. |
| `docs/` | Design notes, feature guides, deployment docs. |
| `docker-compose.yml` | Local full-stack (backend, frontend, db, qdrant, services). |

## Row-Level Security

Postgres RLS is enabled on every table. Policies are generated from
`rag_backend/prisma/rls/config.ts` (`npx ts-node prisma/rls/generate.ts`)
into `rag_backend/prisma/rls/generated/`. Enforcement for a request runs
through `req.db` (the RLS-bound Prisma client) and is active only when
`RLS_DATABASE_URL` (the least-privilege `erp_app` pooler URL) is set;
otherwise `req.db` transparently uses the default connection. See
`docs/RBAC-implementation-plan.md`.

## Local development

```bash
docker compose up          # full stack
# or, backend only:
cd rag_backend && npm install && npm run dev
# frontend:
cd Frontend && npm install && npm run dev
```

Copy `rag_backend/.env.example` to `rag_backend/.env` and fill it in.
`.env` files are not committed.
