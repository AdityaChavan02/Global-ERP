# Compliance register: what the product must do, and which law says so

**Status:** v1, 2026-10-03. **This is research for the owner and their lawyer, not legal advice.** Every item that rests on a secondary source or could not be confirmed is marked in the underlying research files, and a lawyer must confirm the whole register before general availability (Master Plan §7 item 30).

**Why it exists.** The product is HR, payroll and attendance software with AI and voice features, biometric attendance, and a planned school System, sold to companies of 25 to 50,000+ employees, hosted and self-hosted, in India first and then the UAE, Saudi Arabia, Singapore, the UK, Australia, the EU, the US and Canada. The owner's instruction: the entire product (UI, code, flows, systems) must be compliant now and going forward.

**Scope honesty.** "Every law in the world" is not achievable. This covers the countries and blocs in the market plan (`MASTER-IMPLEMENTATION-PLAN.md` §1.2.10). Qatar, Kuwait, Oman, Bahrain, New Zealand and Kenya are covered only briefly.

**The research behind it (in `~/Downloads/`, each with a master table, official source links and an UNVERIFIED list):**

| File | Covers |
|---|---|
| `COMPLIANCE-A-DATA-PROTECTION-AND-PRIVACY.md` | 38 laws across 15 jurisdictions: privacy, biometrics, children, cross-border, breach, rights |
| `COMPLIANCE-B-AI-REGULATION-AND-AI-BUILT-CODE.md` | AI laws (EU AI Act, US states, UK, India, Gulf, Singapore, Australia, Canada), AI and children, AI-written code and model licences |
| `COMPLIANCE-C-CYBERSECURITY-SUPPLY-CHAIN-AND-OPENSOURCE.md` | 84 rows: cybersecurity and incident law, the EU Cyber Resilience Act and NIS2, open-source licence duties, export control, e-signature, retention, accessibility, marketing rules, tax |
| `COMPLIANCE-D-CODEBASE-GAP-AUDIT.md` | Our own code and screens measured against the above |

---

## 1. Dates that matter (as of 2026-10-03; confirm each before relying on it)

| Date | What | Source file |
|---|---|---|
| 2 Feb 2025 | EU AI Act: prohibited practices (including emotion recognition at work) and AI literacy apply | B |
| 2 Aug 2025 | EU AI Act: general-purpose model rules | B |
| 13 Nov 2025 | India DPDP Rules 2025 published; Data Protection Board and definitions in force | A |
| 1 Jan 2026 | Illinois HB 3773 (AI in employment) | B |
| 5 Feb 2026 | UK automated-decision rules (Arts 22A to 22D) in force | B |
| 2 Aug 2026 | EU AI Act Article 50: chatbots must say they are AI, generated content must be marked | B |
| **11 Sep 2026** | **EU Cyber Resilience Act Article 14: reporting of exploited vulnerabilities and severe incidents already applies** | C |
| 13 Nov 2026 | India DPDP: consent managers | A |
| 2 Dec 2026 | EU AI Act: two new prohibitions; marking grace period for older systems ends | B |
| 10 Dec 2026 | Australia: automated-decision transparency rule | B |
| 1 Jan 2027 | Colorado SB 26-189 (replaced the earlier AI Act); California automated-decision regulations deadline | B |
| 12 Jan 2027 | EU Data Act: no cloud switching fees | C |
| **13 May 2027** | **India DPDP: all core duties start; IT Act s.43A and the SPDI Rules fall away; 72-hour breach report to the Board; grievance reply within 90 days** | A |
| 2 Dec 2027 | EU AI Act: Annex III high-risk rules (employment, education, biometrics), after the Digital Omnibus delay (Regulation (EU) 2026/1744, in force 27 Jul 2026; EUR-Lex text still to be checked) | B |
| 11 Dec 2027 | EU Cyber Resilience Act: full application (SBOM, vulnerability policy, 5-year fixes, CE marking) | C |
| 2 Aug 2028 | EU AI Act: product-embedded high-risk rules | B |

**Breach clocks run at once:** India CERT-In 6 hours; India DPDP 72 hours to the Board; EU and UK 72 hours (and EU Cyber Resilience Act 24 hours for early warning); Singapore 3 calendar days; California 30 days.

---

