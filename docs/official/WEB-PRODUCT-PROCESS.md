# Turning GlobalERP into a web product — the process (written 2026-11-14)

This is the working process for moving from "a server PC in the factory" to "an online product that the web portal, a Tauri desktop app and a mobile app all use". It follows the governing plan (`MASTER-IMPLEMENTATION-PLAN.md` §2.1, §2.3a, §2.16, §2.17, §2.18) and the compliance register (`COMPLIANCE-REGISTER.md`). It is a sequence of phases; do them in order. Each phase ends with something you can check.

## The target in one picture

```
 Factory LAN                         Online (India region)                         Clients
 ┌──────────────┐   HTTPS push   ┌───────────────────────────────────┐   ┌─────────────────────┐
 │ eSSL device  │ ─────────────▶ │ Reverse proxy (TLS)               │ ◀─│ Web portal (browser)│
 │ + Site Agent │   (signed)     │   ├─ rag-backend (API + jobs)     │ ◀─│ Tauri 2 desktop app │
 └──────────────┘                │   ├─ frontend (static files)      │ ◀─│ Mobile app          │
                                 │   ├─ Postgres (one database)      │   └─────────────────────┘
                                 │   └─ file storage (documents)     │
                                 └───────────────────────────────────┘
```
One database online. Every client is a window onto it. Nothing important lives only on a laptop or the factory PC.

