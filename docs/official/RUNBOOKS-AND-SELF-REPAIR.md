# Running GlobalERP: runbooks, data layer, cost control, self-repair and support

**Status:** v1, 2026-09-30. Extends `RESILIENCE-AND-SCALE.md` (failure register, growth stages) and Master Plan §2.16 (reliability baseline), §2.17 (platform operations), §2.20 (speed and correctness) and §1.7 (rules against the pains our own product could cause).

**The goal behind it (owner, 2026-09-30):** a company with as few people as possible, where the people spend their time on decisions and not on rote work. So the system must notice problems itself, fix the safe ones itself, answer customers immediately, and bring a person only the decisions, each with a recommendation and the evidence.

**How to read it.** Section 1 is the licence question answered plainly. Sections 2 to 4 are the technical choices (data layer, monitoring, efficient APIs). Section 5 is cost control. Section 6 is the scenario runbooks (the 2 a.m. calls). Sections 7 and 8 are self-repair and support. Section 9 is the real-incident catalogue and how every failure class (23) maps to a control. Section 10 is engineering standards. Section 11 is the small-team operating model.

---

## 1. Licences: does using GPL software force us to open-source ours?

**Short answer: not automatically, but the risk is real and it grows as we grow, so inside the product the answer stays no.**

| Situation | What the licence asks of us | Our position |
|---|---|---|
| A GPL or AGPL program **compiled or linked into** our code, or our code copied from it | Our combined program must be released under the same licence when we distribute it (AGPL: also when users use it over a network) | **Never.** This is the case that would force us to open-source our software |
| A GPL/AGPL program run **unmodified as a separate program** that our code talks to over a network call or a command line | The copyleft is meant to reach the combined work, not a genuinely separate program. But whether a program is "separate" or "combined" is a legal judgment, not a technical fact; if we deliver it to a customer's server we must hand over that program's source and licence text; AGPL lets anyone using it over a network ask for its source | **Not in the product.** Even if it is probably legal, it invites a licence audit, and an unexplained GPL/AGPL item stalls enterprise deals and acquisitions |
| MPL / LGPL (weak copyleft) used unmodified, as a separate process or a library | Keep our code out of their files; publish only changes to their own files; ship notices | Allowed with a lawyer's one-time sign-off (§2.10, amber) |
| Any GPL/AGPL/other tool that **only our own engineers use** and we never ship, expose to customers or bundle (for example an internal monitoring dashboard) | Nothing is distributed and no outsider uses it over a network, so the duties are not triggered. A lawyer should confirm the internal-use assumption once | Allowed for internal operations tooling, recorded in the third-party register with "internal only" |

You are right that "it is rarely triggered" is not a plan. The compliance question returns in three places as the company grows: enterprise buyers' security and legal questionnaires (they ask for your open-source list), an investor or acquirer's due diligence, and any customer who takes a self-hosted install (delivery is distribution). Hence the rules already in §2.10: a licence and SBOM scan in CI that fails on any red component, a register of every third-party component, a notices file in the product, and a lawyer's review before general availability. The rule for choosing components is: **the best (most feature-rich and fastest) option among green and amber; red only as an idea.** This is not legal advice; a software-licensing lawyer confirms it.

---

## 2. The data layer: Postgres first, cache second, queues on Postgres until measured

### 2.1 Decisions

| Question | Decision | Reason |
|---|---|---|
| Main database | **PostgreSQL** (already used). The only source of truth | Mature, permissive (PostgreSQL licence), transactional, and the whole plan (row-level security, pgvector, outbox events) already depends on it |
| Do we need Redis? | **Not yet.** Add a cache only when a measured bottleneck needs one. When we do, use **Valkey** (BSD-3-Clause), not Redis | Redis 8 and later are RSALv2 / SSPL / AGPL, which fail our rule (checked on GitHub 2026-09-30). Valkey is the Linux Foundation fork of the last BSD release. Redis 7.2 and earlier were BSD but are no longer patched. Dragonfly is BSL and Garnet (MIT) is young |
| Job queue | **pg-boss** (MIT), a queue stored inside Postgres, first. Move to NATS (Apache-2.0) or Kafka (Apache-2.0) only when Postgres queueing is the measured bottleneck | Jobs then share Postgres's transactions and backups: enqueue and business write commit together, so a crash cannot lose a job or run it half-way |
| Search | Postgres full-text search plus pgvector; OpenSearch (Apache-2.0) for the largest customers | Fewer moving parts to run and back up |
| Time-series (punches, audit, metrics) | Postgres tables partitioned by month (`pg_partman`, PostgreSQL licence); ClickHouse (Apache-2.0) only for large analytics, later | Partition drops are instant and cheap; deleting millions of rows is neither |
| Connection pooling | **PgBouncer** (ISC), transaction mode, in front of Postgres | 16 separate pools against a limit of 100 connections was a finding in the audit |
| High availability, backup | **Patroni** (MIT) for failover; **pgBackRest** or **WAL-G** (Apache-2.0) for continuous backup to another location | Continuous archiving is what gives point-in-time restore |