## 2. Decisions made on the owner's behalf (2026-10-03; each can be reversed by the owner)

| # | Decision | Why (law driving it) |
|---|---|---|
| R1 | **Strictest common denominator.** Implement the highest bar anywhere in the market plan as the global default; tenant settings may relax it only where the law allows | One product, many countries; retrofitting per country is the costly path |
| R2 | **AI scope rule.** GlobalERP ships only minimal-risk and transparency-class AI. **Never built:** emotion or sentiment analysis from face or voice, biometric categorisation (prohibited in the EU since Feb 2025). **Not built until a funded provider-grade compliance programme exists** (risk management, bias testing, decision logs, human oversight, conformity): CV screening or ranking, individual performance or productivity scoring, individual attrition or burnout prediction, AI task or shift allocation by personal traits. These are "high-risk" under the EU AI Act, and US state laws and vendor-liability case law (for example Mobley v. Workday) attach. **Allowed:** aggregate and team-level analytics, document reading with human confirmation, drafting with human send, a retrieval-only voice assistant with an AI label. A continuous-integration test blocks any feature on the prohibited list from shipping | EU AI Act Art 5 and Annex III; GDPR Art 22; Illinois HB 3773; California, Colorado and NYC rules; B |
| R3 | **Biometric attendance is off by default per customer.** A customer administrator completes a legal-basis checklist (country, necessity, a non-biometric alternative offered, works-council or union agreement where relevant) before enabling. Always offer a card, PIN, QR or mobile alternative with identical pay consequences. Per-employee written release (electronic signature accepted), refusal recorded without penalty. Store only irreversible templates, never raw images, encrypted; delete on exit or within a published period; no other use, no sale. Quebec: block until the regulator disclosure is recorded | GDPR Art 9 and 35; Illinois BIPA ($1,000 to $5,000 per person); DPDP; Saudi PDPL; Dutch and Italian fines, ICO v. Serco; A |
| R4 | **Children.** "School" is a separate customer type. No self-sign-up by minors; student and parent accounts are created only through the school or guardian flow. Date of birth at account creation; age thresholds follow the country (under 18 India, UAE, Australia; under 16 Germany, Ireland, Netherlands; under 13 US, UK, Singapore). Verifiable parental consent; no tracking, behavioural advertising or profiling; location off by default; **AI features off for minors and no training on children's data**. Employees' dependents: collect only what a benefit needs, with the employee as the consenting adult and no child login | DPDP s.9 and Rules 10 and 12; GDPR Art 8; COPPA; UK Children's Code; EU AI Act (education is high-risk, student emotion inference prohibited); A, B |
| R5 | **Notice and consent.** Core employment processing (payroll, attendance, statutory filings) does **not** rely on consent; the lawful basis is recorded per purpose per country. Consent only for optional things (marketing, optional AI, voice recording, photo), separate, unticked, per purpose, withdrawable in one click, with a consent receipt history. A layered privacy notice at first sign-in and in the footer; an "what your employer sees" page for monitoring features; a visible grievance officer and data-protection contact | GDPR Arts 6, 7, 13, 14; DPDP ss.6 and 7 and Rule 3; Singapore PDPA; A |
| R6 | **Rights and deletion.** An in-app "My data" centre (view, correct, download, request deletion, withdraw consent, complain) with deadline timers; the strictest practical response time is 30 days. Employee deletion erases profile fields not needed for statutory records and keeps required payroll, tax and attendance records and the minimum logs, showing the person exactly what is kept, why and until when. Tenant offboarding: full export, then verified deletion with a certificate | GDPR Arts 12 to 22; DPDP ss.11 to 14 and Rule 14; EU Data Act; A, C |
| R7 | **Retention default** for payroll, attendance and statutory registers: 8 years after the financial year, configurable per country. Security logs: at least 1 year, and 180 days inside India. Accounting-style audit trails cannot be switched off | India Companies (Accounts) audit-trail rule and DPDP Rule 6 and 8; CERT-In directions; other countries per table in C |
| R8 | **One incident console** that produces the customer notice, the CERT-In 6-hour report, the DPDP 72-hour report, the EU and UK 72-hour report and, when we sell into the EU, the Cyber Resilience Act 24-hour early warning. Contract promise to notify customers within 24 hours | CERT-In Direction; DPDP Rule 7; GDPR Art 33; CRA Art 14; C |
| R9 | **Hosting region per customer**, with logs and backups pinned to it; the region is shown in the privacy notice. AI and voice processing defaults to the customer's region; any outside model call or offshore processing needs customer opt-in and a disclosed transfer basis (already gated by `ALLOW_EXTERNAL_AI`). A published sub-processor list with countries and change notice. No training of shared models on customer data without explicit opt-in | CERT-In log residency; Saudi and UAE transfer rules; GDPR Chapter V (India has no EU adequacy decision); DPDP s.16; A |
| R10 | **EU Cyber Resilience Act readiness.** Treat the self-hosted installer, container images and device connectors as in-scope products with GlobalERP as the "manufacturer". Before the first EU sale: register on ENISA's reporting platform, name reporting contacts, decide on an EU authorised representative, publish a vulnerability disclosure policy and `security.txt`, produce a software bill of materials for every release, commit to free security fixes for at least 5 years. Full conformity by 11 Dec 2027 | CRA Arts 13 and 14; NIS2 (we are plausibly an "important" cloud provider, a legal judgment for the lawyer); C |
| R11 | **Licence compliance** follows the green, amber and red tiers in the Master Plan §2.10. **Replace PyMuPDF** (AGPL, installed in the product image, imported by five legacy PDF scripts) with the permissive libraries already installed (pypdfium2, pdfplumber/pdfminer.six). **Replace the currency feed:** `yfinance` scrapes Yahoo's unofficial API and states it is for personal use only; use a licensed or official reference-rate source and confirm its reuse terms. A licence and SBOM scan in CI fails on any red component. A third-party notices file ships with the product. Two amber items need a lawyer's note: the LGPL image library bundled with `sharp`, and one icon pack's custom licence | Open-source licence terms as copyright and contract (Jacobsen v. Katzer; Artifex v. Hancom; Entr'ouvert v. Orange); CRA Art 13(5); this session's dependency scan (1,054 JavaScript entries and the Python images) |
| R12 | **AI-written code policy.** All AI-assisted code is reviewed by a person; every AI-assisted change carries a provenance line in the commit; a licence scanner runs on every build; nobody asks an AI tool to reproduce a named copyleft project's code; only accounts on commercial terms (no training on inputs, ownership and indemnity stated) are used for source code; prompts never contain customer data or secrets. Copyright in purely AI-generated code is weak in the US (human authorship required), so the human contribution must be real and documented | US Copyright Office position and Thaler v. Perlmutter (certiorari denied 2 Mar 2026); Doe v. GitHub; AI coding tools' own terms; B |
| R13 | **AI product duties.** Disclosure label on every AI interaction and on AI-generated text, with a machine-readable marker; a human-review gate in the Action Registry that refuses an AI-originated commit affecting a person's pay, hiring, discipline or access without a recorded human approval; a decision log; a "why this" panel; opt-out and appeal; a per-customer, per-country kill switch for each AI feature; model and system cards; a customer contract clause fixing the intended purpose and flowing down the model licences (the Gemma and Llama terms bar certain employment uses) | EU AI Act Arts 4, 14, 26, 50; GDPR Art 22; CCPA ADMT; Australia; B |
| R14 | **Accessibility and language.** Target WCAG 2.2 AA, a keyboard path and screen-reader labels, and a text equivalent for every voice path. The EU Accessibility Act is generally outside a pure B2B HR tool but government and large buyers ask for a VPAT | WCAG; ADA and Section 508 for public customers; India RPwD judgments; C |
| R15 | **Messaging and marketing.** Any WhatsApp, SMS or email we send for our own marketing follows the local rule (India TRAI DLT registration, UK PECR, EU ePrivacy, US CAN-SPAM and TCPA, Singapore Spam Control Act, Australia Spam Act); WhatsApp Business forbids open-domain AI bots (since 15 Jan 2026). Cookie banner only for non-essential cookies, with "reject all" as prominent as "accept" | Cited laws; C |
| R16 | **Contract and trust pack** shipped as product pages: privacy notice, terms, data-processing agreement with standard clauses (EU, UK addendum, India), sub-processor list, security pack (architecture, backup and restore evidence, breach process), AI intended-purpose clause, liability cap, vulnerability policy | GDPR Art 28; DPDP; CRA; NIS2 customers' flow-down; A, C |
| R17 | **Sanctions and export screening.** Do not sell enterprise-management software, including updates and cloud, into Russia (EU Regulation 833/2014 and the US determination); screen customers against sanctions lists; self-classify strong encryption for US export rules and file the annual report if the exception requires it | EU and US sanctions law; US EAR; C |

