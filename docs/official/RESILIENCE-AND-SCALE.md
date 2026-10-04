# Resilience and Scale — where GlobalERP can fail, and how it grows

**Status:** v2, 2026-09-30 (pre-mortem, code audit, large-customer design and the first fixes are in). Written to extend, not replace, Master Plan §2.3a (tenant isolation), §2.16 (reliability and security baseline), §2.17 (platform operations), §2.20 (speed and correctness) and §1.7 (twenty rules against the pains our own product could cause). Where this file and the plan disagree, say so and ask; do not pick silently.

**Buyer this is written for (owner, 2026-09-30):** companies with **25 employees or more, up to 50,000 and beyond**, in every industry. Both ends must work: many small customers, and a few very large ones. That changes the risk picture in three ways. Their data is regulated (PF, ESI, gratuity, POSH and contract-labour duties all apply at these sizes). Several people touch the system (owner, HR, finance, IT, plant managers), so permissions and approvals matter. And they expect a supplier: a contract, a support number, an answer when something breaks.

**Inputs:** the 112 sourced risks in `~/Downloads/PAINPOINTS-FUTURE-OUR-PRODUCT-RISKS.md`; the plan's as-built register (§9a); the code-grounded audit in `~/Downloads/PREMORTEM-CODE-AUDIT.md` (summarised in section 3 when it lands).

---

## 1. The pre-mortem: it is 18 months from now and GlobalERP has failed. Why?

Ranked by how much damage each does to trust. Trust is the whole business for payroll and attendance software: a customer forgives a slow page, and does not forgive a wrong salary or a leaked salary.

### 1.1 The five failures that would end the company

| # | What goes wrong (worst case) | Why it could happen here | Early warning | Prevent | If it happens anyway |
|---|---|---|---|---|---|
| F1 | **A payroll run pays many people the wrong amount** and nobody notices until employees complain or a labour officer asks | A rule changes mid-month; a rounding bug; a rule stored as a constant in code; the ESI period bug found on 2026-09-29 shows this class of error already exists in code we inherited | Payroll Review shows a large month-over-month change no one can explain; a reviewer overrides many lines | Rules as dated data (§6.2 engine rules 1–15); every payroll line explains itself; the run is blocked if totals move outside a band unless a reason is typed; a **shadow run** beside the old system before go-live (§1.7 rule 14); a statutory reviewer signs off every rule change | Off-cycle correction run within 24 hours; a plain apology letter template; a per-employee difference report; professional-liability insurance and a liability cap in the contract (§1.2.9) |
| F2 | **One customer sees another customer's data** (salaries, Aadhaar, bank details) | Today the database has **0 row-level-security policies**, the backend connects as a superuser, and 103 of 104 tenant tables default the organisation to `"default-org"` (§2.3a). Safe only because there is one tenant | Any query returning rows for a different organisation in the negative-test suite; a support ticket saying "I can see someone else's employee" | Finish the isolation work **before customer #2**: per-org policies with FORCE RLS, organisation in the token, no `default-org`, cross-tenant test suite on every release, a canary tenant whose data must never appear elsewhere | Breach runbook: contain within the hour, notify affected customers, and start the Data Protection Board notification clock (§1.7 rule 19). This is also why we encrypt salary, bank and ID fields separately from the row protection |
| F3 | **Data is lost and cannot be restored** | **Verified 2026-09-30:** the Compose file has restart policies but no backup job, no health checks and no resource limits, and a restore has never been proven. A disk failure, a bad migration or a mistaken delete on one box | The "last proven restore" date is older than 7 days, or does not exist | Continuous backup to a second location; a **restore tested automatically every day** into a scratch database and shown as "last proven restore"; migrations that can be reversed | Restore from the last proven point; tell customers exactly what was lost, in hours |
| F4 | **Attendance is silently wrong, so payroll is wrong** | Biometric devices drop punches, replay old ones after a network outage, or have the wrong clock. **Verified:** the poller runs as a timer inside the web process (`services/zktecoPoller.service.ts`), so every restart, deploy or crash pauses attendance collection | A device silent for more than its normal gap; a day with fewer punches than the shift roster predicts; punch times that jump | Device heartbeat and gap detection; a reconciliation screen ("these 14 people have no punch today — device 3 was offline 08:10–11:40"); idempotent punch ingestion with de-duplication; a separate, restartable poller | Backfill from the device log; a supervised regularisation run before payroll is closed |
| F5 | **Attackers get in**: ransomware on a customer's box or ours, stolen support credentials, phishing through our own notification emails | Self-hosted boxes are run by people who are not security staff; a single admin login protects payroll; support impersonation exists (§2.17) | Login attempts from new countries; bulk exports at odd hours; an admin without multi-factor sign-in | Multi-factor sign-in for admin and payroll roles by go-live; bulk-export alerts; no standing support access (break-glass only, logged); immutable off-site backups so ransomware cannot destroy the copies; signed, short-lived download links | The incident runbook: isolate, restore from immutable backup, notify, and file the required breach notice |

