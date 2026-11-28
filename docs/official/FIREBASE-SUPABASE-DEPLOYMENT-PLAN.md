# Firebase + Supabase Mumbai: deployment plan and implementation brief (written 2026-11-28)

**This is the current plan.** It replaces the hosting choice in `OFFICE-PC-HOSTING-PLAN.md` and in
`WEB-PRODUCT-PROCESS.md` (which advised against Firebase). Based on `main` at `bb905d3a`.
Items marked **VERIFY** were not confirmed against an official source or the running code. Check them before relying on them.
Legal points are research notes, not legal advice.

## 1. What we are building

The HRMS for **one company** (about 100 users now, up to about 400), not sold to others for now.

- Used from office computers and from phones outside; the website behaves like an app on phones (no app-store app).
- All roles (employee, department head, HR, finance, senior management) work on phones.
- Phone punch with location and face match for people working outside.
- Data stays in India. Secure. Lowest possible cost. As little server care as possible.
- Attendance keeps coming from the office eSSL device.

## 2. Target design

```
Phone / laptop -> hr.enggcluster.com -> Firebase Hosting (frontend)
                                           | rewrite /api/** (and /storage/**)
                                           v
                                   Cloud Run, asia-south1 (backend, max 1 instance)
                                      |                     |
                     Supabase Postgres (ap-south-1)   Firebase Storage bucket (asia-south1)

Office: eSSL device <- punch agent on an office PC -> HTTPS -> Cloud Run /iclock/cdata
Office PC also: nightly encrypted backup of the database and files
```

| Part | Choice | Why |
|---|---|---|
| Frontend | Firebase Hosting, custom domain `hr.enggcluster.com` | Records added at BigRock; DNS does not move |
| Backend | **Cloud Run** (same Blaze billing as Functions) | Runs the existing container; Cloud Functions would need more rework |
| Database | Supabase Free, **South Asia (Mumbai)** | PostgreSQL, in India, no cost. Region cannot be changed later |
| Files | Firebase Storage, Mumbai bucket | In India. **No free allowance in Mumbai** |
| Attendance | Small punch agent (section 8) | Cloud cannot reach the office network |
| DNS / domain | BigRock, unchanged | No new domain |

**Keep it simple: run Cloud Run with `max-instances=1`.** The code keeps rate limits, the phone-punch one-time
values and access caches in memory; one instance keeps them correct without new infrastructure. A load test limited to
2 cores served 400 active users (95% of screens under 0.4 s, no errors) on the older `test` code. **VERIFY** on `main`.

## 3. Options considered and rejected

| Option | Why not |
|---|---|
| Database on the office PC, backend in the cloud | Every query crosses the internet; database exposed; office outage still stops the app |
| Everything on the office PC | Rejected by the owner; PC is also used daily |
| One India VPS (BigRock NVMe 4 about INR 4,517 first year, renews about INR 12,022) | Simplest fallback if Firebase work is too slow. Keep as plan B |
| Neon | No India region (Singapore) |
| Appwrite | No India region yet |
| Nhost | India region not stated |
| Firestore, D1, Oracle Database | Would need a rewrite (about 1,000 database calls in 139 files) |
| Cloud SQL (about INR 1,000 to 3,060 a month) | Later option if Supabase Free is outgrown |
| Supabase Pro (USD 25 a month) | Not needed yet; gives automatic backups and 8 GB |
| Tailscale Funnel | Free plan is non-commercial only |

## 4. Costs (estimates, 2026-11)

| Item | Expected |
|---|---|
| Cloud Run | Likely INR 0 within the free tier. Google lists Mumbai as Tier 1 for Cloud Run; the Firebase Functions page lists it as Tier 2. **VERIFY** in Billing reports |
| Free tier seen | 2M requests, 400K GB-seconds, 200K CPU-seconds, 5 GB outbound a month (Firebase pricing page, no region limit stated) |
| Hosting | Free up to 10 GB stored, 360 MB a day transfer |
| Storage (Mumbai) | About INR 2 to 3 per GB a month (**VERIFY**), no free amount |
| Artifact Registry | 500 MB free; the current image is several GB, so slim it |
| Supabase Free | INR 0: 500 MB database, pauses after a week idle, **no backups** |
| Warm instance (only if cold starts annoy) | About INR 1,600 a month extra |

Blaze has **no hard spending cap**. Set budget alerts (INR 200, 500, 1,000) and `max-instances=1`.

## 5. Database

Measured on a copy of real data (2026-11): total 390 MB, of which `audit_logs` 339 MB. Everything else about 40 MB
across 150 tables (device punches 24 MB, attendance days 7 MB).

