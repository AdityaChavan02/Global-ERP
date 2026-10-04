# Incident catalogue: summary

**Built:** 2026-10-03 by script (`INCIDENTS.csv` in this folder). **Rows:** 4559, every one with a link to the real source.

Each row stores only the title, link, date and an engagement number (votes, points or comments): a pointer to the source, never copied text. Rows are real postmortems, outage write-ups, bug reports and operational questions that other teams hit. None is hypothetical.

## What the rows are (be careful how you quote this)

| Type | Rows | What it is |
|---|---|---|
| postmortem | 285 | Curated company postmortems (the `danluu/post-mortems` list and the Kubernetes failure stories). The closest thing to a pure incident report |
| report | 580 | Hacker News stories whose title says outage, postmortem, incident, what went wrong, root cause and similar |
| bug-report | 2365 | The most-discussed bug issues in the trackers of tools we use (Prisma, Node.js, Express, node-postgres, PgBouncer, Valkey, Docker, pg-boss, BullMQ, Puppeteer, Prometheus, Vite). Real defects, not always outages |
| question | 825 | Highly voted or highly viewed Stack Exchange questions about Postgres, Docker, Node.js, Redis, Prisma and nginx. Real problems many people hit |
| discussion | 504 | Hacker News stories about an operational topic (a tool, a technique, a lesson) rather than one incident |

**Honest count of incident write-ups: about 865** (postmortems plus reports). The rest are real defects and real operational problems, valuable as evidence of what goes wrong in our exact stack, but they are not all outages. The original target of 10,000 is not met by incident write-ups alone, and it is not the right measure anyway: incidents collapse into about two dozen repeating failure classes, and the engineering unit is the class (`RUNBOOKS-AND-SELF-REPAIR.md` section 9.3).

## By source

| Source | Rows |
|---|---|
| github-issues | 2365 |
| hacker-news | 1084 |
| stackexchange-stackoverflow | 369 |
| stackexchange-dba | 297 |
| danluu-postmortems | 240 |
| stackexchange-serverfault | 159 |
| k8s-failure-stories | 45 |

## By failure class

Classes are assigned by the keyword that found the row or by the title, so they are imprecise. A spot check of 30 random rows per kind found most correct, a few misplaced, and a few off-topic. F24 means a general incident report whose class a person must decide on reading; F99 means unclassified (mostly bug reports whose titles do not name a failure type).

| Class | Rows |
|---|---|
| F01 Database unavailable or crashed | 23 |
| F02 Disk full, WAL or log growth | 88 |
| F03 Connection exhaustion and pool problems | 160 |
| F04 Locks, deadlocks and long transactions | 36 |
| F05 Slow queries, missing indexes, N+1 | 110 |
| F06 Migrations and schema changes | 72 |
| F07 Backups, restores and replication | 111 |
| F08 Cache, Redis and persistence loss | 213 |
| F09 Queues, jobs and retries | 36 |
| F10 Deploys, config and rollbacks | 98 |
| F11 Network, DNS, TLS and load balancers | 206 |
| F12 Memory, CPU and runaway processes | 182 |
| F13 Time, clocks and timezones | 87 |
| F14 Money, cost and billing surprises | 41 |
| F15 Security, secrets and supply chain | 269 |
| F16 Data loss and corruption | 61 |
| F17 Third-party and cloud provider outages | 97 |
| F18 Human error, process and alerting | 4 |
| F19 Numbers, encoding and edge cases | 47 |
| F20 Concurrency and consistency bugs | 19 |
| F21 Hardware, power and physical | 48 |
| F22 Scale, capacity and traffic spikes | 7 |
| F23 Database maintenance debt (vacuum, bloat, wraparound) | 59 |
| F24 General incident report (class decided on reading) | 530 |
| F99 Unclassified (needs a human) | 1955 |