### 1.2 Failures caused by growth (scale)

| # | Worst case | Why here | Early warning | Prevent |
|---|---|---|---|---|
| S1 | **Payroll day melts the service.** Every customer runs payroll on the 28th to the 1st, and all the requests arrive together | **Verified 2026-09-30:** there is no job-queue library in the backend; the biometric poller, reminder worker, device-health job and a daily cron all run as timers inside the web process (`server.ts`, `jobs/`, `services/scheduler.ts`); peaks are 10 to 20 times the daily average | p95 latency climbs during the last three and first two days of the month | A job queue and a separate worker for payroll, PDFs, imports and reports, each with live progress; staggered scheduling of automatic runs; capacity tested at 10× normal load before the first peak |
| S2 | **One customer starves the rest** (a 5,000-row import, a huge report, a runaway automation) | Shared database and process; no per-tenant limits yet | One tenant's queries dominate slow-query logs | Per-tenant quotas, statement timeouts and connection caps (§2.3a item 7); heavy work goes to the queue with fair scheduling |
| S3 | **The tables that grow without limit make everything slow.** Attendance punches, the audit log, notifications, chat and document embeddings | A 100-person factory produces about 12,000 punches a month and, in a busy month, hundreds of thousands of audit events. At 1,000 customers that is hundreds of millions of rows a month | Queries on "this month" get slower each month; the database disk climbs faster than users | Partition the big tables by month from the start; retention and roll-up rules per table; indexes led by the organisation; archive old months to cheaper storage |
| S4 | **An upgrade breaks customers**, or a migration locks a big table during working hours | **Verified 2026-09-30:** the container start command runs `prisma migrate deploy` with a 210-second timeout and, if it did not finish cleanly, prints a warning and **starts the server anyway** (`rag_backend/Dockerfile`). The app can then run against a database whose structure does not match it. There is no staged rollout and no rollback plan | Failed health check after deploy; error-rate jump | Expand-then-contract migrations (add first, switch, remove later); staged rollout to a few tenants first; automatic rollback; a freeze on releases around month-end and statutory due dates (§1.7 rule 17) |
| S5 | **One box, one database, one bad day**: the whole customer base is down | Single Docker Compose host | Any host-level alert | Stage the architecture (section 4): first proven backups and fast restore, then a second app instance, then a database replica |
| S6 | **A third party fails**: WhatsApp provider, SMS route, payment gateway, the government portals (EPFO, GST, income-tax) | We depend on providers for OTPs, notifications and filing rails; portals go down at deadlines | Provider status page; delivery-failure rate | A fallback channel for each (push, then WhatsApp, then SMS); queue and retry with a visible "waiting to send" state; never make login depend on a single provider |

### 1.3 Failures caused by the product and the people

| # | Worst case | Early warning | Prevent |
|---|---|---|---|
| P1 | **Customers never finish onboarding.** Moving from Tally, Excel or greytHR takes weeks; the buyer loses patience before seeing value | Trial accounts stuck before "first payroll preview"; support hours per new customer above target | An importer for the top five sources with a reconciliation report (§1.7 rule 15); a time-to-first-value target and a guided checklist (§2.19); sample data; a paid migration package that automation steadily shrinks |
| P2 | **Configuration sprawl.** Every customer's setup differs, upgrades break some, and only a consultant can change anything | Customers asking us to "change a setting for them"; configuration differences across tenants that we cannot list | Configuration as versioned data with preview and rollback (§1.6); industry packs as data only, never code; a report of every tenant's configuration differences from the default |
| P3 | **Voice or AI gets a number wrong and someone acts on it** | An override rate on AI drafts above a set threshold; a customer complaint quoting the AI | Drafts only; numbers confirmed by sight; the AI never calculates (§1.7 rules 1, 2, 5) |
| P4 | **Adoption stalls at the workers.** Low-end phones, poor networks, local languages | Fewer than half of employees ever open the self-service app | Works on cheap Android, offline queue, Hindi and Marathi first, WhatsApp as the front door |
| P5 | **We build too wide.** Seventeen Systems, a workspace suite and dozens of packs from a small team, so everything is mediocre | HRMS exit criteria (§0.4a) slipping while new Systems are being scoped | The gates in `DOMAIN-EXPANSION-ANALYSIS.md` §3 and §0.4a: nothing starts without a named design partner and a named expert, and HRMS must meet its exit criteria first |
| P6 | **Support overload.** 25+ employee companies expect a phone number and a fast answer; support load grows faster than revenue | Support tickets per customer per month; median first response time | In-app diagnostics that attach the trace ID (§2.19); AI first line with a human behind it; a health page per customer; a rule that every repeated ticket becomes a fix or a help article |
| P7 | **Longer, heavier sales cycles.** At 25+ employees the buyer includes the owner, HR, finance and IT, and asks for a security questionnaire, a data-processing agreement and references | Deals stuck in "security review" | A ready security pack: architecture summary, data-processing agreement, breach process, sub-processor list, backup and restore evidence, penetration-test summary (§2.16) |
| P8 | **The reference customer misleads us.** Track A (the owner's father's company) is customer #1, so it may not represent the market, and its urgency may distort the roadmap | Features requested only by tenant #1 | Every feature request needs a second customer's evidence before it enters a shared System; anything specific to tenant #1 stays in an industry pack or configuration |

