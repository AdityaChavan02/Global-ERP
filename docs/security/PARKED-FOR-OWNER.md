# Parked for the owner

Items the security review of 2026-11-28 could not finish without the owner. Everything else carried on.

## Before the product goes online

| ID | Item | Why it needs you | What I recommend |
|---|---|---|---|
| P1 | 26 of 28 logins use a well-known or guessable password, including the shared Director login. | Changing them stops your testing. | Online, the server already forces a change at sign-in. Before real use, issue new temporary passwords from Access and roles. |
| P7 | The database password is in git history. | Changing a live credential and rewriting history are yours to decide. | Create a new database password at the host (Supabase gives a new one). Do not reuse the old one. Rewriting history is optional once it is dead. |
| P4 | Whole-database and disk encryption. Identity numbers and files are encrypted by the app; names, salaries and punches are readable to anyone holding the database or the disk. | Needs the host or the PC. | Online: managed database with encryption at rest (Supabase has it). On this PC: turn on BitLocker. |
| P8 | Backups sit on the same PC as the data. (A restore was tested on 2026-11-28 and passed.) | Needs a place off this PC. | Copy encrypted backups to a second device or bucket in India. The files in `backups/2026-11-28` are not encrypted: delete them once you have an encrypted copy. |
| P9 | C: filled up on 2026-11-28 and stopped the product. A check script now exists (`scripts/windows/check-health.ps1`) but nothing runs it. | A scheduled task on this PC is your setting to add. | In Task Scheduler, run it hourly; keep 20 GB free on C:. |
| FIELD_KEY | The encryption key is in `.env` on this PC. If it is lost, encrypted numbers and files cannot be recovered. | Only you can keep an offline copy. | Copy the `FIELD_KEY` line to a password manager or a sealed paper copy. |

## Decisions

| ID | Item | Why it needs you |
|---|---|---|
| P2 | 72 old audit entries hold Aadhaar, PAN or bank fields in plain text. New ones are masked. | Audit entries are locked on purpose. Masking the old ones edits evidence: it needs your written yes. |
| P3 | `testdata/globalerp-testdata.sql.gz` in the repository has real names, salaries and punches (identity numbers are made up). | Removing it changes what other PCs use for testing, and it stays in history. |
| P5 | Face punch is now only for the people an administrator switches on (the office device is the alternative for everyone else). Those switched on see a notice, with no consent tick. The compliance register expects written consent and an alternative. | Lawyer's advice before online use. |
| P6 | A rehearsal copy (three `hrrehearse` containers) is running, and one of them keeps restarting. | Removing it deletes its data. |
| Audit space | About 560,000 old attendance-fold audit rows use most of the database (385 MB of the 500 MB free tier). New ones are no longer written. | Deleting them is permanent. I can archive them to an encrypted file first, then delete on your yes. |
| Shared Director login | One login for several people; the typed name is recorded. | Separate logins are safer; your call. |
| Anonymous issues | The person handling an anonymous issue pack (Dipali) can see who raised it. | Confirm that is what you want. |

## Accounts and process only you can set up

Strong two-step sign-in on GitHub, Google, Supabase and email accounts; branch protection on `main`; an incident contact and who reports to CERT-In; vendor terms for the email and push providers; an independent penetration test before general availability.
