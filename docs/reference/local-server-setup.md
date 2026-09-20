# Running Global-ERP as an always-on local server

This PC (Windows 10 Pro, Intel i3-4130, ASUS H81M-CS, 16GB RAM) hosts the
whole app so people on the LAN can reach it at all times. Setup script:
`scripts/windows/setup-server.ps1`.

## Why native processes instead of Docker

Hardware virtualization (VT-x) is currently **disabled in this PC's BIOS**,
and Hyper-V/WSL2 aren't enabled in Windows. Docker Desktop, Podman, and any
other Windows container runtime all need one of those two backends — there
is no container runtime on Windows that avoids this requirement. Until the
BIOS setting is flipped, Docker/Podman simply cannot start their engine.

Separately: even once that's fixed, this is a 2-core/4-thread CPU from 2013
running as the only box, 24/7. Docker Desktop's WSL2 VM carries constant
RAM/CPU overhead (roughly 1-2GB RAM, plus background CPU) just to exist,
whether or not it's busy. Native Windows processes wrapped as Windows
Services (via NSSM) have effectively zero overhead beyond the app itself,
start automatically on boot, and restart automatically if a service crashes.
That's why the setup script installs everything natively.

### If you want to switch to Docker later

1. Reboot, press **Del** at the ASUS splash screen to enter BIOS/UEFI.
2. Press **F7** for Advanced Mode.
3. Go to **Advanced → CPU Configuration → Intel(R) Virtualization Technology → Enabled**.
4. **F10** to save and exit.
5. In an elevated PowerShell:
   ```
   dism.exe /online /enable-feature /featurename:Microsoft-Windows-Subsystem-Linux /all /norestart
   dism.exe /online /enable-feature /featurename:VirtualMachinePlatform /all /norestart
   ```
6. Reboot again, then open Docker Desktop — it should now start normally.
7. At that point each service's existing `Dockerfile` can be composed together;
   there's no root `docker-compose.yml` yet tying all four services together,
   so one would need to be written.

## Architecture on this box

Only **one port is exposed to the LAN: 5000**. Everything else talks over
loopback (127.0.0.1) and is not reachable from other machines, so it needs
no firewall rule and no hardening beyond what's already there.

| Service | Port | Reachable from | Runs as |
|---|---|---|---|
| rag_backend (Node/Express) — API **and** serves the built Frontend | 5000 | LAN | Windows Service `GlobalERP-Backend` |
| PostgreSQL 17 | 5432 | loopback only | Windows Service (installed by the PostgreSQL installer itself) |
| Qdrant | 6333 | loopback only | Windows Service `GlobalERP-Qdrant` |
| currency_service (Flask) | 5001 | loopback only | Windows Service `GlobalERP-Currency` |

The Frontend is **not** run as a separate `vite dev` process here. It's
built once (`npm run build` → `Frontend/dist`) and served as static files by
`rag_backend` itself (see `FRONTEND_DIST_PATH` in `rag_backend/.env` and the
static-serve block added to `rag_backend/src/app.ts`). One process, one
port, lower memory than running the dev server permanently — worth it on
this CPU. Re-run `npm run build` in `Frontend/` and restart
`GlobalERP-Backend` whenever the frontend changes.

**Not running, and not currently wired into any live route:**
- `gst_service` (FastAPI) — the actual GST-verification feature lives
  entirely in `rag_backend/src/services/gstVerificationService.ts`, which
  calls gst.gov.in directly; nothing imports `gstVerificationController`
  into a route yet, and nothing calls `gst_service`.
- The embedded Python RAG microservice at
  `rag_backend/src/services/rag/rag_service/` — `PYTHON_RAG_SERVICE_URL`
  isn't referenced anywhere in the TypeScript source. The live chat/RAG
  routes talk to Qdrant and OpenRouter directly from Node.

If you want either of those wired in later, that's a code change (add the
route mount / call the service), not just a "start the process" change.

## Database

Local PostgreSQL 17, database `global_erp`, app role `erp_app`. Credentials
are in `rag_backend/.env` (`DATABASE_URL` / `DIRECT_URL`) — same values used
by the setup script when it creates the role. This is **not** the Supabase
instance the original architecture docs (`docs/official/ARCHITECTURE.md`,
`RUNBOOK.md`) describe — those describe a different, cloud-hosted
deployment of the upstream project this was forked from. Schema is applied
with `prisma db push` (not `migrate deploy` — there's no migration history
against a fresh local database).

## Operations

Check status:
```
Get-Service GlobalERP-Backend, GlobalERP-Currency, GlobalERP-Qdrant, postgresql-x64-17
```

Restart a service after a code/config change:
```
Restart-Service GlobalERP-Backend
```

Logs (stdout/stderr redirected by NSSM):
```
Get-Content D:\AI\globalerp\rag_backend\service-out.log -Tail 50 -Wait
Get-Content D:\AI\globalerp\rag_backend\service-err.log -Tail 50 -Wait
```

Stop everything:
```
Stop-Service GlobalERP-Backend, GlobalERP-Currency, GlobalERP-Qdrant
```

Remove a service entirely (e.g. to reconfigure it):
```
D:\AI\globalerp\tools\nssm\nssm.exe remove GlobalERP-Backend confirm
```

## Filling in the remaining secrets

`rag_backend/.env` still has placeholder values for features that need your
own accounts — the core app (login, HR, PMG, tasks, finance, procurement,
export) works without them:

- `OPENROUTER_API_KEY` — needed for the AI chat / RAG features
- `MICROSOFT_TENANT_ID` / `MICROSOFT_CLIENT_ID` / `MICROSOFT_CLIENT_SECRET` — outbound email via Microsoft Graph
- `CLOUDINARY_*` — some image handling
- `R2_*` — Cloudflare R2 file storage (document uploads, drawings)

Everything else (database, JWT secret, Qdrant, currency service, frontend
serving) is already configured for this machine.
