# Putting ClusterHR online: Firebase and Supabase (Mumbai)

Follows `FIREBASE-SUPABASE-DEPLOYMENT-PLAN.md`. Server on Cloud Run (not Cloud Functions: the server runs as it is), website on Firebase Hosting, database on Supabase, files in a Firebase Storage bucket, all in India.

## You do these once

1. **Supabase:** check the project region says **South Asia (Mumbai)**. It cannot be changed later: if it differs, make a new project.
2. **Supabase:** Project Settings → Data API → switch it **off**.
3. **Firebase:** plan is Blaze; the Storage bucket's location is **asia-south1**.
4. **Google Cloud → Billing → Budgets:** alerts at INR 200, 500 and 1,000 (Blaze has no hard limit).
5. Install on this PC: **Google Cloud CLI** and **Firebase CLI**. Then sign in yourself:
   ```powershell
   gcloud auth login
   ```
   ```powershell
   firebase login
   ```
6. Copy `deploy\cloud\cloud.env.example` to `.env.cloud` in the project folder and fill it there. Never paste these values into chat.

## Then, in this order

| Step | Command | What it does |
|---|---|---|
| 1 | `powershell -ExecutionPolicy Bypass -File deploy\cloud\1-secrets.ps1 -ReuseLocalFieldKey` | Turns on services, makes keys, stores secrets, closes the bucket to the public |
| 2 | `bash deploy/cloud/2-database.sh structure` (or `with-data`) | Creates the database |
| 3 | `powershell -ExecutionPolicy Bypass -File deploy\cloud\3-server.ps1` | Builds and starts the server |
| 4 | `powershell -ExecutionPolicy Bypass -File deploy\cloud\4-website.ps1` | Publishes the website |
| 5 | `powershell -ExecutionPolicy Bypass -File deploy\cloud\5-jobs.ps1` | Scheduled jobs |

Leave out `-ReuseLocalFieldKey` only if no data from this PC will ever be copied up.

## Check after deploying

- `/api/health` answers `ok` on the website address.
- Sign in, reload, sign out; a payslip, an upload and a download work.
- `POST <server>/internal/whoami` with the `x-jobs-key` header shows your own public address; if not, adjust `TRUST_PROXY_HOPS`.
- Supabase's public key reads nothing.
- A file uploaded online appears in the bucket and is unreadable there (it is encrypted).

## Not proven until run

The Cloud Run bucket mount, the single-cookie sign-in through Firebase Hosting, the proxy count and the scheduled jobs have not run against your accounts yet.

## Attendance

If the terminal offers "Cloud server / ADMS" over HTTPS, point it at the server's `/iclock/cdata` with the key. Otherwise run the punch agent on an office PC (`punch-agent.env.example`) and switch the old poller off at the same moment.

## Before real data goes up

Company approval in writing, the lawyer's review (compliance register; biometrics; Resend is outside India), the guessable passwords replaced, and a tested restore.
