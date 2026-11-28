# The 61 open checks: what each one is waiting for

2026-11-28. Numbers refer to [SECURITY-ASSESSMENT.md](SECURITY-ASSESSMENT.md).

## 1. Your answer (23 checks)

| # | Question | My suggestion | Checks |
|---|---|---|---|
| 1 | May I issue new temporary passwords to all logins, and give each director their own login? | Yes to both, after your testing | 411, 416 |
| 2 | Require the authenticator-app code on this PC too (leadership, HR, finance)? | Yes, once staff have the app | 412 |
| 3 | May I replace the test data in git with made-up names and salaries? | Yes | 69 |
| 4 | How long to keep: audit entries, punches, rejected candidates, people who left? Who handles a request to see or delete someone's data? | Lawyer confirms. Starting point: audit 8 years, punches 3 years, rejected candidates 1 year, leavers per statute | 71, 72, 73, 74 |
| 5 | Sign out automatically after idle time? How many minutes? | 30 minutes for HR, finance and directors on computers only | 267 |
| 6 | Should extra access given to a person expire? | Yes, 90 days with a reminder | 421 |
| 7 | Where should backups go, away from this PC? | A bucket in India once hosted; an external drive until then. This also gives the audit trail a second copy | 363, 399, 341, 347 |
| 8 | Who decides in an incident, who is deputy, what address receives security reports, and how do you verify someone asking for account help? | You, one deputy, a `security@` mailbox, verify in person or by a known number | 10, 386, 388, 400, 403 |
| 9 | Turn on protection for `main` on GitHub, and name a second trusted administrator? | Yes | 211, 194, 225 |
| 10 | Can development move off the PC that runs the live system? | Yes, use your other PC for development | 165 |

## 2. Accounts or hosting (17 checks)

| What I need from you | Checks it unblocks |
|---|---|
| Create the Google Cloud and Supabase accounts yourself and enter the passwords; I do the configuration | 30, 58, 187, 182, 113, 167, 178, 226, 213 |
| An email address or phone that should receive alerts | 338, 344, 345, 355 |
| Say whether uploaded files must be virus-scanned online (it may add cost) | 125, 128 |
| Check whether the eSSL terminal can send a key with its data (device menu or vendor) | 312, 438 |

## 3. Only before a second company uses it (3 checks)

46, 47, 394. Nothing needed now.

## 4. I can do these without you: say "go" (12 checks)

9 (notify the old address on an email change), 40 (see and end your own sessions), 51 and 83 and 84 (stricter input checking), 67 (key rotation tool), 110 (build PDFs apart from the main server), 170 (smaller, pinned server image), 204 and 206 (dependency watching), 239 (release notes), 280 (accessibility security tests).

## 5. I suggest accepting these as they are (6 checks)

| Checks | Why |
|---|---|
| 13, 419 | Passkeys: the authenticator app is enough for now |
| 76, 273 | A web app cannot reliably block screenshots |
| 119 | Look-alike characters matter little with accounts created by HR |
| 352 | No background queues to limit yet |