### 1.4 Business and outside-world failures

| # | Worst case | Prevent |
|---|---|---|
| B1 | **A competitor closes our gap.** Keka, greytHR or Zoho add contract-labour compliance | Depth in the areas that are hard to copy: contract-workforce compliance joined to biometric attendance, payroll and labour cost (§1.2.8e); test the hypothesis with real customers early |
| B2 | **Unit economics fail.** Self-hosted support, AI compute and WhatsApp/SMS fees exceed revenue per customer | Per-customer cost telemetry and a margin floor alert (§1.2.5); voice priced per minute; pooled AI credits with a hard cap |
| B3 | **Statutory change we did not catch** (Labour Code rules, state professional-tax revisions, income-tax form changes) | A named statutory reviewer with a monthly review slot; the rule-change process draft → diff → approval → effective date (§6.2); a public "rules changed" log per customer |
| B4 | **Legal claim after a payroll or data error** | Contract liability cap and data-processing agreement; professional-liability insurance evaluated before general availability (§1.2.9) |
| B5 | **Open-source licence trap**: copyleft code copied by mistake, or a permissive project changes its licence | The §2.10 allow-list; a licence scan in CI; a record of what was adapted and from where |
| B6 | **Key-person risk.** Knowledge lives in one or two heads | Runbooks for deploy, restore and incident; tests on every critical path; a second person can perform a restore and a release |
| B7 | **A rebrand or name problem** (for example a misleading product name) | Honest names (renamed "Compliance Watch", §1.5) |

### 1.5 Worst-case playbooks (write them now, rehearse them yearly)

Each is a one-page runbook with an owner, the first hour, the first day and the customer message.

1. **Wrong payroll discovered after payment.** Freeze the run; identify affected people from the audit trail; compute corrections; issue an off-cycle run; send each customer a difference report and a plain letter for their employees.
2. **Cross-customer data exposure.** Cut the affected path; snapshot logs; find every request that crossed; notify affected customers in writing; start the statutory notification clock; publish what changed.
3. **Data loss.** Stop writes; restore the last proven backup to a scratch environment; compare; cut over; state exactly what was lost.
4. **Ransomware or account takeover.** Isolate the host; revoke sessions and keys; restore from the immutable copy; rotate every secret; notify.
5. **Outage on payroll day.** Communicate first (status page and WhatsApp to customer admins); shift to degraded mode (read-only plus queued writes); prioritise payroll jobs; extend statutory-deadline notes to affected customers.

### 1.6 Tripwires: the ten numbers to watch every week

A small page the founder opens each Monday. If a number crosses its line, work stops on new features until it is back.

| Number | Line |
|---|---|
| Last proven restore | Older than 7 days |
| Cross-customer isolation tests | Any failure |
| Payroll runs blocked by variance checks, and overrides | Overrides above 5% of runs |
| Devices silent beyond normal gap | Any device silent over 24 hours without an alert acknowledged |
| API p95 latency at month-end | Above 800 ms for writes (§2.16) |
| Queue lag for payroll and PDF jobs | Above 5 minutes |
| Database disk growth against forecast | Above 1.5× forecast |
| Support tickets per customer per month | Rising three months in a row |
| Trials stuck before first payroll preview | Above 30% |
| Open critical security findings | Any older than 14 days |

---

## 2. What to do better in what is already built

The built product is mostly HRMS, plus the inherited procurement, design-department and chat features from the original client codebase. What follows draws on the plan's as-built register and this session's findings; the code audit adds file-level evidence in section 3.

