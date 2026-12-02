# Moving development to another PC

The attendance collection (punch agent) **stays on the office PC**. The new PC is for development only.

## What the folder carries

| What | Where (inside `globalerp`) | In GitHub? |
|---|---|---|
| Code, history, documents | everything else | yes |
| Local settings and keys | `.env`, `.env.cloud`, `.env.prod`, `rag_backend/.env`, `Frontend/.env` | no |
| Local database (live files) | `data/postgres`, uploaded files in `data/storage` | no |
| Database copies (newest date folder) | `handover/2026-11-30/local-database.dump` and `online-database.dump` | no |
| Names of the cloud server's settings | `handover/2026-11-30/cloud-run-service.json` | no |

The secret values the online server uses (`FIELD_KEY`, `JWT_SECRET`, `PHONE_PUNCH_KEY`, ...) are in `.env.cloud`.
**Without `FIELD_KEY` the identity numbers and files cannot be read.** Keep one offline copy.

**This folder holds real salary and identity data and every key.** Keep the drive with you, turn on BitLocker for it, and
never upload the folder anywhere.

Not carried (sign in again on the new PC): Google Cloud, Firebase and GitHub sign-ins. The list of accounts is in `handover/ACCOUNTS.md`.
To move the attendance poller to a third PC later: `deploy/punch-agent/MOVE-TO-ANOTHER-PC.md`.

## 1. Install on the new PC

Docker Desktop, Git, Node.js 22, Google Cloud CLI, Firebase CLI (`npm install -g firebase-tools`).

## 2. Put the folder in place

Copy `F:\AI\globalerp` to `D:\AI\globalerp` (the same path keeps every command below valid).

## 3. Switch off what only the office PC should do

Open `D:\AI\globalerp\.env` and add or change these two lines:

```
DISABLE_DEVICE_POLLER=true
RESEND_API_KEY=
```

The first stops this copy reading the attendance devices; the second stops it sending real email.
**Do not** run anything in `deploy\punch-agent`, and do not create its scheduled task.

## 4. Start it

```powershell
cd D:\AI\globalerp
```

```powershell
docker compose up -d --build
```

Open http://localhost:5173. The first build takes several minutes.

## 5. Only if the database does not start or looks empty

This replaces the local copy with the saved one. It does not touch the online database.

```powershell
docker compose stop
```

```powershell
Rename-Item data\postgres postgres-old
```

```powershell
docker compose up -d postgres
```

Wait a minute, then:

```powershell
docker cp handover\2026-11-30\local-database.dump globalerp-postgres-1:/tmp/db.dump
```

```powershell
docker exec globalerp-postgres-1 pg_restore -U postgres -d global_erp --clean --if-exists --no-owner --no-privileges /tmp/db.dump
```

```powershell
docker compose up -d
```

Some "already exists" messages are normal. Use `online-database.dump` instead if you want the online data as of that day.

## 6. Connect to Google, Firebase and GitHub

```powershell
gcloud auth login
```

```powershell
gcloud config set project clusterhr-663a3
```

```powershell
firebase login
```

```powershell
git -C D:\AI\globalerp pull
```

GitHub asks you to sign in the first time. The Supabase database is reached through `DIRECT_URL` in `.env.cloud`.

## 7. Publishing a change online

Run the tests first; publish only if they pass (`bash` is the Git Bash that comes with Git).

```powershell
bash scripts/security-test.sh
```

Server:

```powershell
gcloud run deploy clusterhr-api --project clusterhr-663a3 --region asia-south1 --source rag_backend --quiet
```

After the server answers, remove the older builds (they cost storage):

```powershell
powershell -ExecutionPolicy Bypass -File deploycloudclean-images.ps1
```

Website:

```powershell
docker exec globalerp-frontend-1 sh -c "cd /app && VITE_MAIN_HOST=hr.enggclusterpune.com npx vite build --outDir /tmp/site --emptyOutDir"
```

```powershell
Remove-Item -Recurse -Force Frontend\dist; docker cp globalerp-frontend-1:/tmp/site Frontend\dist
```

```powershell
firebase deploy --only hosting --project clusterhr-663a3
```

A change to the database (a new folder in `rag_backend/prisma/migrations`) must be applied to the local and the online
database **before** the server is published. The statements are written to be safe to run twice.

## Keep in mind

- Publish from one PC at a time, and `git pull` before you start: otherwise one PC overwrites the other's changes.
- The office PC keeps sending punches to the online app whatever you do on the new PC.
- Storage rules in Google (two build images kept, uploaded source deleted after 7 days) are already set; see `deploy/cloud/6-storage-rules.sh`.

## Copying to the drive

On the office PC, with the drive plugged in:

```powershell
powershell -ExecutionPolicy Bypass -File D:\AI\globalerp\deploy\copy-to-drive.ps1
```