## Phase 0 — Decisions (owner), before any work
1. **Where it runs.** Recommended: one India-region VPS or cloud VM running the same Docker Compose stack as today (the plan's default, §2.1). Not Firebase Functions: the app needs Postgres and long-running jobs (poller, payslip refresh, reminders). Name the provider and region.
2. **Domain and name**, for example `app.<company>.in`.
3. **Who counts as a tenant.** For now, the factory is tenant #1 (plan §0.4). Multi-tenant isolation (plan §2.3a) must be finished before a second company is on the same database.
4. **Data residency.** Keep database, files and backups in India (compliance R9).
5. **Lawyer.** Needed before the first outside customer, not before the factory moves online (plan start-here table).

## Phase 1 — Make the product safe to put on the internet (blocking)
From the compliance register §5 and the plan §2.16. Do not skip; none of these matter on a private LAN and all of them matter online.
- Rotate every secret that was ever committed; remove `.env*` files from git history for new clones; keep secrets only on the server.
- `NODE_ENV=production`, HTTPS everywhere, `secure` cookies, pinned CORS origin (the real domain), security headers, rate limits.
- Login protection: throttle login and password reset, lock-out, no emailed plaintext passwords (first login forces a new password; already built), session revocation on exit or password change, MFA for HR, admin and payroll roles.
- Backend connects as a least-privilege database role (`erp_app`), not `postgres`. Turn on row-level security and `organizationId` isolation before a second tenant.
- Deny-by-default API: every route needs login unless on an explicit public list (candidate form links). Close the ~60 unauthenticated handlers listed in the register.
- Files: authenticated download route instead of a public `/storage` folder; virus scan on upload.
- Logs: structured, 1 year retention (180 days inside India), no personal data in logs.
- Dependency audit (`npm audit`), licence scan; replace PyMuPDF (AGPL).
Exit check: an external scan finds no unauthenticated data route; a restore drill works (Phase 3).

## Phase 2 — Stand up the server
1. Provision the VM (4 vCPU, 8 GB RAM, 100 GB disk is enough to start). Firewall: only 80/443 (and SSH from your IP).
2. Install Docker; clone the repository; create `.env` on the server only.
3. Put a reverse proxy (Caddy or nginx) in front: automatic TLS, serves the built frontend as static files, forwards `/api` to the backend. Stop using the Vite development server.
4. Run Compose in production mode; the database volume on its own disk.
5. Fix the migration state (the failed migration row, P3009) so `prisma migrate deploy` runs cleanly on deploys.
6. Smoke test: sign in, open every sidebar page, download a payslip, run the unit tests against a scratch copy.
Exit check: the portal opens on the domain over HTTPS, health endpoint green.

## Phase 3 — Data, backups, recovery
1. Move the data: `pg_dump` from the factory PC, restore on the server, copy the uploaded documents. Do it once for a trial, then again for the real cutover.
2. Nightly database dump and file copy to a second disk and an off-site bucket in India; keep 30 days.
3. Monthly restore drill into a scratch database with the result written down (plan §2.16: RPO 15 minutes, RTO 4 hours; start with nightly and tighten later with WAL archiving).
4. Monitoring and alerts: uptime check, disk space, backend errors, failed backups, poller lag.

## Phase 4 — Keep the factory attendance flowing: the Site Agent
The eSSL device is only reachable on the factory LAN, so the online server cannot pull it. Today's poller lives in the backend. Online, split it:
1. A small **Site Agent** (a service on any always-on PC at the factory) connects to the device (192.168.1.201:4370), pulls punches, and sends them to the online API over HTTPS with a signed token. It queues punches locally if the internet is down and replays them in order.
2. The online backend receives them at a device-ingest endpoint (the batch ingest already exists), maps device codes to employees, folds punches into attendance, runs penalties and payslip refresh as today.
3. Health: the agent reports "last punch seen" so HR sees when the factory stopped reporting (the poller silently stopped on 11 Nov; this prevents a repeat).
4. Keep the factory PC running the old stack in parallel for two weeks as a fallback.
Exit check: a punch on the device appears online within a minute; unplug the internet for an hour, replug, and the punches arrive in order.

## Phase 5 — Clients
**Web portal (first).** It is the existing React app served from the domain. Make it an installable PWA (manifest, icons), responsive for phones. Test sign-in, session timeout, and every role (Employee, Department head, HR, Senior management).

**Desktop app (Tauri 2).** A thin shell around the same web app: it loads the online URL, adds a tray icon, native notifications for reminders and approvals, auto-update, and remembers the window. Because all logic is online, there is nothing to sync. Signing certificates are needed for Windows. Do this after Phase 2 is stable, not before.

**Mobile app.** Start as the PWA (installable). A native app (React Native or Capacitor around the same web app) is only needed for push notifications on iOS, background location, or camera control. Features for people working outside:
- **Punch from the phone** with location and an optional selfie. Compliance R3 applies in full: off by default per customer; a legal-basis checklist; a non-biometric alternative with identical pay consequences; written consent per person; store the selfie as a plain photo with a retention period, never a face template; no emotion or categorisation analysis (R2). Location only at the moment of punching, never tracking in the background.
- Geofence: accept a punch inside an allowed radius of a site, or flag it for a department head to confirm.
- Mark the source on every record (device, phone, manual) so HR can see how a day was recorded.
Exit check per client: sign in as each role and confirm the menu and data match "who sees what" (Access & Roles page).

## Phase 6 — Cutover
1. Freeze: announce a time; stop new changes on the factory PC.
2. Final dump and restore online; point the Site Agent at the online API; switch the domain.
3. Verify with HR: attendance for today, payslips open, a leave request end to end, a correction raised by a department head and approved by HR.
4. Keep the old stack read-only for two weeks, then archive it.
5. Rollback (within the first day): switch the agent and domain back, restore the pre-cutover dump.

## Phase 7 — After launch
- Release process: build in CI, run unit tests, deploy by pulling the tagged commit on the server, run migrations, health check, auto-roll back on failure.
- Privacy pack before outside customers: privacy notice, consent receipts, "My data" page, retention and deletion jobs, data-processing agreement, breach runbook (register R5, R6, R8, R16).
- Multi-tenant work (plan §2.3a, §2.17): real isolation, tenant provisioning, billing, offboarding export. This is what turns the factory deployment into a product others can buy.

## Rough order and effort (one developer)
| Phase | What | Rough time |
|---|---|---|
| 1 | Safe to expose | 2 weeks |
| 2 | Server and proxy | 3 days |
| 3 | Data move, backups, drill | 4 days |
| 4 | Site Agent | 1 week |
| 5a | PWA / web polish | 1 week |
| 5b | Tauri desktop | 1 week |
| 5c | Mobile punch with location and selfie (with consent flow) | 3 weeks |
| 6 | Cutover | 2 days plus two weeks in parallel |
| 7 | Privacy pack, tenant isolation | ongoing |

## What to do on the laptop first
1. Clone, copy `.env` yourself, run `docker compose up` locally (see `CONTINUE-ON-LAPTOP.md`).
2. Do Phase 1 items in the codebase (production profile, throttling, deny-by-default) in small commits, each with a test.
3. Write the Site Agent as a separate small Node service in the repo (`site-agent/`), test it against a recorded device log.
4. Only then order the VPS.
