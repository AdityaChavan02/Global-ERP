# Test data (masked copy of the factory database, 2026-11-14)

`globalerp-testdata.sql.gz` is a full copy of the live `global_erp` database for testing on another machine, with personal identifiers replaced. It is a plain `pg_dump` (schema and data), so it restores to a working database.

## What is in it
Everything HR needs to test: all 69 employees (names, departments, designations, joining dates, grades), salary structures (68), payslips (135), attendance records (19,102), **all biometric punches (68,589)**, leave balances, holidays, policy configuration, contractors, recruitment roles and candidates, regularisations, and login accounts.

## What was changed or removed (so this is safe to keep in a private repo)
| Data | Treatment |
|---|---|
| Aadhaar, PAN, bank account and IFSC | Synthetic values (`000000000019`, `TEST00019X`, `1000...`) |
| Mobile numbers, emails, addresses, emergency contacts | Synthetic (`emp019@example.test`, `Test address, Pune`) |
| Date of birth | `1990-01-01` for everyone |
| UAN, passport, driving licence, photos | Removed |
| Login password hashes | All replaced with the test password **123456** (no forced change) |
| Audit log, refresh tokens, access-event log | Emptied |
| Onboarding / EPF / ESI / nomination forms, offer letters, agreements, uploaded documents | Emptied (they carry real personal data) |
| Vendor and inquiry tables, chat history, vector (RAG) tables | Emptied |
| Names, salaries, punches, attendance, payslips, leave | **Kept as they are** (the point of the file) |

`mask-for-sharing.sql` is the exact script that produced the masking, so it can be re-run on a fresh copy.

## Restore on a laptop
Needs PostgreSQL with the `pgcrypto` and `vector` (pgvector) extensions; the project's Postgres container image (supabase/postgres) has both.

```bash
docker compose up -d postgres
docker compose exec -T postgres psql -U postgres -c "create database global_erp_test"
gunzip -c testdata/globalerp-testdata.sql.gz | docker compose exec -T postgres psql -U postgres -d global_erp_test
```
Then point the backend's database URL (in your own `.env`, never committed) at `global_erp_test`.

## Logins for testing (all use password `123456`)
| Who | Login |
|---|---|
| HR (Dipali) | dipalidongare@erp.local |
| Department heads | pravinguthe@erp.local, tushargaikwad@erp.local, amolthakar@erp.local |
| Recruitment, onboarding, separation (Manisha) | manishasujay@erp.local |
| Senior management | rajeshchavan@erp.local |
| Shared HR login | hr@erp.local |
| Director | director@erp.local |

## Rules
- This is test data. Never load it into production and never use these passwords anywhere real.
- The real, unmasked data stays on the factory server. Do not add a fresh unmasked dump to git; re-run `mask-for-sharing.sql` on a scratch copy first.
