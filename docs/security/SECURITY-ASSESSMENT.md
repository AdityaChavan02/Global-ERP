# Security assessment register

Assessed 2026-11-28 against the three scenario packs supplied by the owner (merged into 450 checks). This is a developer review with automated attack tests, not an independent penetration test, and it does not claim the product is completely secure.

## How to read it

| Status | Meaning |
|---|---|
| Fixed | A weakness was found and changed. Where a test ID is given (for example F7), scripts/security-test.sh proves it on a throwaway copy. |
| Pass (code review) | The control was found by reading code or configuration. Not proven at run time. |
| Gap (open) | Not met. Severity given. |
| Needs check | Depends on the hosting setup or a test not yet run. |
| Owner action | A decision or process only the owner can supply. |
| Not applicable | The feature does not exist in this product. |

## Totals

| Status | Checks |
|---|---|
| Fixed | 69 |
| Pass (code review) | 117 |
| Gap (open) | 61 |
| Needs check | 63 |
| Owner action | 30 |
| Not applicable | 110 |

Run the tests after every build: `bash scripts/security-test.sh`. Items waiting for the owner are in [PARKED-FOR-OWNER.md](PARKED-FOR-OWNER.md).

## Identity, Authentication & Account Lifecycle

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 1 | Are public routes and APIs protected by default-deny authentication, with explicit public-route exceptions? | Fixed | Every route listed (579). Open ones: sign-in, password reset, token links, candidate forms, device feed. Unused open endpoint removed; AI query route off. Attack test U1-U3. |
| 2 | Are login, registration, recovery, verification, and account-linking flows consistent across web, mobile, and API clients? | Pass (code review) | One server API for web and phone; same sign-in, reset and second-step paths. |
| 3 | Are passwords stored using an approved adaptive password-hashing scheme with unique salts and current parameters? | Fixed | bcrypt, unique salts; cost raised 10 to 12 for new passwords. |
| 4 | Are password policy, breached-password screening, and password-change controls proportionate to account risk? | Fixed | Minimum 10, common and name-based passwords refused, current password required to change. Forced change online for guessable ones. Breached-password list service not used. Test P2, P3. LIVE ACCOUNTS: see parked item P1. |
| 5 | Are login and recovery responses resistant to account enumeration through content, status codes, and timing? | Fixed | Same message and timing for unknown email; reset request answers at once. Test A1. |
| 6 | Are authentication attempts throttled across account, IP, device, tenant, and network dimensions? | Fixed | Limits per address+account, per account and per address; reset endpoints limited. In memory: one server instance only. Test R1. |
| 7 | Are password-reset tokens high entropy, single-use, short-lived, account-bound, and invalidated after credential changes? | Fixed | 6-digit code now dies after 5 guesses, one live code, 15 minutes, sessions ended after reset. Test P1. |
| 8 | Are magic links bound to the intended account, browser/session context where appropriate, and a single redemption? | Not applicable | No magic links for sign-in. |
| 9 | Are email and phone changes verified through the old and new channels where appropriate? | Gap (open) | Low. Email and phone changes are made by HR and audited; no confirmation to the old address. |
| 10 | Do account recovery and support-assisted recovery require auditable, risk-based proof of identity? | Gap (open) | Low. Recovery is by emailed code or admin reset (recorded); no written identity-proof procedure (owner). |
| 11 | Are MFA enrollment, removal, reset, and factor replacement protected against downgrade and recovery abuse? | Pass (code review) | Second step reset only by access administrator and audited; setup needs the password-proof token. |
| 12 | Are TOTP, SMS, email, push, and backup-code flows rate-limited and replay-resistant? | Fixed | Wrong codes now locked per account (5 in 15 minutes); codes single use; recovery codes single use and hashed. |
| 13 | Are phishing-resistant factors such as passkeys/WebAuthn supported for high-risk accounts where appropriate? | Gap (open) | Low. No passkeys yet; authenticator app is available. |
| 14 | Are WebAuthn challenges, origins, RP IDs, user handles, signatures, and credential ownership validated correctly? | Not applicable | No WebAuthn. |
| 15 | Are OAuth/OIDC issuer, audience, nonce, state, PKCE, redirect URI, and authorization-code exchange validated? | Not applicable | No OAuth or OIDC sign-in. |
| 16 | Are SAML signatures, issuer, audience, recipient, destination, time conditions, and replay protections validated? | Not applicable | No SAML. |
| 17 | Are identity-provider account linking and just-in-time provisioning protected against email-claim confusion? | Not applicable | No identity-provider linking. |
| 18 | Are disabled, suspended, deleted, or risk-locked accounts blocked consistently across all entry points? | Fixed | Sign-in never checked employment: exited staff could log in (1 live login affected). Now refused at sign-in, refresh and every request. Test A2, S7. |
| 19 | Are authentication secrets and recovery codes excluded from logs, analytics, crash reports, and client telemetry? | Pass (code review) | No passwords or codes in logs; audit entries mask secrets. |
| 20 | Are identity lifecycle events auditable, attributable, alertable, and reversible where appropriate? | Fixed | Sign-in failures and refusals now recorded; password and second-step events were already. |

## Sessions, Tokens & Browser Security

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 21 | Are session identifiers rotated after login, MFA completion, privilege elevation, and other trust transitions? | Pass (code review) | New tokens on every sign-in and refresh. |
| 22 | Does logout invalidate the server-side session and associated refresh tokens rather than only clearing client state? | Pass (code review) | Logout deletes the stored refresh token; access token expires within 15 minutes. |
| 23 | Are sessions revoked after password reset, MFA reset, account disablement, or suspected compromise? | Fixed | Password change, reset, admin reset and exit end all sessions. Test S2, S3. |
| 24 | Are refresh tokens rotated on use, reuse-detected, scoped, and revocable? | Fixed | Rotated; reuse now ends the person's sessions; stored only as fingerprints. Test A5, S4-S6. |
| 25 | Are access tokens short-lived according to risk and validated for signature, issuer, audience, expiry, and allowed algorithm? | Fixed | 15 minutes; algorithm pinned to HS256. No issuer/audience claim (single service). Test T1, T2. |
| 26 | Are JWT key identifiers resolved only through trusted key sets, with safe key rotation and algorithm pinning? | Not applicable | One symmetric key; no key IDs. Rotation signs everyone out. |
| 27 | Are revoked or compromised tokens blocked for sensitive operations before natural expiry? | Fixed | Every request now checks the account in the database (5 s cache). |
| 28 | Are token scopes and claims constrained to the intended audience, tenant, user, and operation? | Pass (code review) | Role and department read from the database at each request. |
| 29 | Are cookies configured with Secure, HttpOnly, appropriate SameSite, narrow Domain, and narrow Path attributes? | Pass (code review) | HttpOnly, SameSite=Lax, Secure in production, Path=/. Test A4. |
| 30 | Are cookie prefixes and host-only cookies used where they materially reduce cookie injection or scope risks? | Gap (open) | Low. No __Host- prefix; deployment plan needs the __session cookie name for Firebase. |
| 31 | Are CSRF tokens or equivalent origin protections applied to cookie-authenticated state-changing requests? | Pass (code review) | SameSite=Lax plus origin allow-list; state changes are not GET. |
| 32 | Are CORS origins explicitly allowlisted and credentialed responses never reflected to arbitrary origins? | Pass (code review) | Explicit allow-list; production refuses localhost origins. Test H2. |
| 33 | Are sensitive responses protected from browser, proxy, CDN, and service-worker caching? | Pass (code review) | API and files sent no-store; service worker never caches /api or /storage. |
| 34 | Does Content Security Policy meaningfully restrict script execution and unsafe inline content? | Needs check | Strict CSP in deploy/Caddyfile. Firebase hosting headers still to be written for the chosen stack. |
| 35 | Are frame embedding rules enforced with frame-ancestors or equivalent protections on sensitive pages? | Pass (code review) | X-Frame-Options DENY and frame-ancestors none. Test H1. |
| 36 | Are Referrer-Policy, HSTS, X-Content-Type-Options, and other relevant security headers consistently configured? | Needs check | API headers verified (H1); public site headers to verify after deployment. |
| 37 | Are postMessage senders and receivers validating exact origins, message schemas, and expected states? | Not applicable | No postMessage handlers in the app. |
| 38 | Are open redirects prevented in login, logout, invitation, callback, and post-authentication flows? | Pass (code review) | No redirect parameters taken from requests. |
| 39 | Are browser storage choices appropriate for tokens and sensitive data, considering XSS and shared-device exposure? | Pass (code review) | Only profile details in browser storage; tokens are HttpOnly cookies. |
| 40 | Are session inventory, remote logout, device revocation, and suspicious-session notifications available where required? | Gap (open) | Medium. No screen showing a person's sessions with remote sign-out, no new-device alert. |