### 2.2 If the cache crashes before data was saved, what happens?

**Nothing that matters may live only in the cache.** That is the rule that makes the question harmless.

1. The database is written first; the cache is filled after, or on the next read. A cache crash then costs speed for a few minutes, not data.
2. Anything that must not be lost (a punch, a payslip, an approval, a queued job) is committed to Postgres in the same transaction as the business change (the outbox pattern, §2.3b of the plan), and a worker delivers it afterwards. If the worker dies, the row is still there and is picked up on restart.
3. Every consumer is idempotent (it can safely run twice), so replays after a crash never double-post.
4. Sessions and rate limits may live in the cache, but losing them only logs people out or resets a counter. Nothing financial ever does.
5. Cache warm-up after a restart is throttled, so the flood of misses ("cache stampede", a real and common cause of database overload) cannot take the database down: one loader per key, stale-while-revalidate, jittered expiry.
6. If we ever use the cache's own persistence, we treat it as an optimisation (Valkey's snapshots can lose everything since the last snapshot; the append-only log with once-a-second flush can lose up to about a second), never as the record.

### 2.3 Why not "just use a big database for everything and skip Postgres details"?

Because most real outages come from a handful of Postgres behaviours (section 6): connection exhaustion, long transactions blocking cleanup, replication slots filling the disk, transaction-ID wraparound, table locks during migrations. Each has a monitor and a rule below.

---

## 3. Monitoring and tracking: what we run, and what each tool is for

**Today (verified by the audit): no metrics, no alerts, no error tracking, no health checks.** A payroll error or a dead biometric device would be noticed by a customer first.

### 3.1 Grafana versus PostHog: different jobs

| Tool | Job | Licence (checked 2026-09-30) | Use |
|---|---|---|---|
| **Grafana** | Draws dashboards from metrics and logs (system health) | AGPL-3.0; Loki and Tempo also AGPL | **Internal operations only.** We run it for our own engineers and never ship or expose it. Recorded as "internal only". The product does not depend on it |
| **PostHog** | Product analytics: what users click, funnels, session replay, feature flags | MIT outside its `ee/` folder (open-core) | Optional: understand where users stall in onboarding. Self-host it; never use the `ee/` code. Never replay sessions that show salaries or IDs (masking mandatory) |
| **Prometheus** | Collects and stores metrics; Alertmanager sends alerts | Apache-2.0 | The base of monitoring. **VictoriaMetrics** (Apache-2.0) if we need cheaper long storage |
| **OpenTelemetry** | One standard way to emit traces, metrics and logs | Apache-2.0 | Every service emits OpenTelemetry. Customers who self-host can plug in their own tools |
| **Jaeger** | Trace viewer (which step of a request was slow) | Apache-2.0 | Traces, instead of Tempo (AGPL) |
| **VictoriaLogs** or **Fluent Bit + OpenSearch** | Log storage and search | Apache-2.0 | Logs with retention tiers (section 5) |
| **Uptime Kuma** | Simple external "is it up" checks | MIT | Plus one commercial or second-region checker so the watcher is not on the same machine |
| **GoAlert** | On-call schedule and escalation | Apache-2.0 | Who is paged and who is next |
| **Sentry** | Error tracking | Functional Source License (source-available, not open source) | Not shipped in the product. Self-hosted GlitchTip (MIT; its repository is on GitLab, so licence to be confirmed) is the compatible alternative |
| **Trivy, Syft, OSV-Scanner, gitleaks, ZAP, cosign** | Scan dependencies, images, secrets; test the running app; sign builds | Apache-2.0 or MIT | In CI on every build |

The product itself ships with a built-in **health page** and a Prometheus metrics endpoint, so a self-hosted customer's IT team can watch it with whatever they already use.

### 3.2 What we watch: the signals that matter