---

## 3. The on-screen and in-flow checklist (strictest rule in each area)

Full list with the law behind every line is in `COMPLIANCE-A-...` part (c). Headings:

- **C1 Sign-in and account security:** unique accounts; hashed passwords; multi-factor sign-in offered to all and **enforced for admin, HR and payroll roles**; idle and absolute session timeouts, device list, remote sign-out, new-device alerts; lockout and breach-password checks; tamper-evident log of every view and export of payroll, ID and biometric data; support "log in as" only with customer approval, time-boxed and logged; field masking of Aadhaar, PAN and other IDs with a reason code to reveal; clock sync.
- **C2 Consent and lawful basis**, **C3 notices and transparency**, **C4 biometric attendance**, **C5 children and age gating**, **C6 rights, grievance and data-protection contact**, **C7 deletion and retention**, **C8 export and portability**, **C9 hosting region, sub-processors and AI processing region**, **C10 incident readiness**, **C11 customer contract package**: as in decisions R3 to R16 above.

---

## 4. Where the product stands today

The measured gap list comes from the audit of our own code and screens (`COMPLIANCE-D-CODEBASE-GAP-AUDIT.md`, summarised in section 5 once complete), plus the earlier findings in `RESILIENCE-AND-SCALE.md` §3. Known today, from this session:

- **Done:** outside AI providers are off unless the customer opts in (`ALLOW_EXTERNAL_AI`); the text-to-SQL assistant is contained; storage upload, list and delete paths are confined and list, delete and the mail relay now need login; the container runs in Indian time; the ESI rule is corrected; one proven restore.
- **Also done 2026-10-03:** a health route that checks the database, a global error handler that never exposes internals, graceful shutdown, log-size limits, a health check, and a "wait for a healthy database" start order, all tested live.
- **Open and serious** (the audit in section 5 confirms them): committed secrets (rotate); tenant isolation; about 60 handlers without login; no backups schedule, monitoring or alerts; payroll calculated in the browser; PyMuPDF (AGPL) in the image; no privacy notice or consent flow; no data-subject-rights centre; no retention or purge; no age handling; CORS reflecting any origin; no TLS.
- **Also done 2026-10-04:** `yfinance` removed and replaced with Frankfurter (ECB open data, commercial use permitted, no API key required). `deploy.ps1` and `backup_db.ps1` scripts added. `Employee_Master_Template.xlsx` generated (55-column template for bulk employee import). Database and storage volumes now bind-mounted to `./data/` folder so all data stays within the project folder and is never committed to git.

---

## 5. Audit of our own code and screens (2026-10-03)

Full evidence, with file and line for each finding and no secret values: `~/Downloads/COMPLIANCE-D-CODEBASE-GAP-AUDIT.md`. Read-only; nothing in the code or database was changed by the audit. **Result: 0 areas compliant, 4 partial, 9 gaps.** (The audit ran while the fault-injection tests were restarting the containers; read its results with that in mind. Authenticated behaviour was not exercised.)

| # | Area | Rating |
|---|---|---|
| 1 | Consent and notice | Gap |
| 2 | Data-subject rights, grievance, exit, retention | Gap |
| 3 | Special and sensitive data (the biometric design alone is partial) | Gap |
| 4 | Logs, telemetry, access audit trail | Partial |
| 5 | Authentication and account flows | Gap |
| 6 | Minors and age (the school System is not yet applicable) | Gap |
| 7 | AI features (voice not yet applicable) | Partial |
| 8 | Processors and cross-border flows | Gap |
| 9 | Retention and backup | Gap |
| 10 | Security basics that laws name | Gap |
| 11 | Accessibility and language | Partial |
| 12 | Electronic records and signatures | Partial |
| 13 | Vendor artefacts and licences | Gap |

### 5.1 The 15 most serious gaps, ranked