## Authorization, Tenancy & Policy Enforcement

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 41 | Is authorization enforced server-side for every protected operation, independent of frontend route guards? | Fixed | Server-side guards on routes; several features trusted database row rules that do not exist (see 47). |
| 42 | Are object-level ownership checks applied to read, create, update, delete, download, and export operations? | Fixed | Closed: any employee could list and delete all stored files, read colleagues' settings, take over private channels, replace claim sheets, sign any asset photo link. Tests Z1-Z4, C1-C7, F7. |
| 43 | Are horizontal access-control tests performed across users, teams, organizations, workspaces, and tenants? | Fixed | Automated two-employee tests added: scripts/security-test.sh. |
| 44 | Are vertical privilege boundaries enforced between standard users, managers, tenant administrators, support, and platform administrators? | Fixed | Free-form company email was open to any employee; now administrator only. Test Z5. |
| 45 | Are tenant identifiers derived from trusted identity context rather than client-controlled request fields? | Pass (code review) | Single organisation fixed on the server; no tenant id accepted from requests. |
| 46 | Are database queries tenant-scoped by construction, including background jobs and administrative utilities? | Gap (open) | High before a second company is hosted: queries are not tenant-scoped (single-tenant deployment). |
| 47 | Are row-level security policies enabled, tested, and resistant to privileged application-role bypass? | Gap (open) | High. No per-row database policies exist and the app connects with full rights; all authorization is in code. RLS is now ON for all tables (blocks the public web API). Write policies and a limited database role before multi-company use. |
| 48 | Are field-level permissions applied to serializers, GraphQL fields, search results, exports, and audit views? | Pass (code review) | Profile fields filtered by viewer (profileVisibility); salary behind payroll module. |
| 49 | Are nested resources checked against both the child object and its parent relationship? | Fixed | Channel messages, attachments and claim files now checked against their parent. |
| 50 | Do bulk operations authorize each target independently and fail safely on mixed-authority batches? | Needs check | Bulk actions are HR-wide permissions; per-item scope for department-limited editors needs runtime tests. |
| 51 | Are mass-assignment protections based on explicit writable-field allowlists? | Gap (open) | Low. Most updates use field lists; a few controllers pass request objects through (non-HR modules). |
| 52 | Can users alter role, owner, tenant, billing plan, verification, approval, or security attributes through ordinary update flows? | Pass (code review) | Role, access and salary changes only through dedicated guarded routes; self-approval blocked. |
| 53 | Are default roles and permissions least-privileged for newly created users, groups, projects, and integrations? | Pass (code review) | New logins get the lowest role. |
| 54 | Are invitation tokens bound to the intended organization, invitee, role, expiry, and single-use redemption? | Pass (code review) | Offer, agreement and form links: 192-bit random tokens; forms expire. |
| 55 | Are role changes and permission downgrades effective immediately across caches, tokens, jobs, and services? | Fixed | Role changes now apply within 5 seconds. |
| 56 | Are shared resources governed by explicit access policies, expiry, revocation, and discoverability settings? | Needs check | Files: unguessable names plus sign-in and folder rules. Channel membership enforced. |
| 57 | Are impersonation and support-access features time-bound, purpose-bound, visible, approved, and fully audited? | Not applicable | No impersonation feature. |
| 58 | Are service accounts and machine identities restricted to the minimum resources and actions required? | Gap (open) | Medium. The database login is the owner account (see 47, 187). |
| 59 | Are authorization decisions consistent across REST, GraphQL, WebSocket, gRPC, mobile, and internal APIs? | Pass (code review) | One REST API for web and phone. |
| 60 | Are deny rules, policy conflicts, missing attributes, and policy-engine outages handled fail-closed for sensitive actions? | Pass (code review) | Lookups that fail leave the request unauthenticated. |