1. **The four golden signals** for every service: latency, traffic, errors, saturation.
2. **Database:** connections used against the limit; longest running transaction; replication slot lag and retained WAL; disk free and growth per day; autovacuum lag and dead rows; transaction-ID age; locks waiting; slowest queries; cache hit ratio.
3. **Jobs:** queue depth, age of the oldest job, failure and retry rates, jobs running longer than their limit.
4. **Business signals that reveal silent failure:** punches per device against the shift roster; payslips generated against employees expected; notifications sent against delivered; imports reconciled against rows.
5. **Cost:** log volume per service per day, metric series count, storage growth per customer, AI spend per customer (section 5).
6. **Money-and-trust checks:** the last proven restore, cross-customer isolation tests, certificate and domain expiry dates.

Alerts follow three rules: **each alert names one human action; each has an owner; anything that pages at night must be actionable and urgent.** Everything else becomes a morning digest (§1.7 rule 10).

---

## 4. Efficient APIs, storage and retrieval: rules a senior engineer applies

These are the reviewer's checklist for every endpoint and query. Each has a measurable test.

1. **One request per screen, bounded.** Every list endpoint has a page limit and uses a cursor (keyset pagination) rather than `OFFSET`. Nothing returns an unbounded list. (The audit found a 100-row clamp that silently truncated payroll: make truncation loud, never silent.)
2. **No N+1.** A query count is asserted in tests for the top 20 endpoints; a test fails if a request issues more queries than its budget.
3. **Select only the columns needed.** No reading a photo column on every audit write (a real finding).
4. **Index for the queries that exist.** Every index starts with the customer id; every foreign key has an index; composite indexes match `WHERE` plus `ORDER BY`; an index review runs against `pg_stat_statements` monthly and unused indexes are dropped (they cost writes and space).
5. **Writes are cheap and batched.** Punches and audit rows are inserted in batches; nothing writes a row when nothing changed (the attendance self-heal wrote millions).
6. **Every outbound call has a timeout, a retry with backoff and jitter, and a circuit breaker.** No unlimited retries (that is how a small outage becomes a big one).
7. **Idempotency keys on every write that can be repeated** (a double click, a mobile retry, a webhook redelivery). The audit's leave-apply race is the pattern to remove.
8. **Heavy work leaves the request.** Payroll, PDFs, imports, exports, OCR and embeddings run as queued jobs with progress, a concurrency cap and a per-customer fair share.
9. **Cache the read that is repeated, never the write that matters**, with a defined expiry and an invalidation rule written down beside it.
10. **Compress and shrink responses.** Compression on, no pretty-printed JSON, fields projected; images resized on upload; PDFs generated once and stored.
11. **Set database timeouts:** `statement_timeout`, `lock_timeout` and `idle_in_transaction_session_timeout` on every application role, so one bad query cannot hold the system.
12. **Row-level security with one transaction per request**, not one per query (a known cost, §2.20).
13. **Ordering and time:** timestamps stored in UTC with the customer's timezone kept as data, never taken from the server (a finding).
14. **Numbers:** money as integer minor units or exact decimals; never floating point; sequences as 64-bit.
15. **Performance is a test, not a hope:** a load test runs on every release against a fixed dataset, with budgets from §2.20 (list ≤ 300 ms, save ≤ 500 ms, 500-employee payroll preview ≤ 10 s) and a much larger dataset for the 50,000-employee case.

For frameworks: Fastify (MIT) is measurably faster than Express and is the natural next step for the API layer; the ORM stays Prisma (Apache-2.0) for standard work with raw SQL or Kysely (MIT) for the few hot paths. Change only where a benchmark shows a gain.

---

## 5. Keeping storage and compute costs from running away

Costs blow up from small, invisible mistakes. Each row is a real class of incident; each has a guard that runs without anyone remembering it.