1. About 60 handlers need no login, including onboarding lists holding Aadhaar, PAN, bank and nominee data, and every uploaded document is public through the `/storage` mount (partly fixed 2026-09-30: storage list, delete and the mail relay now need login).
2. Credentials are committed to git (JWT key, database password, third-party keys, `.env*` files, the reference-keys file), and tracked seed SQL holds about 93 third-party e-mail addresses and is baked into the image.
3. No privacy notice, consent record or purpose statement on sign-in or on any public page that collects Aadhaar, PAN, bank, nominee-children and health or conviction answers; biometric attendance has no notice or written release.
4. Sensitive columns are clear text with no field encryption (though pgcrypto and Vault are installed); whole employee rows are copied into the audit log on create, update and exit; the database has no row-level policies, so by code reading any signed-in user could read those audit rows (not exercised).
5. The AI path sends unmasked special-category rows to outside providers, runs text-to-SQL as a superuser with a department filter that does nothing, and the outside-AI switch is a server setting with no customer opt-in or decision log (off today).
6. No backups, no continuous archiving, no tested restore design for erasure to reach backups (one manual restore drill passed 2026-10-03).
7. No access, export, correction or erasure flow. "Delete employee" only sets the status to exited and leaves every personal column; nothing anonymises or purges; the cascade-delete keys would destroy statutory records.
8. No TLS, the secure cookie flag is off, **CORS reflects any origin with credentials (confirmed live)**, no security headers, the front end is the Vite development server, the backend runs as root, and `npm audit` reports 30 backend vulnerabilities (26 high) and 12 frontend (1 critical, 9 high).
9. Account-takeover controls are missing: no login or reset throttling, a six-digit reset code with no attempt limit, no multi-factor sign-in, sessions that survive exit and password change, temporary passwords e-mailed in clear, and a timing difference between known and unknown e-mails.
10. No processor contracts, sub-processor list or transfer mechanism; payslip PDFs go through Resend and every page view sends visitor IPs to Google Fonts.
11. The product image installs PyMuPDF (AGPL-3.0) used by five legacy PDF scripts while permissive alternatives are already in the image; `yfinance` (a personal-use scraper) is the commercial currency source and `frozendict` is LGPL; there is no LICENSE file and no third-party notices.
12. Date of birth is free text with no age gate or adolescent handling, although interns and contract labour are first-class; nominee children's data is stored unencrypted and kept forever.
13. Biometric attendance has no retention schedule; raw device lines and verification modes are kept forever; the device push is unauthenticated by default.
14. None of these exist: breach runbook, data-processing agreement template, privacy policy, terms, record of processing, impact assessment, `security.txt`, software bill of materials.
15. The audit log is mutable and unchained; offer and agreement acceptance is a typed name with a client-controllable IP and no frozen terms or document hash; payslip and finance edits have no edit log.

### 5.2 Who receives personal data (processors and cross-border flows)

| Processor | Personal data | Location | Can it be switched off? | Contract or notice in the repository |
|---|---|---|---|---|
| Resend (email) | All e-mail: payslip PDFs, temporary passwords, reset codes, offer and onboarding links | Tenant region unknown | Only by unsetting the three `MICROSOFT_*` variables (then e-mail fails) | None |
| Groq, Cerebras, OpenRouter | Chat prompts and history, unmasked rows, embeddings, invoice and PDF images | USA; OpenRouter forwards to unknown hosts | Yes: `ALLOW_EXTERNAL_AI` (off today) | None |
| Cohere, Voyage (dormant Python service) | Document text | Unknown | Dormant | None |
| Google Fonts | Visitor IP and browser on every page | USA | Yes: self-host (one font is Google-hosted) | None |
| exchangerate-api.com | Visitor IP and currency code (browser fallback) | Unknown | Remove the fallback | None |
| Yahoo Finance via `yfinance` | Currency pair only | USA | Replace the source | n/a |
| GST portal | Vendor GSTIN and captcha | India | User-initiated only | Portal terms not reviewed |
| Cloudflare R2, Cloudinary, Qdrant | Documents and vectors | Unknown | Dormant code | None |
| Biometric device vendors | Templates and logs depending on the customer's device setup | Unknown | Customer side | None |

There is no SMS, WhatsApp, payment, analytics, error-tracking or maps provider in either codebase.

### 5.3 Ten-day compliance sprint (the smallest fixes that remove the most legal exposure)