| Area | Do better | Why |
|---|---|---|
| **Tenant isolation** | Finish row-level security, put the organisation in the token, remove the `default-org` default and add the cross-tenant test suite | F2. It is the one gap that must be closed before customer #2 |
| **Statutory rules** | Every rate, ceiling, slab and form name as dated data with a state dimension; ESI coverage fixed per contribution period; the Income-tax Act 2025 form renumbering and the Labour Codes wage definition handled through a crosswalk (§6.2 engine rules) | F1. The ESI inversion found on 2026-09-29 shows how a constant in code becomes a wrong salary |
| **Payroll Review** | Build the flagship review screen: the whole run, a per-employee difference from last month, a plain reason for each change, one-click drill-down (§2.19) | It is both the best premium moment and the best defence against F1 |
| **Attendance** | Device health screen, gap detection, a separate poller process, punch de-duplication and clock-skew checks | F4 |
| **Contract labour** | Contractor master, licence expiry, monthly proof of the contractor's PF and ESI remittance, the required registers, and a payment hold when compliance is missing (§6.2, CWF) | The strongest differentiator, and a legal exposure for the principal employer |
| **Approvals** | One Approvals and Exceptions Center with delegation of authority, amount limits and escalation (§1.5) | Companies of 25+ need real approval chains; a single approver does not scale |
| **Inherited client-specific code** | Move anything specific to the original client (design-department constants, project vocabulary) into configuration or an industry pack, and delete dead code (§2.20) | Prevents P8 and reduces the surface for bugs |
| **AI features** | Replace the text-to-SQL assistant with registered report Actions (§7 item 21); keep outside AI off by default | Correctness and privacy |
| **Frontend delivery** | Ship a production build (not the development server); virtualised lists; one request per screen | Speed budgets (§2.20) |
| **Search** | Fix the vector index so document search does not scan every row (§2.20) | Speed and cost |
| **Observability** | Structured logs with a trace ID from screen to database; error tracking; alerts on the tripwires above | You cannot fix what you cannot see |
| **Security** | Multi-factor sign-in for admin and payroll roles; field-level encryption for salary, bank and ID fields; signed, short-lived file links; uploads scanned before use (§2.16) | F5 |

---

## 3. Code-grounded audit (added when the audit lands)