**Fix before migrating (blocking).** `biometricAttendance.service.ts` (`foldEmployeeDay`) writes an audit row on every
re-fold: 514,033 "updated" rows for 19,808 attendance records (about 130 MB a month). Free tier would fill within a month.
1. Log only when a value actually changed (compare with the existing record) or on create.
2. Export the old rows to a compressed, encrypted file and keep it (retention rules), **then** remove the repeats from
   the database and `VACUUM FULL`. Ask the owner before deleting. The whole table gzips to about 38 MB.

Expected growth after the fix: about 50 MB a year at 100 users, 200 to 250 MB a year at 400. Add a warning at 350 MB.
Then move to Cloud SQL or Supabase Pro.

**Moving the data**
- The migration history cannot build an empty database. **Restore a dump** of the live data (`--schema=public
  --no-owner --no-privileges`), enable the `vector` extension first, apply newer migrations by hand (including
  `20261205000000_phone_punch` if not already there).
- Use Supabase's **pooler** connection strings (direct connections may be IPv6 only, which Cloud Run cannot reach. **VERIFY**):
  transaction mode with `pgbouncer=true&connection_limit=5` for `DATABASE_URL`, session mode for `DIRECT_URL`.
- Create the least-privilege role and set `RLS_DATABASE_URL`; test that row-level security still works through the pooler.
- **Critical: Supabase exposes the `public` schema through its own web API.** Turn the Data API off, and revoke all rights
  from the `anon` and `authenticated` roles. Check that a request with the public key returns nothing. Never put any
  Supabase key in the frontend.
- First trial with masked data. Real data only after section 6 is done and a restore has been tested.

**Keeping it awake.** Daily use is enough. As a backstop, a free uptime monitor calls `/api/health` (it runs a database
query) every few minutes; it also alerts when the app is down.

## 6. Security rules (all blocking before real data)

### Secrets and settings
- No secrets in git. `docker-compose.yml` still contains literal credentials; treat them as public, never reuse them.
- All secrets in **Google Secret Manager**: database URLs, `JWT_SECRET`, `PHONE_PUNCH_KEY`, the field-encryption key,
  `ESSL_ADMS_KEY`, mail key. Each long, random and different.
- `NODE_ENV=production`, `TZ=Asia/Kolkata`, `CORS_ORIGINS=https://hr.enggcluster.com`.
- `config/startupChecks.ts` already refuses unsafe production settings. Add: refuse without `ESSL_ADMS_KEY` and the field key.
- Delete the old reference `.env` files listed in `SECURITY-REVIEW-2026-11.md`.

### Sign-in and access
- Replace every shared or test password; force a new password at first sign-in; no shared logins for HR or finance.
- Extra sign-in step (OTP or authenticator) for HR, finance, admin and senior management.
- Keep the access rules: only finance sees payroll, CTC and settlements; Access & Roles is managed by the finance head.
- Sign-in limit: 10 tries per 15 minutes per address and account. After moving behind Hosting and Cloud Run, check that
  `trust proxy` yields the **real client address**, or the limit will apply to everyone together or be bypassable.
- API limit is 900 a minute per signed-in person (already on `main`).

### Encryption
- In transit: HTTPS everywhere (Hosting and Cloud Run give it); database connections with TLS required.
- At rest: provided by Supabase and Google.
- **Field encryption (not built):** Aadhaar, PAN, bank account numbers (and passport) are stored as plain text today.
  Encrypt with AES-256-GCM (same pattern as `phonePunch.service.ts`) with a separate key; migrate existing rows; keep
  masked display. Check exports, payslips and searches still work. Losing the key loses the data: keep an offline copy.
- Face templates: already stored encrypted by `main`; photos are never sent or stored.
- Backups: encrypted before they leave the machine.

### Application
- No route without sign-in except an explicit public list (health, login, public candidate token pages, device endpoint
  with its key). Audit this against the compliance register's list of open handlers.
- Files: private bucket, no public URLs; serve only through signed-in, permission-checked backend routes.
- Keep security headers; move the Content-Security-Policy and `Permissions-Policy: camera=(self), geolocation=(self)`
  from `deploy/Caddyfile` into `firebase.json` hosting headers.
- The device paths (`/iclock/*`) are public on Cloud Run (Caddy blocked them before): **require the key**, and do not
  rewrite them through Hosting. Keep `ESSL_ADMS_AUTOREGISTER` off.
- Do not enable outside AI (`ALLOW_EXTERNAL_AI` stays off).
- `npm audit` and a licence check, including the face models in `Frontend/public/models` (**VERIFY** business use is allowed).
- Remove unused non-HR code and the Python packages from the production image if HR does not need them.