| Silent cost bomb | How it happens | Guard |
|---|---|---|
| **Logs grow forever** | Docker's default log driver has no size limit; debug logging left on; one noisy line in a loop | Log rotation and size caps on every container (today the Compose file has none); sampling of repeated lines; a per-service daily log volume budget with an alert at 2× |
| **High-cardinality metrics** | A label such as user id or request id creates millions of time series | A series budget per service, checked in CI; ids never used as labels |
| **Retry storms** | An outage triggers unlimited retries which multiply the load and the bill | Backoff with jitter, retry budgets, circuit breakers |
| **A table that only grows** | Audit rows, punches, notifications, chat, embeddings with no retention | Every table created with a retention and roll-up rule; monthly partitions dropped on schedule; a "top 10 tables by growth" report |
| **The disk fills from WAL** | An inactive replication slot, or a stuck archiver, makes Postgres keep every log file | Alert on retained WAL and slot lag; the slot is dropped automatically after a limit; disk-growth forecast alert at 7 days to full |
| **Bloat** | Long transactions stop cleanup; dead rows and indexes swell | Alert on transactions open over 5 minutes; autovacuum tuned per hot table; a monthly bloat report |
| **A query with no index** | Reads the whole table and burns CPU | Slow-query log with an alert; a plan check for new queries in CI |
| **Object storage sprawl** | Every payslip regenerated and stored; exports never deleted; old versions kept forever | Store once, regenerate on demand; lifecycle rules (hot → cold → delete); per-customer quota and cost meter |
| **Egress** | Large downloads and cross-region traffic billed per byte | Signed links with expiry; CDN for static files; region-aware storage; alerts on egress |
| **Backups nobody prunes** | Daily full copies stacked up | Incremental backups with a retention schedule (for example 7 daily, 4 weekly, 12 monthly) and a restore test that proves the newest is usable |
| **AI spend** | An agent loop or an unbounded prompt | A hard `AgentBudget` per customer per day (§2.13), token limits, and an alert at 50% of budget |
| **Idle and orphaned resources** | Test databases, old volumes, forgotten environments | Tags on every resource with an owner and an expiry; a weekly orphan report |
| **The autoscaler that scales the bill** | A traffic spike or bug scales instances without limit | Maximum instance counts and a daily spend cap with a page when it is reached |
| **Cost of dev/test data** | Copies of production kept in many places | Synthetic data for development; production copies only masked and expiring |

**Per-customer cost meter (§1.2.5):** infrastructure, storage, log volume, AI and messaging cost attributed to each customer every day, with an alert on any customer whose cost crosses a share of its revenue. This is also how we notice one customer's runaway automation before it becomes a bill.

---

## 6. Scenario runbooks: the real situations

Each is written as: what it looks like, the first five minutes, the likeliest causes in rank order, what the system does by itself, what a human decides, and how we prevent it. These are grounded in the real incident classes in section 9; the catalogue links the public examples.

### 6.1 The database goes down at 2 a.m.

| | |
|---|---|
| **What it looks like** | Every screen shows errors; health check fails; alerts from the app ("cannot reach database") and from the database itself |
| **First five minutes** | (1) Confirm from a second location so we know it is not our own network. (2) Post a status message automatically. (3) Ask the database host: is the process up, is the disk full, is memory exhausted, did it restart? (4) Read the last lines of its log |
| **Likeliest causes, ranked** | 1. **Disk full** (logs, retained WAL, a runaway table). 2. **Out of memory**: the operating system killed the database process. 3. **Connection exhaustion**: alive but refusing new connections. 4. **A bad migration or a long lock** holding everything. 5. **The host itself** (VM restart, storage fault). 6. **Corruption** after an unclean shutdown (rare) |
| **What the system does by itself** | Restarts the database container once with backoff; if a standby exists and the primary is unreachable, Patroni promotes it (with fencing so two primaries cannot exist, the "split brain" that hurts most); the app switches to read-only mode with a friendly banner and queues writes it can queue (punches keep arriving from devices into a local buffer); a free-disk rescue deletes only clearly safe files (rotated logs) |
| **What a human decides** | Whether to fail over to the replica or restore from backup; whether to accept losing the last few seconds of data if the replica was behind; when to tell customers |
| **Prevent** | Disk, WAL and memory alerts days before; `max_connections` and a pooler; migrations with a lock timeout; a replica; a restore drill proving the recovery time. Recovery targets are RPO ≤ 15 min, RTO ≤ 4 h (§2.16); meeting them needs continuous backup, which we do not have yet |

### 6.2 The disk is full (database, logs or uploads)

Causes ranked: unrotated container logs; a replication slot holding WAL; a table without retention (audit, notifications, punches); temporary files from a huge sort; uploads and generated files. **Auto response:** free known-safe space (rotated logs, temp files); pause non-critical jobs; page. **Human:** decide what to drop or expand. **Prevent:** section 5 (rotation, retention, slot alarms, 7-days-to-full forecast).

### 6.3 The app hangs and "too many connections"