Not started; needs the owner's go-ahead (Master Plan §7 item 31). Items marked (owner) cannot be done without the owner.

| Day | Work |
|---|---|
| 1 | **(owner) Rotate every credential**; untrack the `.env*` files and tracked seed SQL; refuse to start without a strong `JWT_SECRET`; keep `ALLOW_EXTERNAL_AI` off |
| 2 | Deny-by-default login layer with an explicit public list (candidate token routes only); replace the public `/storage` mount with an authenticated route; add the route-enumeration test |
| 3 | A first privacy notice with a versioned acknowledgement (reusing the existing policy-acknowledgement pattern) on sign-in and the public forms; grievance officer and data-protection contact fields; a biometric notice with a signed-release checkbox |
| 4 | Audit log records changed fields only, not whole rows; audit views limited to HR and admin in code; mask bank, UAN, passport, licence and date of birth; drop the photo from list responses |
| 5 | Remove sensitive tables and columns from the AI schema, validator and prompts; add an AI event log; replace the environment switch with a per-customer opt-in and name the providers in the chat footer |
| 6 | A TLS proxy with HSTS; `NODE_ENV=production`; helmet and a content-security policy; pin CORS to known origins; run containers as non-root; serve the front end as static files |
| 7 | Throttle login and reset with attempt counters; constant-time unknown-user path; revoke sessions on exit and password change; bcrypt cost 12; TOTP for privileged roles if time allows |
| 8 | Nightly dump plus storage copy to a second disk and an off-site bucket, and one scheduled restore drill; a retention table; a nightly anonymise and purge job (candidates first); an "anonymised" state; a per-employee export |
| 9 | Port the five PyMuPDF scripts to pypdfium2 and pdfplumber and drop PyMuPDF from the Dockerfile; replace `yfinance` with a licensed or ECB rate feed; self-host the font and delete the exchangerate-api fallback; stop e-mailing payslip PDFs (send a link behind login); add a LICENSE file, third-party notices, sub-processor list and SBOM in CI; run `npm audit fix` and replace `xlsx` |
| 10 | `security.txt` and a security policy; breach runbook; record of processing; data-processing agreement template; draft the privacy policy and terms for the lawyer; typed date of birth with an under-14 block and an under-18 flag; label and error accessibility fixes; a signature event that freezes the offer terms and a document hash |

### 5.4 What the audit could not verify

Authenticated endpoint behaviour (including the audit-log visibility conclusion); whether the row-level-security connection setting is set at runtime; disk encryption on the host; the Microsoft 365 tenant region and the retention or training terms of Groq, Cerebras and OpenRouter; exact statutory text for several laws; colour contrast (estimated from tokens) and screen-reader behaviour; Python dependency vulnerabilities; whether the local-storage fallback in the onboarding form runs in production; and whether the tracked seed SQL holds more than e-mail addresses (only counts were taken).

---

## 6. What this needs from the owner

1. **A technology and data-protection lawyer** on a defined engagement (Master Plan §7 item 30): confirm this register, the UNVERIFIED items in the research files, the licence approach, the data-processing agreement and the role question (processor or controller) per country.
2. **A named privacy contact** (a data-protection officer or grievance officer) whose name appears in the product and notices.
3. **A decision on which countries are real in the next 12 months**, because the register's depth for each is paid for in expert time (Master Plan §1.2.10 and §7 item 29).
4. **Approval of the AI scope rule (R2)**, because it removes four AI feature ideas from the roadmap.

---

## Owner decision, 2026-11-14: amendment to R2 (individual performance scoring)

The owner reversed the part of R2 that said individual performance scoring is not built, for one narrow case: a fixed, published, deterministic formula (no AI, no learning, no hidden inputs). Implemented in `rag_backend/src/services/performanceScore.service.ts`: attendance 30%, punctuality 25%, full days 15%, department head review 30%; bands Excellent / Good / Needs attention / Concern.