## Data Protection, Privacy & Information Lifecycle

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 61 | Is there an inventory of sensitive data classes, owners, purposes, locations, and authorized access roles? | Needs check | Data classes in the compliance register; owner to confirm the inventory. |
| 62 | Is data collection limited to fields necessary for defined product purposes? | Pass (code review) | Fields follow statutory forms; lawyer to confirm. |
| 63 | Are sensitive fields classified and protected according to impact if disclosed or altered? | Fixed | Identity and bank numbers encrypted in records and saved forms. Test E3, E4. |
| 64 | Are data flows documented from collection through processing, analytics, sharing, retention, and deletion? | Needs check | Data-flow table written in SECURITY-OPERATIONS.md; owner to confirm. |
| 65 | Are encryption-in-transit and encryption-at-rest controls applied to sensitive data stores and backups? | Fixed | AES-256-GCM for identity fields and files; TLS comes with hosting. Whole-database and disk encryption: enable at the host (parked P4). Test E1, E3. |
| 66 | Are application-level encryption keys separated from encrypted data and protected through managed key services? | Needs check | Key is in the server environment, apart from the data; no managed key service yet (use the host's secret manager). |
| 67 | Are key access, decrypt operations, rotation, revocation, and recovery auditable? | Gap (open) | Low. Key use not logged; no rotation procedure. |
| 68 | Are secrets, credentials, payment data, health data, and personal data excluded from unnecessary logs and telemetry? | Fixed | Audit entries mask identity values. 72 OLD entries still hold them: parked P2. |
| 69 | Are production datasets prevented from being copied into development, test, demo, or AI evaluation environments without approved safeguards? | Gap (open) | Medium. testdata dump in the repository has real names, salaries and punches (identifiers masked): parked P3. |
| 70 | Are masking, tokenization, or synthetic data used where raw personal data is not required? | Needs check | Dump identifiers are synthetic; names are not. |
| 71 | Are retention periods defined and enforced across databases, object stores, caches, search indexes, analytics, and backups? | Gap (open) | Medium. No retention schedule enforced (audit, punches, candidates). |
| 72 | Does deletion propagate to derived stores, replicas, exports, embeddings, and third-party processors within documented limits? | Gap (open) | Medium. No deletion that reaches backups and derived copies. |
| 73 | Are legal holds and retention exceptions explicit, approved, and auditable? | Gap (open) | Low. No legal-hold flag. |
| 74 | Are data subject access, correction, export, and deletion workflows protected against unauthorized requests? | Gap (open) | Medium. No data-subject request workflow. |
| 75 | Are data exports minimized, permission-checked, watermarked or logged where appropriate, and securely delivered? | Fixed | Exports are permission-checked, formula-safe and now recorded. |
| 76 | Are sensitive browser and mobile screens protected against accidental exposure in previews, screenshots, backups, and clipboard history where appropriate? | Gap (open) | Low. No screenshot or app-switcher protection (web app). |
| 77 | Are data residency, cross-border transfers, and processor locations documented and controlled? | Needs check | Chosen stack keeps data in India; confirm on creation. |
| 78 | Are third-party processors restricted by purpose, scope, retention, and onward-sharing requirements? | Needs check | Email provider (Resend) and push services: owner to record terms. |
| 79 | Are privacy settings and consent changes enforced across downstream integrations and historical data use? | Needs check | Phone punch shows a notice, no consent choice: parked P5 (lawyer). |
| 80 | Are privacy incidents and suspected data disclosures linked to an actionable response and notification process? | Needs check | Response steps written in SECURITY-OPERATIONS.md; owner to name people; lawyer for timelines. |

## API, GraphQL, RPC & Protocol Security

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 81 | Is there a maintained inventory of public, partner, internal, legacy, and undocumented API routes? | Pass (code review) | Route inventory generated from code. |
| 82 | Are API routes authenticated and authorized by default, with explicit exceptions documented? | Fixed | See 1. |
| 83 | Are request schemas strict, versioned, and validated at the edge and application layers? | Gap (open) | Low. Validation is per handler, no shared schema layer. |
| 84 | Are unknown properties rejected or safely ignored, especially for security-sensitive objects? | Gap (open) | Low. Unknown fields ignored by most handlers, not rejected. |
| 85 | Are duplicate JSON keys, parameter pollution, and proxy/parser disagreement handled deterministically? | Pass (code review) | One parser; no proxy merging. |
| 86 | Are HTTP methods explicitly allowed per route, including safe handling of HEAD, OPTIONS, and method overrides? | Pass (code review) | Only declared methods are routed. |
| 87 | Are content types, encodings, multipart boundaries, and body sizes validated consistently? | Fixed | Public requests limited to 1 MB; uploads checked by content. Test D1, F2. |
| 88 | Are pagination, sorting, filtering, expansion, and field-selection parameters bounded by allowlists and quotas? | Pass (code review) | Page sizes capped at 100 to 300. |
| 89 | Are API responses limited to fields the caller is permitted to view? | Pass (code review) | Sensitive fields filtered per viewer. |
| 90 | Are rate limits applied by identity, tenant, API key, IP, operation cost, and resource sensitivity? | Pass (code review) | Per person and per address limits. |
| 91 | Are expensive operations protected against quota exhaustion and denial-of-wallet abuse? | Pass (code review) | Uploads and public routes limited; no paid AI calls in the HR product. |
| 92 | Are GraphQL depth, complexity, aliases, fragments, batching, introspection, and resolver authorization controlled? | Not applicable | No GraphQL. |
| 93 | Are gRPC reflection, metadata, deadlines, message sizes, and method-level authorization configured appropriately? | Not applicable | No gRPC. |
| 94 | Are WebSocket connections authenticated, authorized per message, and revalidated after permission changes? | Not applicable | No WebSocket API for the product. |
| 95 | Are long-lived connections closed or reauthorized when sessions, roles, or tenant membership change? | Not applicable | No long-lived connections. |
| 96 | Are API versions with weaker controls retired or isolated behind equivalent safeguards? | Fixed | Non-HR modules are not mounted; legacy open endpoint removed. |
| 97 | Are internal APIs inaccessible directly from untrusted networks and protected independently of gateway controls? | Pass (code review) | Only the web server publishes ports in production. |
| 98 | Are trust headers stripped at ingress and re-created only by trusted infrastructure? | Needs check | trust proxy = 1; re-check the hop count on Cloud Run behind Firebase. |
| 99 | Are idempotency keys bound to the caller and operation, with safe retention and replay semantics? | Fixed | The same leave, claim, issue or request sent again within 10 seconds is refused. Test O1. |
| 100 | Are API errors consistent and sanitized without leaking secrets, stack traces, internal identifiers, or implementation details? | Fixed | 145 places returned internal error text; one filter now removes it. |

## Injection, Output Handling & Parser Safety

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 101 | Are SQL queries parameterized, including raw queries, dynamic filters, sort clauses, and report builders? | Pass (code review) | Prisma and tagged raw queries are parameterised. |
| 102 | Are NoSQL query operators and object-shaped inputs rejected unless explicitly expected? | Not applicable | No NoSQL. |
| 103 | Are ORM escape hatches and raw query fragments reviewed for untrusted input flow? | Pass (code review) | Unsafe raw calls only in the one-time script and the claims setter (escaped). |
| 104 | Are command execution paths avoided or constrained to safe argument APIs without shell interpolation? | Pass (code review) | Process spawning only in switched-off AI parsers, without a shell. |
| 105 | Are server-side templates prevented from evaluating user-controlled template syntax? | Not applicable | No user templates evaluated. |
| 106 | Is output encoding context-aware for HTML text, attributes, JavaScript, CSS, and URLs? | Fixed | Print and Word views inserted cell text as HTML (stored script risk); now escaped. |
| 107 | Are DOM sinks such as innerHTML, document.write, and dynamic script creation avoided or safely controlled? | Pass (code review) | No innerHTML with user data in HR screens (export views fixed). |
| 108 | Are rich-text and Markdown renderers configured with strict sanitization and safe URL protocols? | Pass (code review) | react-markdown without raw HTML; links that run code refused. Test X1. |
| 109 | Are SVG, XML, and office-document parsers configured to avoid active content and external entity resolution? | Needs check | Uploads are not parsed server-side in HR. |
| 110 | Are archive, image, PDF, and document processors isolated from sensitive filesystem and network resources? | Gap (open) | Low. PDF generation runs in the main server process. |
| 111 | Are file paths canonicalized and constrained to approved directories after decoding and normalization? | Fixed | Asset upload folder allowed writing outside storage; all paths now confined. Test F3, F4. |
| 112 | Are URL fetchers protected against SSRF across IPv4, IPv6, redirects, DNS changes, unusual schemes, and alternate encodings? | Pass (code review) | Server fetches fixed hosts; push endpoints are allow-listed. |
| 113 | Are outbound requests restricted by egress policy rather than relying solely on URL validation? | Gap (open) | Low. No outbound firewall rules. |
| 114 | Are HTTP headers and response splitting protected against CRLF and invalid control characters? | Pass (code review) | Headers are set by the framework. |
| 115 | Are email addresses, subjects, headers, and templates protected against header injection and unsafe interpolation? | Fixed | Account emails escape names and addresses. |
| 116 | Are CSV and spreadsheet exports neutralized against formula interpretation in supported spreadsheet applications? | Fixed | Web CSV downloads now neutralise formulas; server already did. |
| 117 | Are regular expressions reviewed for catastrophic backtracking and bounded by input size and execution limits? | Pass (code review) | No expressions built from user input; body sizes bounded. |
| 118 | Are numeric values checked for overflow, underflow, precision loss, sign, range, and currency correctness? | Fixed | Claim amounts bounded; salary and advance amounts validated. |
| 119 | Are Unicode normalization, confusable characters, bidi controls, and mixed-script identifiers handled consistently? | Gap (open) | Low. No Unicode confusable handling. |
| 120 | Are encoding, canonicalization, and validation performed in a consistent order across gateways and downstream services? | Pass (code review) | Paths decoded once, then resolved and checked. |

## File Upload, Download, Media & Object Storage

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 121 | Are upload permissions checked before issuing upload credentials or pre-signed URLs? | Fixed | Uploads: signed-in person, or candidate folders only. Test F1. |
| 122 | Are allowed extensions, MIME types, magic bytes, and file structure validated as complementary controls? | Fixed | Extension, type and first bytes all checked. Test F2. |
| 123 | Are filenames replaced with server-generated identifiers and original names safely encoded for display? | Fixed | Random 128-bit names, never overwriting. Test F6. |
| 124 | Are uploaded files stored outside executable application paths and served from an isolated origin where appropriate? | Pass (code review) | Stored outside code; served only through checked routes. |
| 125 | Are uploads quarantined until validation, scanning, and required processing complete? | Gap (open) | Low. No quarantine step. |
| 126 | Are file size, count, duration, pixel count, page count, archive expansion, and processing time bounded? | Pass (code review) | 25 MB signed in, 10 MB public, one file. |
| 127 | Are archive extraction paths constrained to a safe destination with traversal and symlink protections? | Not applicable | Server does not extract archives. |
| 128 | Are malware scanning and content disarm/reconstruction used where the threat model requires them? | Gap (open) | Medium. No malware scanning of uploaded documents (needed once public). |
| 129 | Are image, video, audio, and PDF libraries patched and run with least privilege and resource limits? | Needs check | No server image processing in HR; unused library removed. |
| 130 | Are previews and thumbnail jobs authorized independently of the original upload request? | Not applicable | No server previews. |
| 131 | Are downloads authorized at access time rather than relying only on obscurity of object keys? | Fixed | Identity folders need HR rights at download time. Test F7-F9. |
| 132 | Are pre-signed URLs short-lived, object-scoped, method-scoped, and restricted to required headers and content constraints? | Fixed | Signed links capped at 1 hour and only for the person's own assets. |
| 133 | Can issued links be revoked or invalidated when user access, tenant membership, or file status changes? | Pass (code review) | Sign-in and rights checked at each download. |
| 134 | Are object storage buckets private by default with narrowly scoped policies and public-access blocks? | Needs check | Cloud buckets not created yet: keep private. |
| 135 | Are CDN caches prevented from storing private objects under shared cache keys? | Pass (code review) | Files sent private, no-store. |
| 136 | Are Content-Disposition, Content-Type, and nosniff headers appropriate for each file class? | Pass (code review) | nosniff and type by extension. |
| 137 | Are HTML, SVG, and other active formats sanitized or forced to download rather than rendered in a privileged origin? | Pass (code review) | HTML and SVG uploads are not accepted. |
| 138 | Are multipart upload sessions bound to an authenticated principal and cleaned up after abandonment? | Not applicable | No multipart sessions. |
| 139 | Are file overwrite, move, copy, delete, and version-restore operations ownership-checked and audited? | Fixed | List and delete limited to HR. Test Z4. |
| 140 | Are file metadata, deduplication hashes, object existence, and storage error messages prevented from leaking cross-tenant information? | Pass (code review) | Missing and forbidden files answer alike. |

## Business Logic, Payments, Billing & Workflow

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 141 | Are prices, discounts, taxes, currencies, quantities, and totals calculated authoritatively on the server? | Pass (code review) | Payroll computed on the server. |
| 142 | Are negative, zero, fractional, extreme, and boundary values handled according to explicit business rules? | Fixed | Amount bounds added. |
| 143 | Are coupons, credits, referrals, gift balances, and promotional entitlements protected against reuse and stacking abuse? | Not applicable | No coupons or credits. |
| 144 | Are payment status transitions verified against trusted processor events rather than client claims? | Not applicable | No payments taken. |
| 145 | Are payment webhooks signature-verified, replay-protected, idempotent, and reconciled? | Not applicable | No payment webhooks. |
| 146 | Are refunds, chargebacks, credits, and manual adjustments restricted by role and dual control where appropriate? | Not applicable | No refunds. |
| 147 | Are subscription upgrades, downgrades, trials, grace periods, and proration enforced server-side? | Not applicable | No subscriptions yet. |
| 148 | Are feature entitlements and seat limits checked on every protected operation? | Not applicable | No licensing limits yet. |
| 149 | Are approval workflows represented as server-side state machines with authorized transition rules? | Pass (code review) | Approvals check current status before moving. |
| 150 | Are self-approval, circular approval, delegated approval, and approver substitution addressed? | Fixed | Self-approval of attendance corrections, late grace and director's own salary now blocked. Finance confirms own salary only after director approval. |
| 151 | Are race conditions tested safely around balances, inventory, quotas, rewards, and one-time actions? | Fixed | Leave, claim, correction and late-grace decisions now apply only while still pending. |
| 152 | Are sensitive operations transactional or protected with atomic constraints and idempotency controls? | Fixed | As 151. |
| 153 | Are TOCTOU gaps addressed where permissions, prices, quotas, or ownership can change between check and use? | Pass (code review) | Permissions re-read each request. |
| 154 | Are imports, merges, migrations, and account linking protected against record collision and ownership takeover? | Pass (code review) | Imports are HR-only and keyed by employee number. |
| 155 | Are timestamps, timezones, expiry values, and scheduling decisions based on trusted server time? | Pass (code review) | Server time, Asia/Kolkata. |
| 156 | Are retries, duplicate events, out-of-order webhooks, and eventual consistency handled safely? | Pass (code review) | Device punches are de-duplicated. |
| 157 | Are trial, free-tier, and abuse limits resilient to account churn and identity duplication without unfairly blocking legitimate users? | Not applicable | No trials. |
| 158 | Are notification, invitation, messaging, and support features protected against harassment, spoofing, and cost abuse? | Fixed | Email sending restricted; reset mails limited to one a minute, five an hour. |
| 159 | Are user-visible actions and administrative overrides traceable to an actor, reason, and approval where appropriate? | Pass (code review) | Decisions and overrides recorded with actor. |
| 160 | Are critical business rules tested as invariants across UI, API, batch jobs, imports, and integrations? | Needs check | Rules covered by unit tests in part. |

## Cloud, Network, Containers & Runtime

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 161 | Are cloud accounts, subscriptions, projects, and environments inventoried with clear ownership? | Owner action | Create cloud accounts under company ownership. |
| 162 | Are IAM roles, policies, service identities, and resource permissions least-privileged and periodically reviewed? | Needs check | At cloud setup. |
| 163 | Are public exposure settings reviewed for databases, caches, queues, object stores, search services, and admin interfaces? | Pass (code review) | Local: database not published; production compose publishes only the web server. |
| 164 | Are private services reachable only through approved network paths and authenticated service identities? | Pass (code review) | Private Docker network. |
| 165 | Are production, staging, development, and customer environments segmented at network and identity layers? | Gap (open) | Medium. One PC runs development and the live system. |
| 166 | Are cloud metadata services hardened and workload credentials protected against SSRF and local compromise? | Needs check | Cloud Run metadata: no user-controlled fetches exist. |
| 167 | Are outbound egress paths restricted to required destinations and monitored? | Gap (open) | Low. No egress restriction. |
| 168 | Are security groups, firewall rules, network ACLs, and private endpoints reviewed for unintended broad access? | Needs check | At cloud setup. |
| 169 | Are TLS versions, cipher suites, certificate chains, hostname validation, and renewal processes secure? | Needs check | At cloud setup (managed TLS). |
| 170 | Are container images minimal, pinned, scanned, signed, and rebuilt when base images require security updates? | Gap (open) | Medium. Server image is large (Python tools unused by HR), not pinned by digest or scanned. |
| 171 | Do containers run as non-root with read-only filesystems and minimal Linux capabilities where feasible? | Fixed | Server runs as an ordinary user (test N1); production compose drops capabilities. Web proxy and database images keep their defaults. |
| 172 | Are Kubernetes RBAC, admission policies, secrets, service accounts, network policies, and pod security controls enforced? | Not applicable | No Kubernetes. |
| 173 | Are namespaces and workloads isolated against cross-tenant or cross-environment access? | Not applicable | No Kubernetes. |
| 174 | Are serverless functions restricted by invocation identity, resource policy, timeout, memory, and concurrency? | Needs check | Cloud Run max 1 instance per plan (limits are in memory). |
| 175 | Are background workers and scheduled jobs protected against untrusted queue payloads and privilege overreach? | Pass (code review) | Jobs run inside the server on its own data. |
| 176 | Are runtime debug ports, profilers, consoles, health endpoints, and metrics endpoints restricted? | Pass (code review) | Health reveals only ok or degraded. |
| 177 | Are DNS zones, domain registrations, certificates, CDN origins, and dangling records monitored for takeover risk? | Owner action | At domain setup. |
| 178 | Are infrastructure-as-code changes scanned and reviewed for public exposure, excessive permissions, and unencrypted resources? | Gap (open) | Low. No automated scan of deployment files. |
| 179 | Are orphaned snapshots, disks, images, IPs, test databases, and abandoned environments identified and cleaned up? | Needs check | A rehearsal stack (hrrehearse) is still running: owner to confirm removal (parked P6). |
| 180 | Are cloud control-plane events, privileged operations, key usage, and policy changes logged and alerted? | Needs check | At cloud setup. |

## Secrets, Cryptography & Key Management

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 181 | Are secrets absent from source code, repository history, client bundles, container layers, artifacts, and documentation? | Fixed | History scanned: only the database password (parked P7). Fallback signing key removed; password removed from setup script. |
| 182 | Are secrets stored in an approved vault or managed secret service with access logging? | Gap (open) | Medium. Secrets are in .env files; use the cloud secret manager online. |
| 183 | Are secret values injected at runtime without being exposed to build logs or process diagnostics? | Pass (code review) | Injected at run time. |
| 184 | Are secret-scanning controls applied to repositories, pull requests, artifacts, and historical exposure response? | Fixed | Automatic check refuses keys and private keys on every push. |
| 185 | Are exposed credentials revoked and rotated promptly, including downstream copies and dependent services? | Owner action | Parked P7: database password rotation. |
| 186 | Are separate credentials and cryptographic keys used across development, test, staging, and production? | Needs check | Production generator creates separate keys (deploy/make-secrets.sh). |
| 187 | Are application database accounts restricted to required schemas, tables, and operations? | Gap (open) | Medium. Application uses the database owner account. |
| 188 | Are signing keys, encryption keys, and API credentials separated by purpose and environment? | Pass (code review) | Separate keys for sign-in, fields/files, phone punch, push; production refuses reuse. Second-step key derives from the sign-in key unless MFA_KEY is set. |
| 189 | Are key generation and token generation performed using approved cryptographically secure randomness? | Pass (code review) | Cryptographic random everywhere that matters. |
| 190 | Are authenticated encryption modes and vetted cryptographic libraries used for application-level encryption? | Pass (code review) | AES-256-GCM, standard Node library. |
| 191 | Are passwords hashed with an appropriate adaptive KDF rather than encrypted or stored in plaintext? | Pass (code review) | bcrypt. |
| 192 | Are HMACs, signatures, and secret comparisons verified with appropriate constant-time primitives? | Fixed | Constant-time comparison for signatures and device key. |
| 193 | Are key rotation, overlap, revocation, backup, recovery, and destruction procedures documented and tested? | Needs check | Key table and recovery written in SECURITY-OPERATIONS.md; no rotation script for FIELD_KEY yet. |
| 194 | Are key-management permissions separated from routine application administration? | Gap (open) | Low. One administrator holds keys and application. |
| 195 | Are certificate private keys protected and renewal failures detected before expiry? | Needs check | Managed by host. |
| 196 | Are cryptographic algorithms and parameters reviewed against current organizational standards? | Pass (code review) | AES-256-GCM, SHA-256, ECDSA P-256 are current. |
| 197 | Are encryption boundaries documented, including what metadata remains visible? | Needs check | Documented in code: names, departments and amounts stay readable in the database. |
| 198 | Are secrets prevented from entering exception messages, tracing spans, telemetry, and support bundles? | Fixed | Error filter keeps internals out of responses. |
| 199 | Are break-glass credentials controlled, time-limited, monitored, and tested? | Owner action | Name a break-glass account. |
| 200 | Are cryptographic dependencies and custom implementations reviewed for misuse and unsupported algorithms? | Pass (code review) | Only standard libraries. |

## Supply Chain, Dependencies & Build Provenance

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 201 | Are direct and transitive dependencies inventoried with versions, owners, and support status? | Needs check | Lock files list all packages. |
| 202 | Are lockfiles committed and dependency integrity verified during reproducible builds? | Pass (code review) | Lock files committed. |
| 203 | Are dependency vulnerability scans run continuously with risk-based remediation SLAs? | Fixed | Weekly and per-push vulnerability scan added (.github/workflows/security.yml). Now 0 critical; remaining high need major upgrades or have no fix. |
| 204 | Are abandoned, compromised, typosquatted, or unexpectedly transferred packages monitored? | Gap (open) | Low. Not monitored. |
| 205 | Are private package namespaces protected against dependency confusion and public namespace collision? | Not applicable | No private packages. |
| 206 | Are package install scripts and build-time code executed with restricted credentials and network access? | Gap (open) | Low. Install scripts run during image build. |
| 207 | Are third-party CI actions, plugins, and reusable workflows pinned to immutable revisions? | Not applicable | No CI yet. |
| 208 | Are CI runners ephemeral, isolated, patched, and prevented from sharing sensitive state across jobs? | Not applicable | No CI yet. |
| 209 | Are pull-request workflows from forks prevented from accessing production secrets or privileged deployment tokens? | Not applicable | No CI yet. |
| 210 | Are deployment credentials short-lived, narrowly scoped, and preferably federated rather than static? | Needs check | At deployment setup. |
| 211 | Are branch protection, required reviews, signed releases, and protected environments enforced? | Gap (open) | Medium. main is not branch-protected. |
| 212 | Are build artifacts traceable to source commit, toolchain, dependencies, and approved workflow? | Needs check | Images built from the working folder; build from a commit. |
| 213 | Are artifacts and container images signed, and are signatures verified before deployment? | Gap (open) | Low. Images not signed. |
| 214 | Is an SBOM generated, retained, and usable during vulnerability and incident response? | Fixed | Component list produced by the automatic check (server). |
| 215 | Are provenance attestations and build integrity controls used for critical production releases? | Not applicable | Not yet. |
| 216 | Are source maps, debug symbols, test fixtures, mock authentication, and development endpoints excluded or protected in production? | Pass (code review) | No source maps in the web build; test scripts are not served. |
| 217 | Are third-party scripts self-hosted or protected with integrity controls and restrictive CSP where possible? | Pass (code review) | Libraries bundled; fonts only from Google Fonts in index. |
| 218 | Are package registries, artifact repositories, and release buckets protected against unauthorized publish or overwrite? | Not applicable | No registry yet. |
| 219 | Are emergency dependency rollback, pinning, and quarantine procedures documented and rehearsed? | Needs check | Release and rollback written in SECURITY-OPERATIONS.md. |
| 220 | Are license, maintainer concentration, geographic, and single-vendor risks considered for critical dependencies? | Needs check | Licence tiers apply (plan 2.10); register of third parties exists for phone punch. |

## CI/CD, Release & Change Management

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 221 | Are production deployments restricted to approved identities and protected environments? | Owner action | At deployment setup. |
| 222 | Are build and deployment pipelines separated so untrusted build steps cannot deploy directly? | Not applicable | No pipeline yet. |
| 223 | Are production secrets unavailable to untrusted branches, forks, and pull-request jobs? | Not applicable | No pipeline. |
| 224 | Are pipeline variables, artifacts, caches, and logs protected from cross-project disclosure? | Not applicable | No pipeline. |
| 225 | Are deployment approvals and separation-of-duties controls applied to high-risk changes? | Gap (open) | Low. One developer. |
| 226 | Are infrastructure changes subject to peer review, policy checks, and drift detection? | Gap (open) | Low. No drift detection. |
| 227 | Are release artifacts immutable and promoted between environments rather than rebuilt inconsistently? | Needs check | Tag images by commit when deploying. |
| 228 | Are feature flags treated as authorization-sensitive controls rather than security boundaries? | Pass (code review) | Feature switches are server-side. |
| 229 | Are emergency changes recorded, reviewed retrospectively, and reconciled with source control? | Pass (code review) | Changes are committed to git. |
| 230 | Are rollback procedures tested and prevented from restoring known-vulnerable configurations? | Needs check | Rollback written; not rehearsed. |
| 231 | Are database migrations reviewed for data exposure, privilege changes, destructive effects, and rollback safety? | Pass (code review) | New migrations reviewed; additive only. |
| 232 | Are production configuration changes versioned, approved, and auditable? | Pass (code review) | In git. |
| 233 | Are test and debug bypasses automatically detected before release? | Fixed | Attack tests check for open routes and forged tokens. |
| 234 | Are security tests integrated into pull requests and release gates at appropriate depth? | Needs check | Build and dependency checks run in CI; attack tests still run by hand. |
| 235 | Are critical vulnerabilities capable of blocking release under a documented policy? | Needs check | Written: a critical or high finding blocks a release. Owner to adopt. |
| 236 | Are deployment identities and runner permissions reviewed periodically? | Not applicable | No pipeline. |
| 237 | Are CI/CD webhooks authenticated and restricted to expected event types and repositories? | Not applicable | No CI webhooks. |
| 238 | Are build caches protected against poisoning and cross-branch contamination? | Not applicable | No shared cache. |
| 239 | Are release notes and change records linked to deployed commit and artifact identifiers? | Gap (open) | Low. No release notes. |
| 240 | Are post-deployment security smoke checks and rollback triggers defined for high-risk services? | Needs check | Run scripts/security-test.sh after each build. |

## Microservices, Messaging & Distributed Systems

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 241 | Does every service authenticate callers independently rather than trusting network location alone? | Pass (code review) | Single server; its helper services are on a private network. |
| 242 | Are service identities unique, short-lived where possible, and scoped to specific audiences and operations? | Not applicable | No service identities. |
| 243 | Are service-to-service authorization policies enforced at the receiving service? | Not applicable | Single service. |
| 244 | Are internal endpoints protected against direct access that bypasses gateway policy? | Pass (code review) | Not published. |
| 245 | Are message queues authenticated, encrypted, and partitioned by environment and tenant where required? | Not applicable | No queues. |
| 246 | Are producers and consumers authorized for specific topics, queues, subscriptions, and message types? | Not applicable | No queues. |
| 247 | Are message schemas validated and versioned before processing? | Not applicable | No queues. |
| 248 | Are poison messages, malformed payloads, and repeated failures isolated without exposing sensitive data? | Not applicable | No queues. |
| 249 | Are dead-letter queues access-controlled, monitored, and governed by retention policies? | Not applicable | No queues. |
| 250 | Are message replay and duplicate delivery handled idempotently? | Pass (code review) | Punch ingestion is de-duplicated. |
| 251 | Are event ordering, stale events, and out-of-order updates handled safely for security-sensitive state? | Pass (code review) | Attendance is recomputed from raw punches. |
| 252 | Are tenant identifiers and authorization context cryptographically or structurally bound to messages? | Not applicable | No messages between services. |
| 253 | Are distributed traces and correlation IDs free of credentials and sensitive payloads? | Not applicable | No tracing. |
| 254 | Are cache keys partitioned by tenant, user, permission state, and relevant representation? | Pass (code review) | Only access lookups cached, per user, seconds. |
| 255 | Are cache invalidation and permission changes propagated reliably across services? | Pass (code review) | Cache cleared on access change; 5 to 10 s lifetime. |
| 256 | Are circuit breakers and retries bounded to avoid cascading failures and duplicate side effects? | Not applicable | No circuit breakers needed. |
| 257 | Are service discovery and configuration registries protected from unauthorized modification? | Not applicable | No service registry. |
| 258 | Are internal DNS and name-resolution assumptions validated across trust boundaries? | Pass (code review) | Docker network names only. |
| 259 | Are asynchronous jobs re-checking authorization and current account status at execution time? | Needs check | Scheduled mail jobs should skip exited staff: verify per job. |
| 260 | Are distributed transactions, sagas, and compensating actions designed to preserve security invariants? | Not applicable | No distributed transactions. |

## Web, Mobile, Desktop & Client-Side Security

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 261 | Are frontend routes and hidden controls treated as presentation only, with backend authorization authoritative? | Fixed | Backend now authoritative where it relied on hidden buttons. |
| 262 | Are client bundles free of secrets, private keys, privileged tokens, and internal configuration? | Pass (code review) | Only API address in the web build. |
| 263 | Are source maps and diagnostic bundles restricted where they expose sensitive implementation details? | Pass (code review) | No production source maps. |
| 264 | Are DOM-based injection sinks and unsafe URL handling identified and controlled? | Fixed | See 106, 108. |
| 265 | Are third-party scripts limited by CSP, integrity checks, and a documented vendor inventory? | Needs check | CSP in production proxy; vendor list for phone punch only. |
| 266 | Are service workers prevented from caching private responses or serving stale authenticated content? | Pass (code review) | Service worker caches only app files and models. |
| 267 | Are browser extension and shared-device risks considered for highly sensitive workflows? | Gap (open) | Low. Shared-PC use: no idle sign-out. |
| 268 | Are mobile credentials stored in Keychain/Keystore or equivalent protected storage? | Not applicable | Web app (PWA), no native storage. |
| 269 | Are mobile deep links and universal links verified against expected domains, paths, and authorization state? | Not applicable | No deep links beyond pages. |
| 270 | Are custom URL schemes protected against untrusted app interception where relevant? | Not applicable | No custom schemes. |
| 271 | Are local databases, files, logs, backups, and crash reports protected on mobile devices? | Pass (code review) | Nothing sensitive stored on the phone. |
| 272 | Are sensitive notifications configured to avoid exposing private content on lock screens? | Pass (code review) | Push carries no content; text read under sign-in. Lock screen can show the title. |
| 273 | Are screenshots, screen recording, clipboard, and app-switcher previews considered for high-risk screens? | Gap (open) | Low. Not addressed. |
| 274 | Are mobile network requests validating certificates and hostnames correctly? | Pass (code review) | Browser validates certificates. |
| 275 | Is certificate pinning considered only where the threat model justifies its operational cost and rotation risks? | Not applicable | Not justified. |
| 276 | Are rooted/jailbroken device signals used as risk inputs rather than assumed infallible security boundaries? | Not applicable | Not used. |
| 277 | Are desktop application update channels signed and verified before installation? | Not applicable | No desktop app. |
| 278 | Are local IPC interfaces, custom protocols, and file associations protected against untrusted callers? | Not applicable | None. |
| 279 | Are browser autofill and password-manager interactions tested for hidden or misleading form fields? | Pass (code review) | No hidden autofill fields. |
| 280 | Are accessibility, localization, and alternate input paths included in client-side security testing? | Gap (open) | Low. Not tested. |

## AI, LLM, RAG & Agentic Systems

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 281 | Are system and developer instructions separated from untrusted user, document, web, and tool content? | Not applicable | No language model in the HR product (AI routes are off). |
| 282 | Are retrieved documents, emails, webpages, and uploaded files treated as untrusted data rather than instructions? | Not applicable | As 281. |
| 283 | Are prompt-injection threats assessed for direct, indirect, multi-turn, encoded, and cross-document forms? | Not applicable | As 281. |
| 284 | Are model tool calls authorized by the application server using the requesting user's current permissions? | Not applicable | As 281. |
| 285 | Can an LLM invoke tools with broader privileges than the user or task requires? | Not applicable | As 281. |
| 286 | Do high-impact actions require explicit confirmation with a clear summary of target, scope, and consequence? | Not applicable | As 281. |
| 287 | Are tool arguments validated against strict schemas and business rules before execution? | Not applicable | As 281. |
| 288 | Are tools prevented from arbitrary filesystem access, unrestricted network access, or unrestricted database queries? | Not applicable | As 281. |
| 289 | Are RAG retrieval filters enforced before content enters model context, not merely instructed in the prompt? | Not applicable | As 281. |
| 290 | Are vector indexes, embeddings, conversation stores, and caches partitioned by tenant and document ACL? | Not applicable | As 281. |
| 291 | Are document permissions re-evaluated when content is retrieved after access changes or revocation? | Not applicable | As 281. |
| 292 | Can one user's prompt, memory, retrieved context, or tool result leak into another user's session? | Not applicable | As 281. |
| 293 | Are persistent memories scoped, reviewable, deletable, and protected against unauthorized writes? | Not applicable | As 281. |
| 294 | Are untrusted documents prevented from poisoning shared memory, knowledge bases, or future retrieval? | Not applicable | As 281. |
| 295 | Are model outputs encoded and validated before rendering as HTML, Markdown, SQL, code, or commands? | Not applicable | As 281. |
| 296 | Are model-generated URLs, citations, and file references treated as untrusted until verified? | Not applicable | As 281. |
| 297 | Are model outputs prevented from directly changing authorization, billing, security settings, or trusted policy? | Not applicable | As 281. |
| 298 | Are system prompts, hidden tool schemas, credentials, and internal configuration excluded from unnecessary model context? | Not applicable | As 281. |
| 299 | Are prompts and responses minimized, redacted, retained appropriately, and protected in logs and observability systems? | Not applicable | As 281. |
| 300 | Are provider data-use, retention, training, region, and subprocessors reviewed for the product's data classification? | Not applicable | As 281. |
| 301 | Are model calls bounded by per-user and per-tenant quotas, token budgets, concurrency, and maximum agent steps? | Not applicable | As 281. |
| 302 | Are agent loops, retries, delegation, and subagent handoffs bounded and observable? | Not applicable | As 281. |
| 303 | Do subagents inherit or reduce the parent's permissions rather than gaining new privileges? | Not applicable | As 281. |
| 304 | Are model/provider outages and safety-filter failures handled safely for sensitive actions? | Not applicable | As 281. |
| 305 | Are evaluations testing prompt injection, data extraction, tool misuse, cross-tenant leakage, and refusal consistency? | Not applicable | As 281. |
| 306 | Are fine-tuning and retrieval corpora screened for poisoning, malicious instructions, and unauthorized data? | Not applicable | As 281. |
| 307 | Are AI-generated summaries and classifications labelled or reviewed where users could mistake them for verified facts? | Not applicable | As 281. |
| 308 | Are human review and approval requirements defined for consequential decisions and external actions? | Needs check | Face match is automated: a failed match must stay open to human review (it does, via HR). |
| 309 | Are AI feature entitlements, data access, and usage limits enforced outside the model? | Not applicable | As 281. |
| 310 | Are AI-specific incidents, tool invocations, denied actions, and data-access decisions auditable without retaining unnecessary sensitive content? | Not applicable | As 281. |

## Webhooks, Integrations & Third-Party SaaS

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 311 | Are inbound webhooks authenticated using provider signatures, timestamp windows, and replay protection? | Fixed | Only inbound feed is the attendance device: serial plus optional key; in production a key or an explicit office-network statement is required; rate limited. |
| 312 | Are webhook secrets unique per integration or tenant and safely rotatable? | Gap (open) | Low. One device key for all terminals. |
| 313 | Are webhook event types, source accounts, and resource ownership verified before processing? | Pass (code review) | Unknown serials are ignored. |
| 314 | Are webhook handlers idempotent and resilient to retries, duplicates, and out-of-order delivery? | Pass (code review) | De-duplicated. |
| 315 | Are outbound webhook destinations validated against SSRF and egress policies? | Not applicable | No outbound webhooks. |
| 316 | Are redirects disabled or revalidated for outbound callbacks and URL-fetching integrations? | Pass (code review) | No user-supplied callback addresses. |
| 317 | Are integration credentials scoped to the minimum OAuth permissions and resources required? | Needs check | Email key: restrict to sending only (owner). |
| 318 | Are OAuth grants inventoried, reviewable, and revocable by users or administrators? | Not applicable | No OAuth grants. |
| 319 | Are third-party access tokens encrypted at rest and excluded from logs and client-visible responses? | Pass (code review) | Keys in server environment only. |
| 320 | Are integration disconnects and permission reductions propagated promptly to stored credentials and jobs? | Not applicable | None. |
| 321 | Are data fields shared with third parties minimized and documented? | Needs check | Email gets names and payslips: record it. |
| 322 | Are integration sync jobs re-checking source permissions before exporting or importing records? | Not applicable | No sync. |
| 323 | Are inbound integration payloads schema-validated and treated as untrusted input? | Pass (code review) | Device data parsed strictly. |
| 324 | Are third-party status pages, callbacks, and error payloads prevented from influencing trusted application state without validation? | Pass (code review) | Not used to change state. |
| 325 | Are integration failures and retries bounded to avoid data duplication or cost amplification? | Pass (code review) | Bounded. |
| 326 | Are SaaS administrator accounts protected with SSO, phishing-resistant MFA, and least privilege? | Owner action | Turn on strong two-step sign-in for GitHub, cloud and email accounts. |
| 327 | Are vendor security posture, subprocessors, data residency, retention, and breach-notification commitments reviewed? | Owner action | Vendor review. |
| 328 | Are third-party SDK permissions and data collection tested against documented product requirements? | Pass (code review) | No analytics SDKs. |
| 329 | Are integration secrets and webhook endpoints rotated after suspected compromise or staff/vendor changes? | Owner action | Rotation after staff changes. |
| 330 | Are external sharing, sync, and export paths included in data-loss threat modelling? | Needs check | Ways data could be taken out are written in SECURITY-OPERATIONS.md. |

## Logging, Monitoring, Detection & Auditability

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 331 | Are security-relevant events defined consistently across services and client channels? | Pass (code review) | One audit service. |
| 332 | Can sensitive actions be attributed to a user, session, service identity, API key, tenant, and correlation ID? | Pass (code review) | User, employee, time, address recorded. |
| 333 | Are authentication failures, MFA resets, recovery events, and unusual sessions monitored? | Fixed | Failures recorded; no alerting (see 344). |
| 334 | Are privilege changes, policy edits, admin impersonation, and security configuration changes alerted? | Fixed | Access changes and decisions recorded; no alerting. |
| 335 | Are bulk reads, exports, unusual pagination, and cross-tenant access attempts detected? | Fixed | Exports and downloads now recorded; no anomaly detection. |
| 336 | Are API key creation, rotation, revocation, and anomalous use monitored? | Not applicable | No API keys issued to users. |
| 337 | Are file downloads, signed URL issuance, sharing changes, and bulk file operations auditable? | Fixed | Downloads of exports, PDFs and signed links recorded. |
| 338 | Are webhook, integration, and background-job anomalies monitored? | Gap (open) | Low. Console only. |
| 339 | Are AI tool calls, denied actions, retrieval scopes, and high-risk approvals logged? | Not applicable | No AI tools. |
| 340 | Are logs protected against tampering, deletion, unauthorized access, and premature retention expiry? | Fixed | Audit entries cannot be edited (database trigger). Deletion still possible by the owner account. Test L1. |
| 341 | Are logs separated from application administration sufficiently to resist compromise of the application account? | Gap (open) | Medium. Audit trail lives in the same database; ship a copy elsewhere (backups). |
| 342 | Are passwords, session tokens, API keys, authorization headers, and sensitive personal data redacted? | Fixed | Secrets and identity values masked. |
| 343 | Are log fields normalized and escaped to prevent log forging and parser injection? | Pass (code review) | Structured fields. |
| 344 | Are alert rules tested with safe simulations and monitored for delivery failures? | Gap (open) | Medium. No alerts at all. |
| 345 | Are alert fatigue, duplicate alerts, suppression rules, and detection blind spots reviewed? | Gap (open) | Low. No alerting yet. |
| 346 | Are audit records time-synchronized and retained according to defined policy? | Needs check | Server time from the host; retention not set. |
| 347 | Are privileged users prevented from silently disabling or modifying their own audit trail? | Gap (open) | Medium. Database owner can delete audit rows. |
| 348 | Are SIEM and monitoring integrations protected with least privilege and monitored credentials? | Not applicable | No SIEM. |
| 349 | Are canary records or tokens used only in controlled locations with clear ownership and response procedures? | Not applicable | No canaries. |
| 350 | Are incident runbooks linked to detections, owners, evidence preservation, and escalation paths? | Needs check | Runbook written; no alerts feed it yet. |

## Resilience, Availability & Resource Abuse

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 351 | Are request, upload, query, export, report, and AI-processing resource limits defined? | Pass (code review) | Request, upload and page limits. |
| 352 | Are concurrency, queue depth, worker count, and per-tenant resource quotas bounded? | Gap (open) | Low. No worker limits needed yet. |
| 353 | Are expensive endpoints protected against automated cost amplification and denial-of-wallet abuse? | Pass (code review) | No paid operations open to the public. |
| 354 | Are timeouts, cancellation, and resource cleanup enforced for long-running operations? | Fixed | Database requests limited to 60 seconds. |
| 355 | Are database queries bounded and monitored for unexpectedly expensive execution plans? | Gap (open) | Low. Not monitored. |
| 356 | Are pagination and batch sizes capped independently of client-supplied values? | Pass (code review) | Capped on the server. |
| 357 | Are retry policies bounded with jitter and circuit breakers to avoid cascading failures? | Pass (code review) | Retries bounded where present. |
| 358 | Are queues protected against unbounded backlog, poison-message loops, and tenant starvation? | Not applicable | No queues. |
| 359 | Are file processing and archive expansion protected by CPU, memory, disk, and time limits? | Pass (code review) | Size limits; 3 GB memory limit in production compose. |
| 360 | Are rate limits coordinated across regions and service instances where distributed enforcement is needed? | Needs check | In-memory limits need one instance (plan sets max 1). |
| 361 | Are graceful degradation modes prevented from disabling authentication or authorization checks? | Pass (code review) | Failures deny. |
| 362 | Are dependency outages handled without exposing stale privileged data or granting access by default? | Pass (code review) | Database down means no access. |
| 363 | Are backups isolated from primary production credentials and ransomware-style deletion paths? | Gap (open) | High. Backups are on the same PC: keep an off-site copy (owner). |
| 364 | Are restore procedures tested for integrity, recovery time, and recovery point objectives? | Fixed | Restore tested on 2026-11-28 (scripts/restore-test.sh): row counts match, about 4 minutes. |
| 365 | Are disaster recovery environments secured to the same standard as production? | Not applicable | No DR site. |
| 366 | Are failover and regional replication paths tested for access-control and data-residency consistency? | Not applicable | No replication. |
| 367 | Are quota and capacity controls fair across tenants and resistant to noisy-neighbor behavior? | Not applicable | Single tenant. |
| 368 | Are critical dependencies monitored for saturation, queue buildup, storage exhaustion, and certificate expiry? | Needs check | scripts/windows/check-health.ps1 warns on low disk or a stopped product; the owner schedules it (parked P9). |
| 369 | Are availability tests performed only in approved environments with agreed limits and stop conditions? | Pass (code review) | Only a throwaway copy is tested. |
| 370 | Are business-critical functions prioritized and recoverable after security incidents? | Needs check | Recovery order written. |

## Security Governance, Privacy Compliance & Risk Management

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 371 | Is the system's security scope documented, including owned assets, excluded systems, and approved test environments? | Needs check | This register defines the scope; owner to confirm. |
| 372 | Are system owners, data owners, security owners, and incident decision-makers assigned? | Owner action | Name owners. |
| 373 | Is there a maintained data inventory and processing-purpose record? | Needs check | Compliance register; owner to maintain. |
| 374 | Are security requirements defined during product design and tracked through delivery? | Pass (code review) | Plan requires compliance review before building. |
| 375 | Are threat models reviewed when architecture, integrations, data classes, or trust boundaries change? | Needs check | Threat table written; review at each architecture change. |
| 376 | Are security exceptions documented with owner, rationale, compensating controls, and expiry date? | Needs check | Parked list below records exceptions; owner to accept. |
| 377 | Are risk acceptances approved at the appropriate level and periodically revisited? | Owner action | Approve risks. |
| 378 | Are vulnerability remediation SLAs defined by severity, exploitability, exposure, and business impact? | Needs check | Fix times by severity written; owner to adopt. |
| 379 | Are security reviews required for new endpoints, roles, integrations, data stores, and AI capabilities? | Pass (code review) | CLAUDE.md rule. |
| 380 | Are privacy impact assessments performed for materially new personal-data processing? | Owner action | Privacy assessment with lawyer (biometrics, phone punch). |
| 381 | Are regulatory and contractual requirements mapped to concrete technical and operational controls? | Needs check | Compliance register; lawyer to confirm. |
| 382 | Are data processors and subprocessors assessed before sensitive data sharing begins? | Owner action | Vendor agreements. |
| 383 | Are access reviews performed for employees, contractors, service accounts, and vendors? | Owner action | Review the access list (Access and roles screen). |
| 384 | Are joiner, mover, and leaver processes promptly updating access across systems? | Fixed | Leavers now lose access automatically. |
| 385 | Are security awareness and secure development training relevant to staff responsibilities? | Owner action | Training. |
| 386 | Are vulnerability disclosures and security reports handled through a documented intake process? | Gap (open) | Low. No security contact published. |
| 387 | Are penetration tests and independent assessments scoped, authorized, and followed by retesting? | Owner action | Independent penetration test before general availability. |
| 388 | Are security metrics meaningful, trendable, and tied to remediation rather than checkbox completion? | Gap (open) | Low. None. |
| 389 | Are architecture diagrams, inventories, and runbooks kept current enough to support incident response? | Needs check | Plan and deployment documents exist. |
| 390 | Are product changes evaluated for new abuse cases and unintended consequences? | Pass (code review) | Part of the plan's process. |

## Incident Response, Forensics & Recovery

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 391 | Is there a documented incident severity model with clear escalation authority? | Needs check | Severity model written; owner to name the decision-maker. |
| 392 | Are incident roles, communications channels, and decision rights defined and rehearsed? | Owner action | Assign roles. |
| 393 | Can compromised user sessions, API keys, service credentials, and integration grants be rapidly revoked? | Fixed | Sessions of one person can be ended; rotating the sign-in key ends all. |
| 394 | Can affected tenants, records, files, and integrations be isolated without unnecessarily impacting others? | Gap (open) | Low. Single tenant. |
| 395 | Are forensic logs and evidence preserved with integrity, access control, and time synchronization? | Pass (code review) | Append-only audit trail with times. |
| 396 | Are incident responders able to identify affected users, tenants, data classes, and time windows? | Pass (code review) | Audit trail queryable by person and time. |
| 397 | Are data exfiltration indicators and unusual access patterns available for investigation? | Needs check | Export records now exist; no alerting. |
| 398 | Are cloud control-plane and identity-provider audit logs retained independently of workloads? | Not applicable | No cloud yet. |
| 399 | Are backup deletion and encryption events monitored and protected by separate controls? | Gap (open) | Medium. Not monitored. |
| 400 | Are containment procedures tested for ransomware, credential compromise, tenant breach, and supply-chain incidents? | Gap (open) | Medium. Not rehearsed. |
| 401 | Are customer notification and regulatory assessment workflows defined and legally reviewed? | Owner action | Lawyer: CERT-In and DPDP notification. |
| 402 | Are external vendors and processors required to notify the organization of relevant incidents promptly? | Owner action | Vendor terms. |
| 403 | Are incident communications protected against impersonation and unauthorized disclosure? | Gap (open) | Low. None. |
| 404 | Are recovery images, infrastructure templates, and deployment artifacts trusted and integrity-verified? | Needs check | Rebuild from git. |
| 405 | Are restored systems checked for persistence, compromised credentials, and insecure configuration before reconnecting? | Needs check | Pre-reconnection checklist written. |
| 406 | Are post-incident reviews blameless, evidence-based, and assigned corrective actions? | Needs check | Review process written; owner to adopt. |
| 407 | Are lessons learned converted into regression tests, detections, and updated threat models? | Fixed | Findings became automated attack tests. |
| 408 | Are tabletop exercises conducted for high-impact scenarios and material architecture changes? | Owner action | Exercises. |
| 409 | Are incident response contacts and break-glass procedures tested periodically? | Owner action | Contacts. |
| 410 | Are recovery objectives validated against actual restore exercises rather than assumed documentation? | Needs check | One restore test done; recovery targets not set. |

## Physical, Workforce & Human-Factor Controls

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 411 | Are production access paths protected from shared accounts and unmanaged endpoints? | Gap (open) | High. Shared Director login; many logins with guessable passwords (parked P1). |
| 412 | Are privileged workstations and administrator sessions protected with strong authentication and endpoint controls? | Gap (open) | Medium. Second step required for privileged roles online (MFA_REQUIRED), off on this PC. |
| 413 | Are employee access rights limited by role and reviewed when responsibilities change? | Pass (code review) | Role and module based. |
| 414 | Are support workflows prevented from requesting passwords, MFA codes, or recovery secrets? | Owner action | Policy: never ask for passwords or codes. |
| 415 | Are support identity verification procedures resistant to caller impersonation and account-recovery manipulation? | Owner action | Procedure. |
| 416 | Are administrator actions performed through auditable, individually attributable accounts? | Gap (open) | Medium. Director login is shared (name typed at sign-in is recorded). |
| 417 | Are emergency access procedures time-limited, monitored, and reviewed after use? | Owner action | Procedure. |
| 418 | Are secrets prevented from being shared through chat, tickets, screenshots, or informal documents? | Owner action | A test password was shared in chat: change it. |
| 419 | Are phishing-resistant authentication methods used for high-impact workforce accounts? | Gap (open) | Low. Authenticator codes, not phishing-resistant. |
| 420 | Are employee offboarding and contractor termination events propagated promptly to all systems? | Fixed | Exit ends access at once. |
| 421 | Are vendor and temporary worker access grants time-bound and reviewed? | Gap (open) | Low. No expiry on grants. |
| 422 | Are devices accessing production data encrypted, patched, managed, and remotely revocable? | Owner action | Encrypt the server PC disk (BitLocker). |
| 423 | Are removable media and local exports controlled for sensitive data? | Owner action | Policy. |
| 424 | Are office, datacenter, and hardware access controls appropriate to hosted assets? | Owner action | Lock the server PC. |
| 425 | Are printed reports, screen sharing, meeting recordings, and support sessions considered in data exposure controls? | Owner action | Policy. |
| 426 | Are customer-facing communications and in-product announcements protected against impersonation? | Fixed | Only the administrator can send free-form company email. |
| 427 | Are abuse reporting and user safety escalation channels available and monitored? | Pass (code review) | Anonymous issues channel exists. |
| 428 | Are insider-risk controls proportionate, privacy-respecting, and focused on anomalous access rather than unsupported assumptions? | Pass (code review) | Audit trail only. |
| 429 | Are workforce security exceptions documented and time-limited? | Owner action | Record exceptions. |
| 430 | Are security responsibilities clear for employees who can access customer data or production systems? | Owner action | Assign. |

## Emerging Technologies & Specialized Attack Surfaces

| ID | Check | Status | Evidence and fix |
|---|---|---|---|
| 431 | Are passkey synchronization, device-bound credentials, and account recovery assumptions reviewed for the product's threat model? | Not applicable | No passkeys. |
| 432 | Are passwordless and federated identity flows protected against account-linking and issuer-confusion errors? | Not applicable | No federation. |
| 433 | Are browser extensions, plugins, and embedded app ecosystems granted only necessary permissions? | Not applicable | No plugins. |
| 434 | Are marketplace apps and customer-developed extensions sandboxed and reviewed before accessing tenant data? | Not applicable | No marketplace. |
| 435 | Are custom scripting, formula, query, and workflow builders constrained to safe capabilities? | Not applicable | No user scripting. |
| 436 | Are low-code/no-code automation steps authorized against the initiating user's current permissions? | Not applicable | No automation builder. |
| 437 | Are AI-generated workflow definitions validated before activation and restricted from privileged actions? | Not applicable | No AI workflows. |
| 438 | Are IoT or edge-device identities unique, rotatable, and revocable? | Gap (open) | Low. Devices identified by serial. |
| 439 | Are device enrollment, ownership transfer, and lost-device workflows protected against takeover? | Pass (code review) | New devices stay inactive until HR enables them. |
| 440 | Are telemetry ingestion endpoints authenticated and protected against spoofing and replay? | Fixed | See 311. Office network only. |
| 441 | Are signed firmware and secure update mechanisms used for managed device fleets where applicable? | Not applicable | Vendor firmware. |
| 442 | Are browser-based local network access and URL-preview features assessed for unintended internal reachability? | Pass (code review) | No URL previews. |
| 443 | Are QR codes, deep links, and generated invitations validated before sensitive actions are initiated? | Pass (code review) | Links use random tokens. |
| 444 | Are real-time collaboration cursors, presence, comments, and shared editing channels tenant-isolated? | Pass (code review) | Channel membership enforced. |
| 445 | Are synchronization conflict-resolution rules prevented from overwriting newer permissions or ownership state? | Not applicable | No sync conflicts. |
| 446 | Are digital signatures and document approval evidence bound to the correct user, document version, and intent? | Pass (code review) | A policy signature points to one stored version with its file hash, with name, time, address and device. Offer and agreement signatures not hashed. |
| 447 | Are cryptographic or blockchain integrations reviewed for key custody, transaction authorization, replay, and irreversible actions? | Not applicable | None. |
| 448 | Are smart-contract or external ledger dependencies independently assessed where they affect product security? | Not applicable | None. |
| 449 | Are geolocation, device fingerprinting, and behavioral signals treated as privacy-sensitive and not sole authorization factors? | Needs check | Location is used for punch: lawyer to confirm notice and consent. |
| 450 | Are newly introduced protocols and platform features reviewed before being trusted across a security boundary? | Pass (code review) | Reviewed through this register. |
