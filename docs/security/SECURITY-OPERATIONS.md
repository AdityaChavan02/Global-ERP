# Security operations

Written 2026-11-28. A starting procedure for the owner to adopt. None of it has been rehearsed except the restore test.

## Where personal data goes

| Data | Enters | Stored | Leaves | Protection |
|---|---|---|---|---|
| Identity and bank numbers | Employee record, onboarding and statutory forms | Database | Payroll and statutory documents | Encrypted per field (AES-256-GCM); masked in audit |
| Documents and scans | Uploads | Storage folder (later cloud bucket) | Downloads by permitted people | Compressed and encrypted per file |
| Salary and payslips | Payroll | Database | Email to the employee (Resend) | Payroll module only |
| Face template | Phone punch enrolment | Database | Nowhere | Encrypted |
| Location | Phone punch | Database | Nowhere | Stored with the punch |
| Attendance | eSSL terminal, phone | Database | Reports, exports | Exports recorded |
| Sign-in details | Sign-in | Database | Password emails | bcrypt; token fingerprints only |

## Main threats and what stands against them

| Threat | Defence | Still open |
|---|---|---|
| Stranger reads data over the internet | Default sign-in, row security blocking the database web API, TLS at the host | Hosting headers to verify |
| An employee reads or changes a colleague's data | Server-side ownership checks, attack tests | New features need the same tests |
| Stolen password | Rate limits, second step for privileged roles online, session ending | Guessable live passwords (parked P1) |
| Leaver keeps access | Employment checked on every request | |
| Stolen database or disk | Identity fields and files encrypted | Names, salaries and punches need host or disk encryption |
| Lost or destroyed data | Backups, restore test | Off-site copy |
| Compromised library | Lock files, audit scan, CI | `xlsx` and some switched-off module libraries have no fix |

## Severity and how fast to fix

| Severity | Example | Start within |
|---|---|---|
| Critical | Data readable without sign-in, key leak | Same day |
| High | One employee reaching another's data | 3 days |
| Medium | Missing limit or alert | 30 days |
| Low | Hardening | Next planned release |

A Critical or High finding blocks a release.

## When something goes wrong

1. **Contain.** Stop the affected part (`docker compose stop frontend` takes the product offline). End sessions by changing `JWT_SECRET` and restarting: everyone signs in again.
2. **Keep evidence.** Back up the database and server logs before changing anything.
3. **Find out.** The audit log (`Authentication`, `Decisions`, `Exports`) shows who did what and when.
4. **Report.** CERT-In expects certain incidents within 6 hours. The DPDP Act requires telling the Board and affected people about a personal-data breach. A lawyer confirms what applies.
5. **Fix, test, record.** Add an attack test for it to `rag_backend/tests/security/attack.js`.

Owner to fill: incident decision-maker, deputy, lawyer, host support contact.

## Keys

| Key | Protects | If leaked | If lost |
|---|---|---|---|
| `FIELD_KEY` | Identity fields, files | Re-encrypt everything under a new key (needs a rotation script first) | **Data cannot be recovered** |
| `JWT_SECRET` | Sign-ins, signed links, second-step secrets (unless `MFA_KEY` is set) | Change it; everyone signs in again; second step is set up again | Same |
| `PHONE_PUNCH_KEY` | Face templates | Change and re-enrol | Re-enrol |
| `PUSH_KEY` | Push notifications | Change; people allow notifications again | Same |
| Database password | Everything in the database | Change at the host at once | Reset at the host |

Keep one offline copy of every key, held by the owner.

## Release and rollback

1. `bash scripts/security-test.sh` after building. Any failure stops the release.
2. Back up: database dump and storage folder.
3. Apply new database changes (each file in `rag_backend/prisma/migrations` is applied by hand; run the row-security one again after adding tables).
4. Start the new version; check `/api/health` and one sign-in.
5. To roll back: check out the previous commit, rebuild, start. Database changes so far only add things, so older code still runs, except that it cannot read encrypted values: never roll back past 5ca3c20c without restoring the matching backup.

The server runs as an ordinary user (1000). Restored or newly created storage folders must belong to it: `docker exec -u 0 globalerp-rag-backend-1 chown -R node:node /app/uploads/storage`.

## Recovery order

1. Database. 2. Keys. 3. Storage folder. 4. Server and web app. 5. Attendance device feed. 6. Email and push.

Test a restore monthly: `bash scripts/restore-test.sh <backup file>` (first run 2026-11-28: passed, about 4 minutes).

## After an incident, and after a restore

Within a week of an incident write down, without blaming anyone: what happened, when it was noticed, who was affected, why the controls did not stop it, and what changes. Each action gets an owner and a date, and an attack test where one is possible.

Before reconnecting a restored system: new passwords and keys if they may have been seen, the current code (never an older, known-weak build), `bash scripts/security-test.sh` passing, and one manual sign-in.

## Ways data could be taken out

Exports and downloads by a permitted person (recorded in the audit log under `Exports`), a copied backup or disk (encrypt both, see parked P4 and P8), a stolen session (short life, ended on password change and exit), the email channel (payslips and password mails), and the people who administer the PC or the cloud accounts. There is no alert on unusual export volume yet.

## Health check

`scripts/windows/check-health.ps1` warns about low disk space and a stopped product. Schedule it hourly.

## Reporting a security problem

Owner to publish an address (for example `security@` the company domain).
