# Continuation prompt

Paste everything below the line into a new chat opened in the `globalerp` folder.

---

You are continuing work on **ClusterHR**, an HR product (repository `AdityaChavan02/Global-ERP`, branch `main`) used by my
father's company. Online: https://hr.enggclusterpune.com (Firebase Hosting + Cloud Run `clusterhr-api`, asia-south1,
project `clusterhr-663a3`, database Supabase). Local: Docker Compose, http://localhost:5173.

## Read first
1. `CLAUDE.md` and follow it: read `docs/official/MASTER-IMPLEMENTATION-PLAN.md` before architecture or scope work, and
   `docs/official/COMPLIANCE-REGISTER.md` before touching personal data, biometrics, sign-in or libraries.
2. `docs/NEW-DEV-PC.md` (setup, tests, publishing). `CHANGELOG.md` (what changed, newest first).

## How I want you to work
- Simple, plain words. Do the task, verify it, say honestly what was and was not checked. Keep answers short.
- Deep inside, simple outside: no extra steps or settings for the user; no explanatory text on screens.
- Every screen must fit a phone with no sideways scrolling or zooming, and look like one product.
- Libraries only with MIT, Apache-2.0 or BSD licences. No paid services without asking. Keep Google costs near zero.
- Publish online only after `bash scripts/security-test.sh` passes with 0 failures, then commit and push when I ask.

## Do not change without asking me
- Phone punch accepts any location; selfie + place are kept encrypted; only HR and finance see them; pictures go after 90 days.
- Once a face is set up, only HR can clear it (switch the person off and on).
- Only the finance rules owner (policy `access.configurer_empno`, Dipali) changes company rules and access.
- Online sign-in is mobile number + 6-digit PIN only (`PIN_ONLY=true` on Cloud Run). Staff start with 112026; sensitive
  logins get their own starting PIN (`deploy/cloud/starting-pins.ps1` or Reset PIN on Access and Roles). 5 wrong tries
  pause 15 minutes, 15 stop until reset. The passkey is offered to finance, HR, admin, management and can be skipped.
- Penalties are worked out for whole months. Only 3 free lates.
- Chat is for managers and senior management only, encrypted. There is no AI chat. Do not bring it back.
- The punch agent runs on the office PC only. Do not start it on a development PC.
- Never delete data or audit rows, never print or commit secrets or database copies, never set passwords on real accounts
  yourself (give me a script to run). `deploy/cloud/set-online-passwords.ps1` stays out of git.

## Technical notes
- Stack: React 19 + Vite 8 (`Frontend`), Express 5 + Prisma 6 + Postgres (`rag_backend`).
- Phone tables are raw SQL (`hr_phone_*`, `user_pins`, `user_pin_devices`, `user_passkeys`). New migrations are idempotent
  SQL, applied by hand to local and online before publishing the server, and added to the list in `scripts/security-test.sh`.
- Face: `@vladmandic/face-api` on the phone (128-number template, server compares Euclidean distance, limit 0.5).
  `Frontend/src/app/utils/faceCapture.ts`, `components/hrms/PhonePunchHrms.tsx`, `rag_backend/src/services/phonePunch.service.ts`.
- Maps: Leaflet + OpenStreetMap tiles; place names from Overpass and Nominatim (`services/placeName.service.ts`).
- Translations: `Frontend/src/app/i18n/` (`dictionary.ts`, `dictionaryHr.ts`, `dictionaryMore.ts`); drafted, not native-reviewed.
- On Windows the shell sometimes fails to write files because antivirus locks them: retry.

## Still to do
**Mine to build**
1. Test the new face set-up, punch and live map on a real iPhone and Android phone and fix what feels wrong (thresholds for
   "too far", movement detection speed). Not yet tried with a real camera.
2. Remaining Marathi/Hindi: longer sentences, server messages, chart labels, about 100 short labels; text with numbers in it.
3. Stronger anti-spoofing: try `@vladmandic/human` (MIT code; check the model licences first) for a real/replay score, or
   decide a native app is needed to detect fake-GPS apps (a website cannot).
4. Check on screen: salary draft edit/delete, calendar "unpaid weekly off" mark, automatic refresh, passkey reset button.
5. Frontend `npm audit` shows 3 high findings: review them.
6. Server-side check of the liveness result (today the phone reports it; HR's picture check is the backstop).
7. Comp-off has no request screen; build only if I ask.

**Mine to decide or do (remind me)**
- Lawyer: pictures and location of employees, 90-day retention, notice wording, OpenStreetMap as a recipient, PIN sign-in.
- Native speaker review of Marathi and Hindi.
- Add a second administrator; keep an offline copy of `FIELD_KEY`; turn on BitLocker for the backup drive.
- Which passwords people start with (`deploy/cloud/set-starting-passwords.ps1`, `-Unique` is the safe way).
- Pinch zoom stays on (accessibility) unless I say otherwise.
- Office network: other PCs cannot reach port 5173 (allow it in 360 and Quick Heal, or use the online address).
- A test copy `hrrehearse` (from `deploy/`) on the office PC: its server keeps restarting and its web part no longer starts (port 8091 reserved). Remove it if I agree.
- The project was copied to the Seagate drive on 2026-11-30; accounts in `handover/ACCOUNTS.md`; poller move in `deploy/punch-agent/MOVE-TO-ANOTHER-PC.md`.
- `deploy/cloud/4-website.ps1` shows as deleted (probably antivirus): decide whether to restore or commit the removal.
- Review the Insights page as a director; any further reminders wanted.