Causes ranked: a leak (code that opens a connection and does not release it); a long transaction; a flood of requests each holding a connection; many separate pools (we have 16 against a limit of 100). **Auto response:** the pooler queues extra requests; sessions idle in a transaction are ended after the timeout; the app sheds load (returns "busy, retry" for low-priority endpoints). **Human:** find the leaking route from the trace. **Prevent:** one shared pool per service, PgBouncer, timeouts, a connection-budget test.

### 6.4 Everything slows down after a deploy

Causes ranked: a new query without an index; an N+1 introduced by the change; a lock held by a migration; a config change. **Auto response:** the release goes to a few customers first; if latency or errors rise, the rollout stops and rolls back by itself. **Human:** decide whether to fix forward. **Prevent:** staged rollouts, load test in CI, expand-then-contract migrations, release freezes around month-end and statutory due dates.

### 6.5 The cache (Valkey) crashes or evicts

Effect: things get slower for a few minutes; nothing is lost because nothing important lives only there (section 2.2). **Auto response:** restart; warm up slowly with one loader per key; if the database strains, switch the affected endpoints to direct reads with lower limits. **Prevent:** stampede protection; a test that turns the cache off in staging every week.

### 6.6 Payroll jobs are stuck; the queue is backed up

Causes ranked: a poison job that keeps failing and retrying; one customer's huge run starving the rest; a dead worker; the database slow. **Auto response:** a job that fails N times goes to a dead-letter queue and stops retrying; fair scheduling across customers; workers restart; the oldest-job-age alert. **Human:** inspect the dead-letter item and decide to fix and replay. **Prevent:** idempotent jobs, concurrency caps, per-customer fair share.

### 6.7 Biometric devices stop reporting, or flood after an outage

Causes ranked: network or power at the site; the device clock wrong; our poller stuck; credentials changed. **Auto response:** a device silent past its normal gap raises an alert to the customer's admin and to us with the last-seen time; when it returns, punches are ingested in date order with de-duplication and clock-skew correction; a gap report is generated for regularisation. **Human (customer):** confirm missing punches. **Prevent:** a separate restartable poller, a local collector at each site, the health screen.

### 6.8 A certificate or domain expires

Classic and entirely avoidable. **Auto response:** renewal is automated and monitored; an alert at 30, 14 and 7 days to a named person. **Prevent:** an inventory of every certificate and domain with owner and expiry date in the monitoring system.

### 6.9 A migration locks a big table

Causes: adding a column with a default or an index on a large table without the safe form. **Auto response:** migrations run with a lock timeout and are cancelled rather than blocking. **Prevent:** the review checklist (add the column empty, backfill in batches, add the index concurrently, switch, then remove the old), a rehearsal against a production-sized copy, and a start-up that **stops** when a migration fails (today it starts anyway).

### 6.10 A wrong payroll, a cross-customer exposure, ransomware or a leaked secret

The five-playbook set in `RESILIENCE-AND-SCALE.md` §1.5 applies. Additionally for a leaked secret: rotate first, investigate second (rotation is a button, not a project: every secret has a documented rotation path).

### 6.11 A cloud or AI bill spike overnight

Causes ranked: a retry storm; a loop in a job or agent; a log or metric explosion; a runaway export; a mis-sized instance. **Auto response:** the spend cap pauses the offending job class and pages; per-customer budgets stop one customer's agent. **Human:** decide whether the spike is legitimate. **Prevent:** section 5.

### 6.12 A third party is down (WhatsApp, SMS, email, government portals)

**Auto response:** queue and retry with a visible "waiting to send" state; fall back to the next channel; never block login on one provider. **Human:** decide whether to extend a customer's deadline note for a statutory filing missed because a portal was down.

### 6.13 The restore drill (run automatically every day)