### Operations
- Backups: nightly `pg_dump` plus files, encrypted, to the office PC **and** a Mumbai bucket; keep 30 days; restore test
  monthly and written down. Adapt `deploy/backup.sh`.
- Logs: Cloud Logging bucket in `asia-south1` with at least 180 days' retention (default is shorter); no personal data in logs.
- Uptime monitor, budget alerts, database size warning.
- Google and Supabase accounts in the **company's** name, with two-step sign-in and a second administrator.
- Written incident steps (section 7 clocks).

## 7. Compliance (India)

Read `COMPLIANCE-REGISTER.md` before touching personal data, biometrics or sign-in.

| Topic | Rule |
|---|---|
| Data location | Company requires India. No general legal rule for HR data found, but keep database, files, logs and backups in India |
| Company accounts | Electronic books need a **daily backup on servers in India**; treat payroll as covered (**VERIFY**) |
| Sensitive data | Until 13 May 2027 the IT (SPDI) Rules 2011 treat financial, health and biometric data as sensitive: written consent, reasonable security (**VERIFY**) |
| DPDP | Core duties from **13 May 2027**: notice, rights, retention, 72-hour breach report to the Board |
| CERT-In | Report incidents within **6 hours**; logs kept 180 days in India |
| Retention | Payroll, attendance, statutory registers: 8 years after the financial year; do not delete audit trails outright |
| Aadhaar | Collect only if truly needed; stricter rules apply; lawyer to confirm |
| Biometric punch (R3) | Off by default; legal checklist; written consent per person; refusal without penalty; non-camera alternative with identical pay effect; encrypted template only, no photos; deleted on exit or withdrawal; location only at the moment of punching; no emotion or categorisation analysis |
| Processors | Privacy notice lists Google, Supabase and the mail provider. **Resend (payslip email) is outside India**: switch to an India-region sender or keep payslips in-app |
| Paperwork | Company's written approval of this design; data processing terms with Google and Supabase; privacy notice and consent records; grievance contact; **lawyer review before phone punch is switched on** |

Hosting with Google or Supabase does not move the legal duty: the company stays responsible.
Location can be faked and face matching can be fooled: deterrents, not proof.

## 8. Punch agent (build this)

First check whether the device can push by itself (menu "Cloud server" / "ADMS", over HTTPS). If it can, point it at the
Cloud Run `/iclock/cdata` address with the key and **no agent is needed**. Otherwise:

**Reuse what exists.** The TCP client is `ZKTecoTcpClient` in `services/zktecoPoller.service.ts`; the cloud already
accepts device pushes at `POST /iclock/cdata` and ignores duplicates. No new backend endpoint, no new package.

- Move `ZKTecoTcpClient` (and `normalizeCode`) into a file with no database import, e.g. `services/zktecoClient.ts`.
- New script `rag_backend/src/agent/punchAgent.ts`, built with the backend, run on the office PC with Node.
- Settings: `DEVICE_IP`, `DEVICE_PORT` (4370), `DEVICE_COMM_KEY`, `DEVICE_SERIAL`, `API_URL`, `ESSL_ADMS_KEY`,
  `INTERVAL_SEC` (60), `STATE_FILE`, `START_FROM` (so years of history are not re-sent).
- Each cycle: connect; **stop if the device serial differs** from `DEVICE_SERIAL`; read logs; take punches after the last
  acknowledged time minus one day (overlap is safe); disconnect.
- Send as text, one line per punch: `code<TAB>YYYY-MM-DD HH:mm:ss<TAB>status<TAB>verify`, in **India local time**, to
  `POST {API_URL}/iclock/cdata?SN={serial}&table=ATTLOG` with header `X-ADMS-Key`. Send in batches (e.g. 500).
- Success only if the answer starts with `OK: ` (a wrong key answers plain `OK`, which is **not** success). Only then move
  the saved time. The device keeps its own log, so no separate queue is needed.
- Send an empty batch when there is nothing new, so "last seen" stays current and the existing device health job can alert.
- Log failures; never crash the loop; retry with a pause. Start automatically (Windows Task Scheduler or a service; systemd on Linux).
- Cloud side: `TZ=Asia/Kolkata`; switch off the in-server TCP poller (setting such as `DISABLE_DEVICE_POLLER=1`);
  the device row must exist with that serial and be active.
- **Only one system may pull or receive from the device**: switch the old poller off at cutover.
- Test: unit test the line format and the success check; end-to-end with a copy database: send twice (no duplicates),
  wrong key (not advanced), internet off then on (all punches arrive).