Conditions attached to the decision (they are what keeps this inside the register's other rules; a lawyer must still confirm before general availability and before any customer outside India):
1. **Advisory only.** The score never changes pay, attendance, leave or discipline by itself. A person decides.
2. **Transparent.** Every score shows its parts and the formula; the employee sees their own score and its breakdown on My HR Dashboard (GDPR Art 12 to 15 style access; DPDP s.11).
3. **Human input is part of it.** The department head review is a person's judgement; a missing review is left out, never counted as a bad review.
4. **No AI, no emotion or sentiment analysis, no biometric inference** (the never-built list in R2 is unchanged).
5. **Not used to rank candidates or to decide hiring** (CV screening stays prohibited).
6. **Contract workers are not scored.**
7. **Still excluded:** any prediction of attrition or burnout, and any task or shift allocation by personal traits.
This is a business decision of the owner, not legal advice; EU/UK customers (GDPR Art 22, EU AI Act Annex III employment) would need the full high-risk programme before this is switched on for them.

## Owner decision, 2026-11-27: amendment to R3 (face and location for phone punch)

The owner decided that where an employee is enabled for phone punch, face recognition and location are **required**: no consent choice, no location-only option, no in-app withdrawal. Each person reads a notice before first use. Unchanged: off by default, the administrator checklist, encrypted irreversible templates only (no images), deletion on leaving or when phone punch is switched off, and no other use.

**This departs from R3** (non-biometric alternative with identical pay, per-employee written release) and from the strictest-common-denominator rule R1. It was raised with the owner before building. **A lawyer must confirm it before use**, in particular under India DPDP; it must not be offered in jurisdictions that require biometric consent or an alternative (GDPR Art 9, Illinois BIPA, Saudi PDPL, Quebec).

## Owner decision, 2026-11-29: pictures and places at phone punch, PIN sign-in

**Further amendment to R3.** A phone punch is now accepted from anywhere (clients, banks), and each punch keeps the position, nearby place names, the person's note and **a small picture taken at that moment**. This replaces the earlier "encrypted templates only, no images" safeguard for punches. Safeguards: both encrypted with AES-256-GCM; visible only to people who work attendance for everyone, or payroll; every picture view is audited; pictures deleted after 90 days; notice version `2026-11-v3-picture-and-place` must be read first; location read only on the punch screen, never in the background. **A lawyer must confirm before use**: the retention period, the lawful basis for pictures and location of employees, and the notice wording.

**New recipients of data.** OpenStreetMap services (Overpass, Nominatim) receive punch coordinates only, to name the place; the OpenStreetMap tile server receives the map area viewed and the site address. Add them to the sub-processor list. Data is ODbL: keep the attribution on maps; ask the lawyer about storing looked-up names.

**PIN sign-in.** Six digits, only on a device set up for it, locked after five wrong tries, second step (passkey) still applies to privileged accounts.

**Risk noted, owner's choice:** a script can give logins one shared starting password (`deploy/cloud/set-starting-passwords.ps1`). Until each person signs in, anyone knowing their email could take the account. The `-Unique` mode avoids this.

## Owner decision, 2026-11-30: sign-in by mobile number and PIN only

Online, email and password sign-in are switched off (`PIN_ONLY=true`; removing it brings them back). Staff first use a common starting PIN that only lets them choose their own; finance, HR, directors, senior management and administrators get an individual starting PIN. Five wrong tries pause the account 15 minutes, fifteen stop it until reset. Passkey as second step is unchanged for privileged accounts. Only an administrator or the rules owner may change a sign-in number or reset a PIN; each is audited.

**Risk accepted by the owner:** a six-digit PIN from any device is weaker than a password; until a staff member first signs in, someone who knows their mobile number and the common PIN could take their account. **To confirm with the lawyer** (reasonable security safeguards, DPDP Rule 6).

## Owner decision, 2026-11-30: passkey is optional

Anyone offered a passkey may skip it, including finance, HR, administrators and directors. **Risk accepted by the owner (confirmed when asked):** an account that skips is protected by the mobile number and six-digit PIN alone, including salary, Aadhaar and bank access. Each skip is recorded in the audit log. To raise with the lawyer.

## Owner decision, 2026-12-01: no movements at punch time

Blinking and turning the head are asked only when the face is set up. A punch takes the picture by itself as soon as the face is seen. Unchanged: the face must match, one-time server challenge, picture and place kept for HR, doubtful punches wait for HR.

**Risk accepted by the owner:** without the movement check, a good photograph or a screen showing the person's face may pass the face match. The remaining guard is HR looking at the punch pictures. **To raise with the lawyer and review if misuse is seen.**

## Note, 2026-11-27: phone notifications (Web Push)

Notifications can be switched on per device by the person (opt-in, switched off again on sign-out). The push sent to the browser maker (Google, Mozilla, Apple, Microsoft) carries no content; the device reads the text from our server. The stored item is the device push address. List those push services as sub-processors.

## Note, 2026-11-27: non-compliance pictures and medical policy details

A picture may be taken when logging missing uniform or safety gear. It is a small copy, stored in the database, visible to HR, Finance, the director, the department head and the person, and removed with the entry. A retention period for these pictures is still to be set by the owner and confirmed by the lawyer, and the person should be told that pictures may be taken. Medical (insurance) policy number, insurer and validity are visible to the person and HR only.

Phone punch (face and location) is switched on for every active employee by default from 2026-11-27 (owner decision); HR can switch a person off.

## Note, 2026-12-01: department heads see their people's records

Owner's decision, replacing that of 2026-11-27: a department head sees the whole record of the people under them (including bank, PAN, UAN, addresses and medical insurance policy; Aadhaar stays masked), never salary. Health and criminal-conviction answers are still not shown to heads. Each full view is written to the audit log. **A lawyer must confirm** the purpose limitation under DPDP and the notice to employees.

## Note, 2026-12-01: department heads see punch locations and time at outside places

Owner's decision, extending R3: a department head sees, for their own people only, where and when they punched by phone, what they wrote, and the time between an outside In and their next punch. Not the picture, not the face score. HR, finance and senior management see everything as before. Time at a place is worked out from punches only; location is still never read in the background. The notice was reissued (`2026-12-v4-department-head`), so each person reads it again before their next punch; their face set-up is kept. **A lawyer must confirm** the new recipient and the wording.

## Note, 2026-12-01: Google Maps replaces OpenStreetMap for phone punch

Owner's decision. The map is the Maps Embed API; the address and nearby places come from the Geocoding API and Places Nearby Search, asked only when someone opens a punch and **never saved** (Google Maps Platform terms allow no caching of addresses). Google receives the map position, not the person's identity. Daily limits are set at 2,000 address and 1,000 nearby lookups. The notice was reissued (`2026-12-v5-google-maps`). Names saved earlier from OpenStreetMap stay on the old punches until they are deleted with them. **A lawyer must confirm** the transfer of location to Google (which may process it outside India), the Google terms and privacy-policy wording the notice must carry, and the Maps Platform terms themselves.

## Note, 2026-12-02: no passkey or second step at sign-in

Owner's decision: the passkey offer and the passkey check are removed for everyone, and the Access and Roles button that cleared a second step is gone. After a correct mobile number and PIN, every person, including finance, HR and directors, goes straight in. This replaces the "enforced for admin, HR and payroll" line in C1 and the passkey notes above. Salary, bank and Aadhaar access is now protected by the PIN alone (five wrong tries pause an account for 15 minutes). Existing passkey records stay in the database unused. **A lawyer should confirm** this against the register's own strictest-common-denominator rule.

### Leave detection for outside phone punches (added 2026-12-02, NOT YET PUBLISHED)
After an In punch made away from the office, the phone page keeps reading location (page must stay open; web browsers give no background location) until the person is about 50 m from the punch spot or punches Out. Only one event row (LEFT or LOST, distance, accuracy) is stored in `hr_phone_presence`; no position trail. This reverses the earlier line "location read only while punching". Before publishing: owner approval, the consent notice text and version must say this (face set-up is kept via SAME_METHOD_VERSIONS), and the lawyer should confirm.

## Note, 2026-12-24: Android app (built, NOT YET PUBLISHED)
- **New processor:** Google Firebase Cloud Messaging, for notifications in the app. It receives the phone's device token and
  a fixed text ("You have a new notification"); no HR content.
- **New data held:** that device token, per person, removed on sign-out.
- **Fake-location check:** done on the phone; a punch is refused there and nothing about it is stored.
- **Consent choice for face and location:** built (agree, refuse, withdraw with face data deleted) but **off**, so the
  2026-11-27 amendment still applies until the owner switches it on.
- `/privacy` and `/delete-data` pages drafted; lawyer review outstanding.
- **Libraries added:** `@capacitor/push-notifications` (MIT) and its Android dependency Firebase Messaging (Apache-2.0).