Restore the newest backup into a scratch database; run integrity checks (row counts of key tables, the isolation tests, a payroll dry run); record "last proven restore" and the time it took. If it fails, that is a page, because a backup that cannot be restored is not a backup (GitLab's 2017 database loss involved several backup methods that turned out not to work).

---

## 7. Self-healing: yes, with brakes

**Verdict: build it, in a narrow and bounded form.** A system that repairs the boring, well-understood failures on its own is what lets a very small team run it. The danger is equally real: automation that acts too eagerly turns a small failure into a large one. Real cases: the 2021 Facebook outage was made worse when an audit tool meant to stop a bad command failed to do so; the 2011 AWS storage incident spread because automatic re-mirroring flooded the network; Knight Capital lost about $440 million in 45 minutes when a deployment left old code active. So self-repair follows a ladder and a set of brakes.

### 7.1 The repair ladder

| Level | Action | Examples | Automatic? |
|---|---|---|---|
| L0 | **Retry with backoff** | A failed message send, a device poll | Always |
| L1 | **Restart** the single failed process | Worker, poller, container | Automatic, limited to N restarts per hour |
| L2 | **Shed load and degrade gracefully** | Read-only banner, queue writes, pause non-critical jobs | Automatic |
| L3 | **Fail over or roll back** | Promote the replica; roll back a bad release | Automatic when the trigger is unambiguous (health check failure after deploy); otherwise a human confirms |
| L4 | **Repair data** | Backfill missing punches, re-run a stuck job, rebuild a cache or a summary table | Automatic **only** if idempotent, has a dry run, and writes an audit record; otherwise proposes and a human approves |
| L5 | **Anything destructive or irreversible** | Deleting data, changing payroll figures, granting access | **Never automatic**: a person decides |

### 7.2 The brakes

1. Every repair is a registered action (Action Registry, §2.2.1) with a risk class, an owner and a rollback.
2. **Blast radius limit:** one repair touches one service or one customer at a time.
3. **Rate limit and cooling-off:** the same repair cannot fire more than N times per hour; if it fires repeatedly, it stops and pages (a repair loop is a signal, not a solution).
4. **Verify after acting:** every repair checks that the symptom cleared; if not, it undoes itself and escalates.
5. **Never repair blind on data:** a person sees the diff before a data repair that changes money or attendance.
6. **A global kill switch** turns all self-repair off at once (§1.7 rule 8).
7. **Every repair is written to a visible log** the customer admin and we can read, and a weekly summary shows what the system fixed, so trust is earned and quirks are noticed.
8. **Learning loop:** each incident either becomes a new automatic repair or a new alert; the postmortem template asks "what would have made this self-repairing?".

### 7.3 Self-healing for customers' data, not only servers

This is where it is a product feature, not an operations tool: missing punches detected and back-filled from the device log; a payroll run whose totals move outside the normal band held for review; a statutory rule change that affects a period flagged with the computed difference; documents whose expiry is near, chased automatically; an integration whose token expired, re-authorised with one tap. All are "detect, fix the safe part, ask about the rest".

---

## 8. Tickets: getting to "done" the moment it lands

**Target:** most tickets need no human effort, and the rest reach a person already solved, with a recommendation. The Helpdesk System design (`FRAPPE-HELPDESK-...`, §18) supplies the intake; this section is the automation behind it, for us as a vendor and for customers.

### 8.1 The pipeline (seconds, not hours)

1. **Ticket lands** by WhatsApp, e-mail, the in-app "report a problem" button (which attaches the trace ID, screen, customer, recent errors and the last configuration change), or voice.
2. **Understand:** classify (bug, how-do-I, data fix, billing, feature request, security), detect language, and link to the customer, the record and any open incident. Duplicate of a known incident? Attach and answer with the status.
3. **Diagnose automatically:** pull the customer's health view (devices, jobs, integrations), the failing request's trace, and the relevant configuration. For "punches missing" it already knows the device was offline 08:10–11:40.
4. **Resolve by tier:**
   - **Tier 0, instant answer** from the knowledge base and the customer's own data ("Your payslip for August is here"), with a link.
   - **Tier 1, safe self-service action** executed through a registered Action with an undo: resend a payslip, re-sync a device, unlock a user, regenerate a document. Sent as "Done. Undo".
   - **Tier 2, needs a decision:** goes to the **Decision Queue** as one screen: the problem in a sentence, the evidence, the recommended fix with its consequences, and Approve / Change / Decline. Nothing else reaches a person.
   - **Tier 3, a bug:** the system writes a reproduction from the trace, drafts a fix with tests as a proposed change, and a human reviews and merges. AI never merges or deploys on its own authority; a canary release and automatic rollback protect production.
5. **Reply:** an immediate acknowledgement with the diagnosis so far, a plain-language answer drafted in the customer's language, sent automatically for Tier 0 and 1 and held for a human send for anything about money, people or legal matters (§1.7 rules 1 and 7).
6. **Close the loop:** ask "did that fix it?"; a "no" reopens with the context; every resolved ticket updates the knowledge base or creates a missing automatic repair.

### 8.2 Measures

First response under one minute; automatic resolution rate (target: most how-do-I and known-fix tickets); human minutes per ticket; reopen rate; tickets per customer per month (rising means a product problem, not a support problem); time from ticket to fix for bugs.

---

## 9. The real-incident catalogue and how every failure class maps to a control

### 9.1 What it is

`docs/official/incident-catalogue/INCIDENTS.csv` is a sourced list of real production incidents and operational problems that other teams hit, gathered by script from public sources and tagged to a failure class. Each row stores only the title, the link, the date and an engagement count: pointers to the source, never copied text. It is not hypothetical: every row has a URL to a real postmortem, a real discussion or a real bug report.

Sources: the curated postmortem list `danluu/post-mortems`; the Kubernetes failure stories; Hacker News stories about outages, postmortems, data loss and surprise bills (Algolia search); highly voted Stack Exchange questions about Postgres, Docker, Node.js, Redis, Prisma and nginx; and the most-discussed issues in the trackers of the tools we use (Prisma, Node.js, Express, node-postgres, PgBouncer, Valkey, Docker, pg-boss, BullMQ, Puppeteer, Prometheus).

**As built 2026-10-03: 4,559 rows**, after a relevance check removed 4,018 rows that matched search words but not failures. By type: 285 curated company postmortems, 580 outage and incident write-ups, 2,365 bug reports from our tools' trackers, 825 high-traffic operational questions and 504 discussions. **About 865 are true incident write-ups**; the rest are real defects and problems from our own stack. The counts per class and a five-row reading list per class are in `incident-catalogue/SUMMARY.md`.

### 9.2 What it is not, said honestly

It is not 10,000 hand-written entries with a bespoke fix each. The owner asked for 10,000 or more; the honest position is that the catalogue is at 4,559 sourced rows today, only about 865 of them full incident write-ups, and it will grow as sources are added (Jepsen analyses, cloud providers' own post-event summaries, GitHub availability reports, Postgres release-note fixes). Failure modes repeat: thousands of incidents collapse into a few dozen classes. The engineering unit is the **class** (section 9.3): each has a detection signal, a prevention and a recovery. The catalogue is the evidence that each class is real. Classification is by keywords and is imprecise; rows tagged "unclassified" need a human. The catalogue grows: every incident we suffer is added by the postmortem template, and the script is re-run monthly.

### 9.3 Failure classes and where we stand (2026-09-30)

| Class | Our control (detect / prevent / recover) | Status today |
|---|---|---|
| F01 Database unavailable or crashed | Standby with fenced failover; restore drill; read-only degrade | **Gap**: single database, no standby, no backup |
| F02 Disk full, WAL or log growth | Rotation, retention, slot alarms, forecast | **Partial**: container log rotation added 2026-10-03; no WAL, slot or disk-growth monitoring yet |
| F03 Connection exhaustion | One pool per service, PgBouncer, timeouts | **Gap**: 16 pools against a limit of 100 |
| F04 Locks and long transactions | Lock and idle timeouts, transaction-age alert | **Gap** |
| F05 Slow queries, missing indexes, N+1 | Query-count tests, slow-query alert, index review | **Partial**: tables too small to tell |
| F06 Migrations and schema changes | Expand-then-contract, rehearsal, stop on failure | **Gap**: starts anyway after a failed migration; no history table |
| F07 Backups, restores, replication | Continuous backup, daily proven restore | **Gap** |
| F08 Cache, Redis, persistence loss | Cache never the record; stampede protection | **Not applicable yet** (no cache); rule adopted |
| F09 Queues, jobs, retries | Queue with dead-letter, idempotency, fair share | **Gap**: timers inside the web process |
| F10 Deploys, config, rollbacks | Staged rollout, automatic rollback, flags | **Partial**: health check and wait-for-healthy-database start order added 2026-10-03; no staged rollout or rollback |
| F11 Network, DNS, TLS, load balancers | Expiry inventory, renewal automation, external checks | **Gap** |
| F12 Memory, CPU, runaway processes | Limits, concurrency caps, queue for heavy work | **Gap**: a browser per payslip, no memory limits |
| F13 Time, clocks, timezones | Store UTC, customer timezone as data, device clock checks | **Partly fixed 2026-09-30** (server timezone); device-clock checks to build |
| F14 Cost and billing surprises | Section 5 guards, per-customer meter | **Gap** |
| F15 Security, secrets, supply chain | Deny-by-default auth, secret rotation, scans in CI | **Partial**: storage and mail closed 2026-09-30; secrets committed; no scans |
| F16 Data loss and corruption | Backups, soft delete, protected cascades, checksums | **Gap**: 157 cascade-delete keys hang off the employee number |
| F17 Third-party and cloud outages | Fallback channels, queue and retry | **Planned** |
| F18 Human error, process, alerting | Runbooks, on-call, blameless postmortems | **Partial**: runbooks written and a health route exists; no alerting or on-call yet |
| F19 Numbers, encoding, edge cases | Integer money, 64-bit sequences, property tests | **Partial** |
| F20 Concurrency and consistency bugs | Idempotency keys, optimistic concurrency, isolation tests | **Gap**: leave-apply race found |
| F21 Hardware, power, physical | Second location, immutable off-site backups | **Gap**: one machine |
| F22 Scale, capacity, traffic spikes | Load tests, quotas, capacity model | **Gap**: first wall at about 45 customers as built |
| F23 Database maintenance debt (vacuum, bloat, transaction-ID wraparound) | Autovacuum tuning and alerts, transaction-age alert, monthly bloat report, partition drops instead of mass deletes | **Gap**: no monitoring; added after the sources showed it is one of the most common silent Postgres failures |
| F24 General incident report | Read, then assign to a class (or create one) | A catalogue label, not a control |

The counts of catalogue rows per class, and the sample of rows for each, are in `incident-catalogue/SUMMARY.md`.

### 9.4 The postmortem template for our own incidents (blameless)

What the customer saw; timeline with times; detection (who noticed, how long it took); root cause and contributing causes; what made it worse; what was fixed and how we verified; **what would have made this self-repairing or never happen**; new alert, new test, new runbook line; the failure class it belongs to; a row appended to the catalogue.

---

## 10. Engineering standards for efficient and secure code

What a senior engineer at a large company would insist on before shipping, adapted to a small team:

1. **Review:** every change reviewed by a second person or, until there is one, by the automated review pass plus a self-review checklist; nothing touches payroll, isolation or migrations without a test.
2. **Gates in CI:** type check, unit and integration tests, the route enumeration test (no unlisted public route), the cross-customer isolation tests, the query-budget tests, licence and SBOM scan, secret scan (gitleaks), dependency scan (Trivy or OSV-Scanner), image scan, and a static analysis pass.
3. **Threat model per System** before build: what an attacker, a curious employee or a mistaken user could do.
4. **Least privilege:** the application role cannot bypass isolation, cannot drop tables, cannot read credential columns; containers run as non-root; secrets come from a secrets store, not files in git; every secret has a rotation runbook.
5. **Progressive delivery:** feature flags for rollout, canary customers first, automatic rollback, and release freezes around statutory dates.
6. **Chaos and game days:** each quarter, deliberately kill the database, the cache, a worker and a device link in staging and confirm the runbooks and self-repair behave; the restore drill runs daily.
7. **SLOs and error budgets:** published targets (§2.16). When the budget is spent, feature work stops until reliability recovers.
8. **Data safety:** soft delete and protected cascades for people and payroll; checksums on stored documents; immutable, off-site backups.
9. **Observability by default:** a new endpoint or job cannot be merged without a metric, a log line with the trace ID, and an alert or an explicit "no alert needed".
10. **Documentation that runs:** runbooks stored as code where possible, tested in the game days.

---

## 11. The small-team operating model

**Who does what.**

| Role | Work | Time on rote work |
|---|---|---|
| **Founder / decider** | The Decision Queue, pricing, priorities, hiring, the weekly reliability and cost review | Near zero |
| **One or two engineers** | Build, review, fix bugs proposed by the system; a rotating on-call that is woken only by pages that need a human | Small: the system does the first response |
| **Statutory reviewer (retainer)** | Monthly rule review (§6.2), sign-off on rule changes | Scheduled |
| **Customer success (one person)** | Onboarding of larger customers, renewals, the conversations that need a human | Not tickets |
| **Everything else** | Automated: monitoring, first response, safe repairs, support Tier 0 and 1, backups, restore drills, reports | Automated |

**The weekly rhythm.** Monday: open the tripwire page (`RESILIENCE-AND-SCALE.md` §1.6) and the cost report; review what the system repaired on its own; clear the Decision Queue; pick one class from section 9.3 to close. Every incident feeds the catalogue and either a new repair or a new alert.

**The rule that keeps the team small:** a repeated human action is a bug in the system. If a person does the same thing twice, it becomes a registered Action, a runbook step or an automatic repair.

**What must not be automated away:** decisions about money, people's pay, deletion of data, legal notices and security incidents. The machines prepare; a person decides.