## 9. Other code changes

| # | Change | Notes |
|---|---|---|
| 1 | Audit noise fix (section 5) | Do first |
| 2 | Field encryption | Section 6 |
| 3 | Files to Firebase Storage | `config/supabase-storage.ts`, `config/assetStorage.ts`, `/storage` routes write to local disk, which Cloud Run loses on restart. Keep one storage module; migrate existing files. Shrink employee photos and move them out of the database |
| 4 | Sign-in cookies | Firebase Hosting forwards only a cookie named `__session` to Cloud Run (**VERIFY**). Today: `access_token` and `refresh_token` (`authController.ts`, `authMiddleware.ts`, `security.ts`). Carry both inside `__session`, keep HttpOnly, Secure, SameSite |
| 5 | Scheduled jobs | Timers and cron in `server.ts` do not run reliably on a scaled-to-zero instance. Add a protected "run due jobs" endpoint called by Cloud Scheduler (hourly and daily); jobs must be safe to run twice. Include reminder worker, device health, leave accrual and year end, phone template cleanup, HR follow-up, celebrations, statutory checks |
| 6 | Container | Remove Python and unused tools, multi-stage build, run as non-root, listen on `PORT`. Do **not** run `prisma migrate deploy` at start (it is blocked by an old failed row) |
| 7 | Hosting config | `firebase.json`: SPA fallback, rewrites `/api/**` and `/storage/**` to Cloud Run in `asia-south1`, headers from the Caddyfile, long cache for assets, none for `index.html` and `sw.js` |
| 8 | Startup checks | New required settings; keep refusing unsafe values |

Estimate: two to three weeks.

## 10. Order of work, with checks

| Step | Work | Done when |
|---|---|---|
| 0 | New branch from `main`. Run tests and note the current state | Baseline recorded |
| 1 | Audit noise fix; archive old rows after owner's yes | Re-folding an unchanged day adds no audit row; database under 100 MB |
| 2 | Security fixes and field encryption | Sensitive columns unreadable in a dump; no open routes |
| 3 | **Owner:** create Supabase project (Mumbai), Firebase Mumbai bucket, budget alerts; enter all secrets personally | Secrets in Secret Manager |
| 4 | Restore masked data to Supabase; lock down the Data API | Public key reads nothing; RLS tests pass |
| 5 | Storage, cookies, jobs, container, hosting config | Works on the default Firebase address with masked data |
| 6 | Speed and load test on the cloud trial (including first load after idle) | Screens acceptable; results written down |
| 7 | Punch agent (or device push) | Punch appears online within a minute; survives an internet cut |
| 8 | Backups and restore drill | A restore into a fresh database succeeds |
| 9 | Add `hr.enggcluster.com` records at BigRock | HTTPS on the domain |
| 10 | Cutover: freeze, fresh dump, restore, switch device, force password change | HR verifies attendance, payslip, leave end to end |
| 11 | Two weeks parallel; keep the old system read only | No open faults |
| 12 | Phone punch on, only after lawyer approval and consent wording | Consent recorded; alternative method works |

Rollback during the first days: point staff back to the old system, re-enable its poller, disable the agent.

## 11. What the owner must do or decide

- Written company approval: cloud hosting in India with Google and Supabase.
- Create the accounts in the company's name; choose Mumbai everywhere; never paste keys into chat or git.
- Approve archiving and removing the repeat audit rows.
- eSSL device model, and whether it has cloud push.
- Which office PC runs the agent and backups.
- Mail provider (India region) or payslips in-app only.
- Lawyer review (consent, privacy notice, biometrics, accounts backup).
- Business decisions still open in `OPEN-DECISIONS-AND-NEXT-STEPS-2026-11-25.md`.
- Confirm that no other session is changing `main` while this work runs.

## 12. Limits to accept

- No uptime promise on free tiers; free terms can change.
- Office internet is needed for office staff; if it fails, outside users still work, and punches arrive later.
- First screen after a quiet spell may take several seconds.
- You (the maintainer) respond to failures.

## Prompt to paste when implementing

> Read `CLAUDE.md`, then `docs/official/FIREBASE-SUPABASE-DEPLOYMENT-PLAN.md` and `docs/official/COMPLIANCE-REGISTER.md`
> in full. We are on branch `plan/firebase-supabase`, created from `main`. Implement section 10 in order, including the
> punch agent in section 8. Verify every item marked VERIFY before relying on it. Use masked data until section 6 is done.
> Never print or commit secrets. Ask me before deleting data, changing the attendance device, or creating anything that
> can bill money. Test each step and tell me honestly what was not verified.