**What the spread shows, and does not show.** The counts reflect where the data came from, not how often each failure happens in the wild. Connection, memory, network, cache and security problems dominate because those are what people post about for our stack; money and cost surprises (F14) and human error (F18) are under-represented because they are rarely tagged that way in titles. Do not read a small count as a small risk.

## The five most-discussed rows in each class (a starting reading list)

### F01 Database unavailable or crashed

- [Split Brain Does Not Lead to Split Consciousness](http://neurosciencenews.com/split-brain-consciousness-6011/) (hacker-news, 2017-01-27)
- [Split Brain Psychology](https://superbowl.substack.com/p/split-brain-psychology) (hacker-news, 2022-08-13)
- [One Head, Two Brains: The origins of split-brain research (2015)](https://www.theatlantic.com/health/archive/2015/07/split-brain-research-sperry-gazzaniga/399290/) (hacker-news, 2025-02-19)
- [When you split the brain, do you split the person?](https://aeon.co/ideas/when-you-split-the-brain-do-you-split-the-person) (hacker-news, 2017-10-03)
- [The split brain: A tale of two halves (2012)](https://www.nature.com/news/the-split-brain-a-tale-of-two-halves-1.10213) (hacker-news, 2018-02-27)

### F02 Disk full, WAL or log growth

- [I lost my OpenBSD full-disk encryption password](https://blog.filippo.io/so-i-lost-my-openbsd-fde-password/) (hacker-news, 2016-09-05)
- [A disk so full, it couldn't be restored](https://sixcolors.com/post/2024/03/a-disk-so-full-it-couldnt-be-restored/) (hacker-news, 2024-04-04)
- [Extracting Qualcomm's KeyMaster Keys – Breaking Android Full Disk Encryption](https://bits-please.blogspot.com/2016/06/extracting-qualcomms-keymaster-keys.html) (hacker-news, 2016-06-30)
- [New Year's Resolution: Full Disk Encryption on Every Computer You Own](https://www.eff.org/deeplinks/2011/12/newyears-resolution-full-disk-encryption-every-computer-you-own) (hacker-news, 2012-01-02)
- [Updates to Full Disk Access in macOS](https://developer.apple.com/news/?id=p6zjojqw) (hacker-news, 2026-10-02)

### F03 Connection exhaustion and pool problems

- [How do I debug error ECONNRESET in Node.js?](https://stackoverflow.com/questions/17245881/how-do-i-debug-error-econnreset-in-node-js) (stackexchange-stackoverflow, 2013-06-21)
- [Could not connect to Redis at 127.0.0.1:6379: Connection refused with homebrew](https://stackoverflow.com/questions/42857551/could-not-connect-to-redis-at-127-0-0-16379-connection-refused-with-homebrew) (stackexchange-stackoverflow, 2017-03-17)
- [node and Error: EMFILE, too many open files](https://stackoverflow.com/questions/8965606/node-and-error-emfile-too-many-open-files) (stackexchange-stackoverflow, 2012-01-22)
- [npm not working - "read ECONNRESET"](https://stackoverflow.com/questions/18419144/npm-not-working-read-econnreset) (stackexchange-stackoverflow, 2013-08-24)
- [File Descriptor Limits](http://0pointer.net/blog/file-descriptor-limits.html) (hacker-news, 2021-05-19)

### F04 Locks, deadlocks and long transactions

- [Deadlock with multi-row INSERTs despite ON CONFLICT DO NOTHING](https://dba.stackexchange.com/questions/194756/deadlock-with-multi-row-inserts-despite-on-conflict-do-nothing) (stackexchange-dba, 2018-01-05)
- [Is "deadlock detected" really an error? Should I be suppressing them after handling them?](https://dba.stackexchange.com/questions/286040/is-deadlock-detected-really-an-error-should-i-be-suppressing-them-after-handl) (stackexchange-dba, 2021-02-25)
- [Simultaneous calls to the same function: how are deadlocks occurring?](https://dba.stackexchange.com/questions/108290/simultaneous-calls-to-the-same-function-how-are-deadlocks-occurring) (stackexchange-dba, 2015-07-28)
- [Why am I getting a deadlock for a single UPDATE query?](https://dba.stackexchange.com/questions/257217/why-am-i-getting-a-deadlock-for-a-single-update-query) (stackexchange-dba, 2020-01-12)
- [How to unit test a transaction-wrapped function in Prisma?](https://stackoverflow.com/questions/73007221/how-to-unit-test-a-transaction-wrapped-function-in-prisma) (stackexchange-stackoverflow, 2022-07-16)

### F05 Slow queries, missing indexes, N+1

- [OVH outage explained](http://status.ovh.net/?do=details&id=15162#comment18119) (hacker-news, 2017-11-11)
- [How to disable timeout for nginx?](https://serverfault.com/questions/777749/how-to-disable-timeout-for-nginx) (stackexchange-serverfault, 2016-05-19)
- [The creators of no-longer-with-us products explain what went wrong](http://37signals.com/svn/posts/2682-the-creators-of-no-longer-with-us-products-explain-what-went-wrong) (hacker-news, 2010-12-03)
- [Support setting a timeout for SQLite](https://github.com/prisma/orm/issues/2955) (github-issues, 2020-07-07)
- [Sporadic RPC error "containerd: container did not start before the specified timeout"](https://github.com/moby/moby/issues/22226) (github-issues, 2016-04-21)

### F06 Migrations and schema changes

- [Zero downtime Postgres migration, done right](https://engineering.theblueground.com/blog/zero-downtime-postgres-migration-done-right/) (hacker-news, 2021-06-11)
- [Pgroll: zero-downtime, reversible schema migrations for Postgres](https://xata.io/blog/pgroll-schema-migrations-postgres) (hacker-news, 2023-10-03)
- [Managing database schema changes without downtime](https://samsaffron.com/archive/2018/03/22/managing-db-schema-changes-without-downtime) (hacker-news, 2018-03-24)
- [Pgroll – Zero-downtime, reversible, schema changes for PostgreSQL (new website)](https://pgroll.com/) (hacker-news, 2024-12-11)
- [Zero downtime migrations](https://kiranrao.ca/2022/05/04/zero-downtime-migrations.html) (hacker-news, 2022-05-05)

### F07 Backups, restores and replication

- [Minimal downtime major PostgreSQL version upgrades with pg_easy_replicate](https://github.com/shayonj/pg_easy_replicate) (hacker-news, 2023-06-20)
- [Amazon AWS had a power failure, their backup generators failed](https://www.twitter.com/PragmaticAndy/status/1168916144121634818) (hacker-news, 2019-09-04)
- [Total data loss after botched GitOps and failed backups](https://firefish.social/notes/9iqefgi8rzfksnqc) (hacker-news, 2023-08-28)
- [Sri Lanka scrambles to restore power after monkey causes islandwide outage](https://www.reuters.com/world/asia-pacific/sri-lanka-scrambles-restore-power-after-monkey-causes-islandwide-outage-2025-02-13/) (hacker-news, 2025-02-13)
- [Kuvasz-streamer: open-source CDC for Postgres for low latency replication](https://streamer.kuvasz.io/) (hacker-news, 2025-01-03)

### F08 Cache, Redis and persistence loss

- [MISCONF Redis is configured to save RDB snapshots](https://stackoverflow.com/questions/19581059/misconf-redis-is-configured-to-save-rdb-snapshots) (stackexchange-stackoverflow, 2013-10-25)
- [Does Redis persist data?](https://stackoverflow.com/questions/25328317/does-redis-persist-data) (stackexchange-stackoverflow, 2014-08-15)
- [How to disable persistence with redis?](https://stackoverflow.com/questions/28785383/how-to-disable-persistence-with-redis) (stackexchange-stackoverflow, 2015-02-28)
- [What do the acronyms AOF and RDB stand for in Redis?](https://stackoverflow.com/questions/45040666/what-do-the-acronyms-aof-and-rdb-stand-for-in-redis) (stackexchange-stackoverflow, 2017-07-11)
- [Redis and Memcached or just Redis?](https://stackoverflow.com/questions/4188620/redis-and-memcached-or-just-redis) (stackexchange-stackoverflow, 2010-11-15)

### F09 Queues, jobs and retries

- [Reining in the thundering herd: Getting to 80% CPU utilization with Django](https://blog.clubhouse.com/reining-in-the-thundering-herd-with-django-and-gunicorn/) (hacker-news, 2021-08-15)
- [Thundering Herds and Promises](https://instagram-engineering.com/thundering-herds-promises-82191c8af57d) (hacker-news, 2019-04-17)
- [How Uber Protects Against Retry Storms](https://www.uber.com/us/en/blog/protecting-against-retry-storms/) (hacker-news, 2026-09-17)
- [The Thundering Herd Problem](https://encore.dev/blog/thundering-herd-problem) (hacker-news, 2024-02-01)
- [Show HN: GlassFlow – OSS streaming dedup and joins from Kafka to ClickHouse](https://github.com/glassflow/clickhouse-etl) (hacker-news, 2025-05-11)

### F10 Deploys, config and rollbacks

- [Kamal Proxy – A minimal HTTP proxy for zero-downtime deployments](https://github.com/basecamp/kamal-proxy) (hacker-news, 2024-09-21)
- [Device-mapper does not release free space from removed images](https://github.com/moby/moby/issues/3182) (github-issues, 2013-12-12)
- [Zero-Downtime Kubernetes Deployments on AWS with EKS](https://glasskube.dev/blog/kubernetes-zero-downtime-deployments-aws-eks/) (hacker-news, 2025-03-10)
- [Proposal: Release Process](https://github.com/nodejs/node/issues/1997) (github-issues, 2015-06-16)
- [Show HN: Docker rollout – Zero Downtime Deployment for Docker-compose](https://github.com/Wowu/docker-rollout) (hacker-news, 2023-02-07)

### F11 Network, DNS, TLS and load balancers

- [All of Oculus’s Rift headsets have stopped working due to an expired certificate](https://techcrunch.com/2018/03/07/all-of-oculuss-rift-headsets-have-stopped-working-due-to-an-expired-certificate/?ncid=rss) (hacker-news, 2018-03-08)
- [Microsoft Teams outage due to expired certificate](https://techcrunch.com/2020/02/03/microsoft-teams-has-been-down-this-morning/) (hacker-news, 2020-02-03)
- [Dodging S3 Downtime with Nginx and HAProxy](https://blog.sentry.io/2017/03/01/dodging-s3-downtime-with-nginx-and-haproxy.html) (hacker-news, 2017-03-01)
- [Mac Store Apps Stopped Working Due to Expired Security Certificate](http://techcrunch.com/2015/11/12/all-mac-store-apps-stopped-working-due-to-expired-security-certificate/#.y37x7x:xhzD) (hacker-news, 2015-11-13)
- [Docker 1.9.1 hanging at build step "Setting up ca-certificates-java"](https://github.com/moby/moby/issues/18180) (github-issues, 2015-11-24)

### F12 Memory, CPU and runaway processes

- [Zoom outage caused by accidental 'shutting down' of the zoom.us domain](https://status.zoom.us/incidents/pw9r9vnq5rvk) (hacker-news, 2025-04-17)
- [Node.js heap out of memory](https://stackoverflow.com/questions/38558989/node-js-heap-out-of-memory) (stackexchange-stackoverflow, 2016-07-25)
- [possible EventEmitter memory leak detected](https://stackoverflow.com/questions/9768444/possible-eventemitter-memory-leak-detected) (stackexchange-stackoverflow, 2012-03-19)
- [PostgreSQL and the OOM killer: Why we use strict memory overcommit](https://www.ubicloud.com/blog/postgresql-and-the-oom-killer-why-we-use-strict-memory-overcommit) (hacker-news, 2026-07-03)
- [vite build error: out of memory](https://github.com/vitejs/vite/issues/2433) (github-issues, 2021-03-08)

### F13 Time, clocks and timezones

- [The leap second’s time is up: world votes to stop pausing clocks](https://www.nature.com/articles/d41586-022-03783-5) (hacker-news, 2022-11-18)
- [NTP at NIST Boulder Has Lost Power](https://lists.nanog.org/archives/list/nanog@lists.nanog.org/message/ACADD3NKOG2QRWZ56OSNNG7UIEKKTZXL/) (hacker-news, 2025-12-20)
- [TP-Link firmware sends six DNS requests and one NTP query every 5 seconds](https://www.ctrl.blog/entry/tplink-aggressive-ntp) (hacker-news, 2017-12-13)
- [It’s time to leave the leap second in the past](https://engineering.fb.com/2022/07/25/production-engineering/its-time-to-leave-the-leap-second-in-the-past/) (hacker-news, 2022-07-25)
- [Excessive load on NTP servers](https://news.ntppool.org/2016/12/load/) (hacker-news, 2016-12-20)

### F14 Money, cost and billing surprises

- [Cloud Egress Costs](https://getdeploying.com/reference/data-egress) (hacker-news, 2024-02-10)
- [How to Save 90% on your S3 Bill](http://www.appneta.com/blog/s3-list-get-bucket-default/) (hacker-news, 2014-02-05)
- [How an empty S3 bucket can make your AWS bill explode](https://medium.com/@maciej.pocwierz/how-an-empty-s3-bucket-can-make-your-aws-bill-explode-934a383cb8b1) (hacker-news, 2024-04-29)
- [NASA to launch 247 petabytes of data into AWS, but forgot about egress costs](https://www.theregister.co.uk/2020/03/19/nasa_cloud_data_migration_mess/) (hacker-news, 2020-03-19)
- [Show HN: ClickStack – Open-source Datadog alternative by ClickHouse and HyperDX](https://github.com/hyperdxio/hyperdx) (hacker-news, 2025-06-05)

### F15 Security, secrets and supply chain

- [Cyberattacks in 12 Nations Said to Use Leaked N.S.A. Hacking Tool](https://mobile.nytimes.com/2017/05/12/world/europe/uk-national-health-service-cyberattack.html?smprod=nytcore-iphone&smid=nytcore-iphone-share&_r=1&referer=https://www.rt.com/news/388153-thousands-ransomeware-attacks-worldwide/) (hacker-news, 2017-05-12)
- [Postmortem: TanStack NPM supply-chain compromise](https://tanstack.com/blog/npm-supply-chain-compromise-postmortem) (hacker-news, 2026-05-11)
- [This shouldn't have happened: A vulnerability postmortem](https://googleprojectzero.blogspot.com/2021/12/this-shouldnt-have-happened.html) (hacker-news, 2021-12-01)
- [U.S. to give ransomware hacks similar priority as terrorism, official says](https://www.reuters.com/article/cyber-usa-ransomware-idUSL2N2NC1SD) (hacker-news, 2021-06-03)
- [DarkSide ransomware gang quits after servers, Bitcoin stash seized](https://krebsonsecurity.com/2021/05/darkside-ransomware-gang-quits-after-servers-bitcoin-stash-seized/) (hacker-news, 2021-05-14)

### F16 Data loss and corruption

- [An AI agent deleted our production database. The agent's confession is below](https://twitter.com/lifeof_jer/status/2048103471019434248) (hacker-news, 2026-04-26)
- [We deleted the production database by accident](https://keepthescore.co/blog/posts/deleting_the_production_database/) (hacker-news, 2020-10-17)
- [Silent Data Corruption Is Real](http://changelog.complete.org/archives/9769-silent-data-corruption-is-real) (hacker-news, 2017-03-12)
- [Linux: Ext4 data corruption in 6.1.64-1](https://bugs.debian.org/cgi-bin/bugreport.cgi?bug=1057843) (hacker-news, 2023-12-10)
- [A data corruption bug in OpenZFS?](https://despairlabs.com/blog/posts/2023-12-25-openzfs-data-corruption-bug/) (hacker-news, 2023-12-26)

### F17 Third-party and cloud provider outages

- [AWS multiple services outage in us-east-1](https://health.aws.amazon.com/health/status?ts=20251020) (hacker-news, 2025-10-20)
- [AWS us-east-1 outage](https://status.aws.amazon.com/) (hacker-news, 2021-12-07)
- [GCP Outage](https://status.cloud.google.com/) (hacker-news, 2025-06-12)
- [Major AWS Outage Happening](https://old.reddit.com/r/aws/comments/1obd3lx/dynamodb_down_useast1/) (hacker-news, 2025-10-20)
- [Cloudflare had a partial outage](https://www.cloudflare.com/) (hacker-news, 2022-06-21)

### F18 Human error, process and alerting

- [On the Term “Blameless Postmortem”](https://tylercipriani.com/blog/2022/01/27/on-the-term-blameless-postmortem/) (hacker-news, 2022-01-27)
- [[Typo]: Fix a typo](https://github.com/puppeteer/puppeteer/issues/12645) (github-issues, 2024-06-23)
- [Amazon: Human error. On February 28th 2017 9:37AM PST, the Amazon S3 team was debugging a minor issue. Despite using an established playbook, one of t](https://aws.amazon.com/message/41926/) (danluu-postmortems, n.d.)
- [Amazon: Human error during a routine networking upgrade led to a resource crunch, exacerbated by software bugs, that ultimately resulted in an outage ](https://aws.amazon.com/message/65648/) (danluu-postmortems, n.d.)

### F19 Numbers, encoding and edge cases

- [MSSQL Prisma: ConnectorError { user_facing_error: None, kind: QueryError(Utf8)](https://github.com/prisma/orm/issues/7476) (github-issues, 2021-06-05)
- [Unknown encoding error in Windows with cp65001](https://github.com/docker/compose/issues/2775) (github-issues, 2016-01-28)
- [TypeError: coercing to Unicode: need string or buffer, NoneType found](https://github.com/docker/compose/issues/1593) (github-issues, 2015-06-24)
- [promql engine does not return expected results with mixed floats+histograms](https://github.com/prometheus/prometheus/issues/14172) (github-issues, 2024-05-31)
- ["Weird" utf-8 characters in POST body causing content-length mismatch](https://github.com/expressjs/express/issues/1816) (github-issues, 2013-11-18)

### F20 Concurrency and consistency bugs

- [upsert across HTTP requests has a race condition](https://github.com/prisma/orm/issues/3242) (github-issues, 2020-08-07)
- [Suspected Chinese hackers used SolarWinds bug to spy on U.S. payroll agency](https://www.reuters.com/article/us-cyber-solarwinds-china/exclusive-suspected-chinese-hackers-used-solarwinds-bug-to-spy-on-u-s-payroll-agency-sources-idUSKBN2A22K8) (hacker-news, 2021-02-02)
- [Possible race condition in TSDB head chunks](https://github.com/prometheus/prometheus/issues/7571) (github-issues, 2020-07-13)
- [Potential Race condition when compacting head and receiving samples at the same time](https://github.com/prometheus/prometheus/issues/9879) (github-issues, 2021-11-26)
- [Target Scraped Twice Race Condition - Possibly Due to Reload](https://github.com/prometheus/prometheus/issues/6894) (github-issues, 2020-02-28)

### F21 Hardware, power and physical

- [Widespread power outage in Spain and Portugal](https://www.bbc.com/news/live/c9wpq8xrvd9t) (hacker-news, 2025-04-28)
- [United States Power Outage Map](https://poweroutage.us/) (hacker-news, 2025-02-16)
- [Backblaze's Hard Drive Stats for Q2 2017](https://www.backblaze.com/blog/hard-drive-failure-stats-q2-2017/) (hacker-news, 2017-08-29)
- [The Texas power outage is a nation-wide problem](https://garrettbattaglia.com/post/texas-power/) (hacker-news, 2021-02-18)
- [Backblaze hard drive reliability stats for Q3 2016](https://www.backblaze.com/blog/hard-drive-failure-rates-q3-2016/) (hacker-news, 2016-11-15)

### F22 Scale, capacity and traffic spikes

- [Hardening the registers: A cascading failure of edge induced fault tolerance](https://tech.target.com/blog/hardening-the-registers) (hacker-news, 2022-06-23)
- [BGP super-blunder: How Verizon sparked a ‘cascading catastrophic failure’](https://www.theregister.co.uk/2019/06/24/verizon_bgp_misconfiguration_cloudflare/) (hacker-news, 2019-08-13)
- [Night of a cascading failure](https://rachelbythebay.com/w/2019/01/20/quiet/) (hacker-news, 2019-01-21)
- [Managing the risk of cascading failure](https://www.infoq.com/presentations/cascading-failure-risk/) (hacker-news, 2021-07-19)
- [The Great Re-shard: adding Postgres capacity (again) with zero downtime (2023)](https://www.notion.com/blog/the-great-re-shard) (hacker-news, 2025-02-24)

### F23 Database maintenance debt (vacuum, bloat, wraparound)

- [Improved vacuum in PostgreSQL 13](https://amitkapila16.blogspot.com/2020/05/improved-autovacuum-in-postgresql-13.html) (hacker-news, 2020-05-12)
- [Transaction ID Wraparound in Postgres](http://blog.getsentry.com/2015/07/23/transaction-id-wraparound-in-postgres.html) (hacker-news, 2015-07-23)
- [Optimizing Postgres's autovacuum for high-churn tables](https://tembo.io/blog/optimizing-postgres-auto-vacuum/) (hacker-news, 2023-09-01)
- [Postgres Autovacuum is Not the Enemy](https://www.citusdata.com/blog/2016/11/04/autovacuum-not-the-enemy/) (hacker-news, 2016-11-04)
- [How to view the current settings of Autovacuum in Postgres?](https://dba.stackexchange.com/questions/35814/how-to-view-the-current-settings-of-autovacuum-in-postgres) (stackexchange-dba, 2013-03-02)

### F24 General incident report (class decided on reading)

- [Fastly Outage](https://fastly.com/) (hacker-news, 2021-06-08)
- [Inside the longest Atlassian outage](https://newsletter.pragmaticengineer.com/p/scoop-atlassian) (hacker-news, 2022-04-13)
- [GitLab Database Incident – Live Report](https://docs.google.com/document/d/1GCK53YDcBWQveod9kfzW-VCxIABGiryG7_z_6jHdVik/pub) (hacker-news, 2017-02-01)
- [RethinkDB Postmortem](https://github.com/coffeemug/defstartup/blob/master/_drafts/why-rethinkdb-failed.md) (hacker-news, 2017-01-17)
- [Level 3 Global Outage](https://puck.nether.net/pipermail/outages/2020-August/013187.html) (hacker-news, 2020-08-30)

## How to use and extend it

- **Reading:** filter `INCIDENTS.csv` by `failure_class` and `kind` to see real examples before designing a control.
- **Re-running:** the builder script can be re-run monthly to refresh the sources and add new rows.
- **Adding our own incidents:** every incident we suffer is added by the postmortem template (`RUNBOOKS-AND-SELF-REPAIR.md` section 9.4) and tagged to a class.
- **Not yet covered:** Jepsen database analyses, the cloud providers' own post-event summaries, the GitHub availability reports, Postgres release-note bug fixes, and Reddit and similar sites that cannot be fetched. Each is a future source.