Full audit: `~/Downloads/PREMORTEM-CODE-AUDIT.md` (473 lines, with a findings register giving each item's likelihood, impact, fix and "fix before" stage). Read-only: it changed nothing. Measurements were taken inside the running stack on 2026-09-30. Items marked **[verified]** were re-checked by hand for this document; items marked **[fixed 2026-09-30]** were repaired the same day.

### 3.1 The ten things that would take the service down, lose data, leak data or corrupt it

| # | Finding | Status |
|---|---|---|
| 1 | **Anyone on the network could upload, list and delete files, and the delete path could climb out of the storage folder.** The container also runs as root | **[verified] [fixed 2026-09-30]**: folder names are now confined to a strict pattern, every path is checked to stay inside the bucket, list, delete and test require login, and the mail relay requires login; six tests prove the path guard. Upload deliberately stays open (candidates upload onboarding documents before they have a login). Still open: run the container as a non-root user, and serve files through an authenticated route instead of a public folder |
| 2 | **No backup, no continuous archiving, and a restore has never been tried.** One disk fault or a mistaken `docker compose down -v` ends the product | **[verified]** Open. Nightly dump plus a copy of the storage volume plus one restore into a scratch container is a half-day job |
| 3 | **Tenant isolation is missing in the data model and the queries, not only in the database policies.** The employee number is a global primary key with 21 foreign keys and 157 cascade-delete keys hanging off it; login is hard-wired to `default-org`; about 95% of 844 queries have no organisation filter; the payslip controller uses its own unfiltered database client and updates by (employee, month, year) | Open. This is the biggest piece of work in the foundation phase: the key must include the organisation, and it needs a migration plan before customer #2 |
| 4 | **About 60 handlers need no login**, including onboarding lists with personal data, the employee directory, vendor and asset data, and an open mail relay. Uploaded documents are public and listable | **[verified]** six endpoints answer anonymous requests. Partly fixed: the storage list and delete routes and the mail relay now need login. Open: one deny-by-default auth layer with an explicit public list and a test that enumerates routes |
| 5 | **The 15-minute attendance "self-heal" job** re-processes every recent employee-day for all tenants and writes an audit row each time, and runs can overlap. As coded, that is about 14 million audit rows per 100-person customer per year; it stops finishing inside 15 minutes at about 58 small tenants, or about 5,900 employees in one tenant | Open. Fix: process only unprocessed punches, write nothing when nothing changed, and guard each timer against overlapping itself |
| 6 | **Bulk payslip generation starts one headless browser per employee with no limit, inside the API process.** An out-of-memory kill at every month-end, and employee names go unescaped into the page | Open. Fix: a queue with concurrency 2, escaped HTML, timeouts |
| 7 | **Payroll can be corrupted.** It is computed in the browser by an engine that disagrees with the server's, and the server stores whatever is posted; statutory rates are hard-coded and undated, with no PF ceiling of ₹15,000 and a flat ₹200 professional tax; re-runs overwrite issued payslips; the payroll screen silently lists only the first 100 employees | Open. This is F1 in section 1. The plan's dated-rules engine (§6.2) is the fix; the server must compute and the browser only display |
| 8 | **The container ran in UTC.** Punches looked 5.5 hours in the future, late flags were wrong and the daily job fired at 11:30 IST. Fixing it later would duplicate attendance rows | **[verified] [fixed 2026-09-30]**: `TZ=Asia/Kolkata` in the Compose file and the Dockerfile, confirmed live. No attendance rows existed, so the fix cost nothing |
| 9 | **Device sync and connections.** The device poller re-reads the whole device log every 15–60 seconds with no overlap guard; 16 separate database connection pools against a limit of 100; the push route for newer devices (`/iclock`) is not reachable because the dev proxy forwards only `/api` and `/storage` | Open |
| 10 | **Account takeover.** The JWT secret and database password are committed in the Compose file and the `.env` file, and the code falls back to a public default key; a `.env.company-reference.DO-NOT-USE` file with the original client's third-party keys is tracked and was pushed (the repository is currently private); the six-digit reset code has no attempt limit; sessions survive an employee's exit and a password change | **[verified]** environment files are tracked in git. **Needs the owner: rotate every committed secret** (database, JWT and third-party keys), then untrack the files. Rotation matters more than deleting them, because they are already in git history |

Close behind: the AI text-to-SQL feature runs as the database superuser and can read any table; CSV export and whole-table reads of employees can exhaust memory; the leave-apply race leaves orphaned approval requests; the live database has no migration history table (Prisma reports P3005 at every start), and the start command carries on after a failed migration.

### 3.2 Capacity, measured and estimated (one 8-core / 32 GB machine)

Measured: a trivial database query takes about 3.2 ms; checking a password takes about 106 ms (so roughly 37 logins a second); Prisma fails once a filter lists 32,767 or more ids.

**Many small customers (100 employees each).** As built, the first wall is about **45 customers**, when one Node thread carries the polling plus the self-heal loop at the 9–10 AM peak. After the cheap fixes (process only new punches, a PDF queue, one shared database client, slower polling, 4–6 Node workers) the same machine should carry roughly **150 to 250 customers**. Two customers running payroll on the same day would exhaust memory as things are.

**One customer with 50,000 employees.** Volume is about 5.2 million punches a month (62 million a year), roughly the write load of 500 small customers. **As built it cannot operate.** Failures in order of appearance:

| At about | What breaks |
|---|---|
| The 101st employee | Payroll silently truncates |
| 1,000–2,000 employees | The approvals queue runs one query per pending request across the whole database |
| 5,900 employees | The self-heal job stops finishing in 15 minutes (over two hours per run at 50,000) |
| 32,768 employees | Four HR screens fail with server errors (measured) |
| 10,000 simultaneous logins | 4 to 10 minutes with errors, and a second wave 15 minutes later when the tokens expire together |
| A 50,000-row import | About 2 hours 10 minutes inside one web request |
| Payslip PDFs for 50,000 people | About 20.8 CPU-hours; cannot run in a web request |
| E-mailing 50,000 payslips through one mailbox | Days (external limits unverified) |

After the fixes it fits on the machine in year one. It would need its own database (Tier 3, §2.3a) for backup and noisy-neighbour reasons before it needs more hardware.

Code that assumes one small company: a page-size cap of 100; an audit export cap of 5,000 rows; 50 MB request bodies; whole-organisation reads that pass every id in one filter; 40 uses of `default-org` and 31 `dept-*` literals; no branch, location, legal-entity or establishment model (holidays, professional tax and shifts are per organisation); one shared mail sender with literal `{{ORGANIZATION_NAME}}` placeholders; the server's own timezone treated as the tenant's.

### 3.3 Quick wins (each under half a day)

1. ~~Set `TZ=Asia/Kolkata`~~ **done.**
2. ~~Confine storage paths and require login on list, delete and the mail relay~~ **done.**
3. One deny-by-default auth layer with an explicit public list, and a test that enumerates every route (the plan already promises it).
4. Make the attendance self-heal write nothing when nothing changed, select only unprocessed punches, and add an "already running" guard to every timer.
5. Stop reading the photo column on every audit write.
6. **Rotate the committed secrets**, untrack the environment files, and refuse to start without a strong JWT secret.
7. Throttle login and the reset-code endpoints.
8. A nightly database dump plus a copy of the storage volume, and one real restore into a scratch container.
9. Limit payslip PDF and e-mail work to two at a time, escape the HTML, and add timeouts to outbound calls.
10. Compose hygiene: health checks, "wait until healthy" dependencies, log rotation, memory limits.
11. Also: a global error handler with pinned CORS and security headers, one shared database client, paging the payroll list, ending sessions on exit and password change, unique indexes, a `.dockerignore`, a `/health` route, and composite indexes led by the organisation.

### 3.4 Not verified by the audit

Real query plans (all tables hold 0 to 12 rows, so it forced the planner to show which indexes it could use); the frontend bundle size (no build was run); whether the headless browser starts in the base image; whether the migrations rebuild the live schema from an empty database (needs a scratch database to prove); the mail provider's limits; average photo size; and whether the repository was ever public.

### 3.5 Is it battle-proof? Fault-injection tests, 2026-10-03

**Verdict: no.** It survives the simplest infrastructure blips, because the database library and web framework fail cleanly. It has no recovery automation, no monitoring, no scheduled backups, and the dangerous scenarios are untested or fail. These are measured results on the local development stack (one customer, 162 rows in 116 tables), so they say nothing about behaviour under real data volumes. Only graceful stops, process kills and held connections were used; row counts were 162 before and after, so no data was lost.

| Scenario | What was done | Result | Verdict |
|---|---|---|---|
| Database restarts (graceful) | `docker restart` of Postgres while probing a database-backed endpoint every 0.4 s | 0.5 s outage, one error; recovered by itself | **Pass** |
| Database down 45 seconds | Postgres stopped, then started | The API answered with errors for 46.9 s (clean 500s, no crash); **recovered 0.2 s after the database returned, with no restart of the app**; the background reminder worker logged errors and survived | **Pass**, but customers see raw failures: no read-only mode, no friendly banner, no queueing |
| Burst of load | 150 simultaneous clients for 20 s on a light endpoint | 369 requests a second, 0 errors, p95 530 ms, 18 database connections at peak, backend memory 346 MB | **Pass for that endpoint only**; says nothing about payroll, reports or imports |
| Connection exhaustion | 82 extra connections held, leaving the database with about 1 free slot, then 60 simultaneous clients for 25 s | 9,883 requests succeeded and 10 failed with 500; instant recovery after release; but **my own monitoring query could not get a connection while the slots were full**, so an operator would have been blind | **Pass at this scale**; weak under real load, because the design allows far more connections than the limit (below) |
| Backend killed hard (`docker kill`) | SIGKILL of the API container | **It never came back.** Docker's `unless-stopped` policy treats a kill or stop as manual, so it stayed down for over 8 minutes until I started it by hand. A genuine crash is treated differently, so this is partly a test artefact, but it also proves that `docker compose stop` or an operator's kill leaves the product silently dead with nothing alerting | **Fail** (no health check, no alert, no supervisor) |
| Cold start | Start after the kill | **9.1 s** to the first healthy response, **including a failed migration step** (`P3005`, logged and ignored) | Pass for speed; the ignored failure is a risk |
| Backup and restore | `pg_dump` of the live database, restore into a scratch database, compare | Dump 2 s (524 KB), restore 4 s; **116 tables and 162 rows matched; the vector extension restored**; 26 non-fatal warnings about Supabase's special roles | **Pass**: the first proven restore. But no schedule, no off-site copy, no point-in-time recovery exists, and the data is tiny |

**Why connection exhaustion will bite on real load.** The container sees 16 CPUs, so each Prisma client defaults to a pool of 33 connections (CPUs × 2 + 1). The code creates **19 separate clients**. In principle that is 600+ connections against a database limit of 100. Today it works only because the data is tiny and little runs at once.

**Scenarios not tested and why:** the database disk filling (cannot be done safely here); the database crashing under write load (a hard kill could damage a development volume); "Redis fails" (**there is no Redis and no cache**, so the question does not arise yet; the design rule in `RUNBOOKS-AND-SELF-REPAIR.md` §2.2 prevents it from becoming one); network partitions, slow disks, clock jumps, certificate expiry, a flood of device punches, payroll-day load and the 50,000-employee case (modelled in section 3.2).

**Static findings from the code that make recovery worse** (verified 2026-10-03; items marked "fixed" were repaired the same day and re-tested):
- On an uncaught exception the server **does** log and exit so Docker restarts it (`server.ts`); an unhandled promise rejection is logged and ignored by design. (An earlier draft of this section said both were ignored; that was wrong for uncaught exceptions.)
- There was **no shutdown handling**, so a stop or deploy waited out Docker's timeout and then killed the process, dropping in-flight requests. **Fixed 2026-10-03:** the server now handles SIGTERM and SIGINT, stops taking connections, lets current requests finish and exits; a `docker stop` took 1 second and logged a clean exit.
- There was **no health route** (only a trivial `/api/test`). **Fixed 2026-10-03:** `GET /api/health` returns 200 only when the database answers within 3 seconds and 503 "degraded" otherwise (verified both ways); Docker now runs it as a health check, and the API waits for the database to be healthy before starting.
- There was **no global Express error handler**, so with `NODE_ENV=development` a failing request could send a stack trace to the browser. **Fixed 2026-10-03:** one last-in-chain handler logs the detail and answers with a plain message (a malformed request now returns a plain 400).
- Container logs had no size limits. **Fixed 2026-10-03:** every service keeps at most three 10 MB log files.
- Still open: the start command ignores a failed migration and starts anyway; CORS reflects any origin with credentials (confirmed live); the rate limiter protects only a few sensitive actions, with an in-memory store that resets on restart; no alerting; no backup schedule; the 19 database pools.

**What would make it battle-proof, in order (smallest first):** (1) ~~graceful shutdown~~ **done 2026-10-03**; (2) ~~a health route~~ **done** (the external check that pages is still to add); (3) a supervisor that also covers manual stops, with a start-up that refuses to run on a failed migration; (4) one shared database client and a connection budget behind PgBouncer; (5) nightly dump plus off-site copy plus a daily automated restore drill (the first manual drill passed); (6) ~~log rotation~~ **done**; (7) a general rate limit and per-customer limits; (8) a read-only degraded mode with a visible banner; (9) the job queue and separate worker; (10) a replica with fenced failover. Items 3 and 5 are each under a day.

---

## 4. Designing for growth in users

**Assumptions to be replaced by measurement.** Two shapes must both work. The common shape is a customer with 25 to 500 employees, most of whom use the self-service app. The demanding shape is one customer with thousands to 50,000+ employees. Customer sizes will be heavy-tailed: many small, a few enormous, and the few enormous ones can carry as much load as hundreds of small ones. The system must serve one customer today and thousands later.

| Stage | Customers | Users | What the system looks like | What must be true before entering it |
|---|---|---|---|---|
| **S0: now** | 1 | ~100 | One host, Docker Compose, app and database together | Backups on and a restore proven; row-level security; production build; HTTPS; multi-factor sign-in for admins |
| **S1** | up to ~25 | up to ~5,000 | Separate database host; connection pooling in front of the database; **a job queue and a worker process** for payroll, PDFs, imports, OCR and reports; files in object storage with a folder per customer; central logs, metrics and error tracking | Heavy work is off the request path; files are off local disk; the poller is its own process |
| **S2** | up to ~250 | up to ~50,000 | Two or three identical API instances behind a load balancer; database with a streaming replica for reports and exports; cache only where measured; big tables partitioned by month; per-customer quotas; staged rollout with automatic rollback; a real-time collaboration server for the Workspace, scaled separately | No state in the API process (sessions, locks, caches are external); expand-then-contract migrations; a load test in every release |
| **S3** | up to ~2,500 | up to ~500,000 | Customers spread across several database clusters using the tenant registry (§2.3a); very large customers on their own schema or database; a search service; event streaming if the outbox is no longer enough; a second region for recovery | A tenant router that never lets one customer's request reach another's cluster; capacity model reviewed quarterly |
| **S4** | beyond | beyond | Multi-region and data residency by customer | Only when a customer or law requires it |

**Do not build S2 or S3 now.** Build S0 properly and keep S1 and S2 cheap to reach by following the rules below. Every stage change should be a configuration and data-migration exercise, never a rewrite.

### 4.1 Rules that keep growth cheap (adopt now)

1. **Every table carries the organisation, and every index starts with it.** Row-level security enforces it (§2.3a).
2. **The API holds no state.** Sessions, locks, rate limits and caches live in the database or a shared cache, so a second instance just works.
3. **Heavy work is a job.** It has an idempotency key, a retry policy, live progress and a fair share per customer.
4. **Files live in object storage**, addressed by customer, never on the API host's disk.
5. **Time-series tables are partition-ready from day one**: the timestamp is part of the key, and retention and roll-up rules are written when the table is created.
6. **Lists use cursors and page limits.** No endpoint returns an unbounded list.
7. **Migrations are expand-then-contract**, so the old and new versions can run side by side during a rollout.
8. **No customer-specific code.** Differences are configuration and packs, which are data (§1.6).
9. **Events go through the outbox** with versioned envelopes, so a System can later become its own service without changing its callers (§2.3b).
10. **Every customer has quotas and a cost meter** (§1.2.5).
11. **Modular monolith first.** Systems are separate packages with typed contracts and a dependency check in the build (§2.3c). Splitting one into a service later is then a deployment change.
12. **A capacity model and a load test are part of release**, so we know the next bottleneck before a customer finds it.

### 4.2 Growth in features

- **A System is a package with a template:** its own tables namespace, migrations, Actions, events, permissions, entitlement key, help content and tests (§3.1). New Systems start from the template, so 17 Systems do not become 17 styles.
- **Industry packs are data, not code.** They ship as configuration packs, are versioned, previewed and reversible, and never require a release.
- **The Action Registry is the stable contract** for UI, CLI, voice, WhatsApp and automations. Adding a System adds Actions; nothing else changes.
- **Contract tests per Action and per event** catch breaking changes before customers do.
- **A retirement path.** Every feature has an owner and a usage measure; unused features are removed, not accumulated.

### 4.3 Very large customers (1,000 to 50,000+ employees)

A 50,000-person employer is not "many small tenants added together". It stresses different things, and each needs a decision before the first such customer is signed, not after.

| Pressure | What happens at 50,000 people | Design answer |
|---|---|---|
| **One giant payroll run** | Tens of thousands of employees, hundreds of thousands of payroll lines, in one run that must finish inside a working day and be reviewable | Payroll computed in parallel batches by a worker pool, never in one transaction and never all in memory; progress, pause and resume; per-employee results saved as they complete; the review screen shows exceptions first, not 50,000 rows |
| **Attendance volume** | About 200,000 punches a day for one customer, roughly 6 million a month | Partitioned punch tables, batch ingestion with de-duplication, roll-ups for reporting; devices report to a local collector that forwards, so a WAN outage never loses punches |
| **Shift-start login storm** | Ten thousand or more people open the app in the same five minutes | Stateless API instances behind a load balancer; cheap, cacheable first screen; queued notifications; the self-service front door can be WhatsApp so it does not depend on the web app |
| **Organisation structure** | Many legal entities, sites, departments, grades and reporting lines, some in several states or countries | Multi-entity and multi-site as core concepts, not custom fields; reporting-line queries designed for depth (materialised paths or closure tables); statutory rules per entity and state |
| **Access and identity** | Buyers demand single sign-on, directory sync and delegated administration | SAML/OIDC and SCIM; role and scope model with delegation; segregation of duties; admin activity always logged (§2.16) |
| **Isolation and residency** | A giant customer often requires its own database, or its own region or servers | Tier 2 or Tier 3 isolation through the tenant registry (§2.3a), sold as a premium option, plus a dedicated-deployment mode (§2.5) |
| **Integrations** | SAP, Oracle, Workday, custom HR and finance systems, bank files, single-purpose middleware | A documented, versioned API with per-customer rate limits, webhooks, bulk import and export, and a sandbox environment |
| **Change and assurance** | Formal change control, security questionnaires, SOC 2 or ISO 27001 evidence, penetration-test reports, 24×7 support with response-time promises | A ready security pack (P7), a status page, an on-call rota, and contractual service levels; release freezes agreed per customer |
| **Bulk operations** | Importing 50,000 records, sending 50,000 payslips, notifying everyone | Chunked, resumable jobs with a per-row error report; rate-limited outbound channels; nothing runs as one request |

**Capacity rule.** Plan capacity in "load units" as well as customers: one customer with 50,000 employees counts as roughly 500 customers of 100 for planning purposes, and its month-end peak is an event to schedule around, not a surprise.

### 4.4 Rough load model (for the capacity discussion; every number is an assumption)

| Item | Per customer (100 employees) | At 1,000 customers |
|---|---|---|
| Attendance punches | ~4 per employee per working day, about 12,000 per month | ~12 million per month |
| Audit events | ~10,000 per working day if every change is logged | ~10 million per day |
| Payroll rows | ~24,000 per year (20 components × 100 people × 12) | ~24 million per year |
| API requests | ~20,000 per day | ~20 million per day; office-hours peak several thousand per second |
| Documents and photos | ~2 GB in the first year | ~2 TB in the first year |

The point is the shape: punches and audit events grow fastest and must be partitioned, retained and rolled up from the beginning; payroll and requests grow with customers; files grow with time.

---

## 5. The Workspace and scale

The general workplace functions (documents, spreadsheets, presentations, notes, whiteboards and the rest, see the plan's Workspace section) add three scale concerns: real-time co-editing needs long-lived connections (a separate collaboration server, scaled on its own), file storage grows faster than anything else (object storage with tiers and per-customer quotas), and every file must obey the same permissions and retention as the record it is attached to.

---

## 6. What this needs from the owner

1. **Fund the boring work before new Systems.** Isolation, backups with a proven restore, the job queue, monitoring and the payroll review screen come first. None is glamorous, and all of them decide whether customer #2 trusts us.
2. **A statutory reviewer on a monthly retainer**, and a second person who can perform a restore and a release.
3. **Insurance and contract terms** before general availability: professional-liability cover, a liability cap and a data-processing agreement.
4. **Accept the gates.** The most likely way to fail is to build too wide too early (P5).
