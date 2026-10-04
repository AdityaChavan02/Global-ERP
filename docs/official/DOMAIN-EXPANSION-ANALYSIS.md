# Domain Expansion Analysis — what else GlobalERP can tackle

**Status:** COMPLETE (research finished and selection made 2026-09-29). This file holds the selection method and the result. It is a **roadmap input, not a build commitment**: the build focus stays HRMS only (Master Plan §0.4). Adding a domain to the catalog changes nothing about what gets built next.

**Raw research (in `~/Downloads/`):**

| Slice | File |
|---|---|
| A. Medical and health | `DOMAIN-EXPANSION-A-MEDICAL-HEALTH.md` |
| B. Business functions (marketing, legal, finance, IT, admin, sales channel, operations) | `DOMAIN-EXPANSION-B-BUSINESS-FUNCTIONS.md` |
| C1. Industries: education, real estate, hospitality, retail, agriculture, automotive, transport, personal services | `DOMAIN-EXPANSION-C1-INDUSTRIES-SERVICES-COMMERCE-LAND.md` |
| C2. Industries: manufacturing sub-sectors, energy and infrastructure, professional services, social sector, other regulated | `DOMAIN-EXPANSION-C2-INDUSTRIES-MFG-PROFESSIONAL-SOCIAL.md` |

---

## 1. The four shapes a domain can take

Not every new domain deserves its own System. Choosing the right shape is most of the decision.

| Shape | What it is | When it fits | Effort |
|---|---|---|---|
| **Own System** | A new purchasable product with its own core object, screens, rules and roadmap (like HRMS or Helpdesk) | The domain has a core record that no existing System owns, and it is big enough to sell alone | High |
| **Extension** | A module inside a System that already exists (for example marketing automation inside CRM, occupational health inside HRMS) | An existing System owns the core record and the domain adds functions around it | Low to medium |
| **Industry pack** | Starter configuration on existing Systems: fields, forms, reports, numbering, workflows, sample data, price list (Master Plan §1.6) | Most of the workflow already exists and only the vocabulary and defaults differ | Low |
| **Partner or integrate** | Connect to a specialist product instead of building | The domain is deeply regulated or dominated by a strong incumbent, and connecting still solves the customer's problem | Low |
| **Skip for now** | Not worth it yet | Any of the gates below fail | None |

## 2. Scoring (each 1 to 5, five is most favourable, total out of 30)

| Score | Meaning at 5 | Meaning at 1 |
|---|---|---|
| Market | Very large count of buyers in India, and clear pain | A few thousand buyers or weak pain |
| Reuse | Most of what is needed already exists in our Systems | Almost everything is new |
| Expertise-ease | Little domain knowledge needed, or an expert is easy to hire or partner with | Deep expertise needed that is scarce or licensed |
| Regulatory-ease | Light regulation | Heavy licensing, clinical or financial liability |
| Incumbent-gap | Weak or unloved incumbents | Strong, cheap, loved incumbents |
| USP-fit | Voice, WhatsApp, offline, self-hosted and Indian languages matter a lot | Those advantages don't matter |

## 3. Selection rules (decided 2026-09-29, applied the same way to every domain)

A domain is only **selected** when it passes all the gates.

1. **Expertise gate.** We can name the expert role we would hire, partner with or contract, and it needs no more than about 30 days of that person's time before a first build. Where the domain needs a licensed professional's sign-off (clinician, advocate, CA), that person must be identified before build, not after.
2. **Liability gate.** A wrong answer from our software must not directly harm a patient, cost someone a legal right, or move regulated money on our own authority. Where it could, the product may only draft, and a licensed person decides (Master Plan §1.7 rules 1 and 7). Domains that need us to make the clinical, legal or financial decision itself are **Partner or integrate** or **Skip**.
3. **Reuse gate.** For a new **Own System**, at least half of the work must be reuse of Core and existing Systems (Billing, Accounting, CRM, Inventory, HRMS, Helpdesk, Compliance). Otherwise it is a separate company's worth of work.
4. **Neighbour gate.** Prefer domains that share workflows with our first customer (a factory or EPC company with contract labour and biometric attendance), because that is where we already know the buyer.
5. **Score gate.** Total of at least 20 out of 30 for **Own System**, at least 17 for **Extension** or **Industry pack**. **Amended 2026-09-30 (buyer is any company of 25 to 50,000+ employees):** the Market score must be computed from the count of buyers with 25+ employees, not from all firms in the segment. The raw scans counted micro-businesses, so their Market scores overstate small-firm segments; read them together with the sizing tags in §5. Size sets a tag (large, mid, small-but-real) that affects **sequencing and effort, never inclusion**: no kind of company is excluded or demoted by size.
6. **Sequence gate.** Nothing starts before HRMS meets its exit criteria (§0.4a). Selected domains join the roadmap in dependency order, and only a domain with a named design partner (a real customer waiting) moves from roadmap to build.

## 4. Result (decided 2026-09-29)

### 4.1 What was scanned

**214 domains** across four slices: medical and health 33, business functions 61, industries part 1 (education, real estate, hospitality, retail, agriculture, automotive, transport, personal services) 63, industries part 2 (manufacturing sub-sectors, energy and infrastructure, professional firms, social sector, other regulated) 57. Each has a row with buyer count, incumbents, reuse of our Systems, new functions needed, expertise needed, regulation, six scores and a verdict, in the four files listed at the top.

**The main finding: almost nothing needs a new System.** Where the scans gave clean verdict counts, they were:

| Slice | Own System | Extension | Industry pack | Partner or integrate | Skip for now |
|---|---|---|---|---|---|
| Business functions (61) | 2 | 41 | 4 | 7 | 7 |
| Industries part 1 (63) | 3 | 7 | 43 | 5 | 5 |
| Industries part 2 (57) | 0 | 7 | 37 | 4 | 9 |

The medical scan reached the same shape: the strong entries were extensions and packs, and the clinical ones were rejected.

### 4.2 Selected roadmap

**Order superseded 2026-09-30: use §5.6, which reflects the 25-to-50,000+ employee buyer. The membership of the waves below still stands; only the order changed, and §5.4 adds domains.**

Every item below passed the gates in §3. **None starts before HRMS meets its exit criteria (§0.4a).** An item moves from roadmap to build only when a named design-partner customer is waiting and the named expert is engaged. Scores are out of 30, taken from the scans.

**Wave 1 — extensions and packs next to HRMS and Core (closest to the first customer; no new System)**

| # | What | Shape | Score | Expert needed before build |
|---|---|---|---|---|
| 1 | Occupational health centre for factories: pre-employment and periodic exams, fitness certificates, injury log, exposure surveillance, annual checks for workers over 40, tied to the HRMS employee record | Extension inside HRMS | 27 | Factory medical officer about 10 days, labour-law reviewer about 3 |
| 2 | Manpower pack: staffing and manpower contractors, security agencies (PSARA), housekeeping, facility-management contractors, payroll bureau | Industry pack on HRMS + Billing (one "staffing engine") | 24–27 | Staffing and labour-law operations head about 12 days in total (staffing 6, guard pack 4, housekeeping 2), plus a payroll statutory specialist about 4 |
| 3 | Factory-life pack: expense claims and travel, canteen and meals, visitor and material gate pass, vehicle pool, EHS records | Extensions of HRMS, Sales & Inventory and Compliance | 24–25 | Plant safety officer about 6 days (through the first customer) |
| 4 | Analytics with natural-language questions, and document reading (bills, challans, forms) | Core shared services | 26–27 | Applied-AI and document engineer, plus an accountant to review; core team hire. Follows §1.7 rules 2 and 5 of the Master Plan: the AI never does the maths and figures link to real records. Closes the plan's §7 item 21 |

**Wave 2 — trade and production foundations**

| # | What | Shape | Score | Expert needed |
|---|---|---|---|---|
| 5 | Trading base: wholesale and general trading, auto spare parts, pharma distributors and stockists, medical-device dealers, FMCG distributors | Industry pack on Sales & Inventory + Billing | 24–26 | Trading-firm accountant about 6 days; a pharmacist reviewer for the drug-register fields; a licensed data supplier for vehicle-fitment catalogues |
| 6 | Workshop base: two-wheeler workshops, independent car garages (job card, parts counter, mechanic pay) | Industry pack | 25–27 | A busy workshop owner, 2–3 days |
| 7 | Job-work engineering shops | Industry pack on Manufacturing | 26 | Machine-shop owner or production planner about 4 days |
| 8 | Field sales, dealer and distributor management, campaigns, lead capture, events, loyalty | Extensions of CRM and Sales & Inventory | 26 | Sales-operations expert about 15 days; a DLT and WhatsApp onboarding operator about 5 |
| 9 | Recovery and credit: Sec 138 and MSME recovery, customer credit control, cash forecast | Extensions of Collections and Accounting | 24 | Advocate for notice templates about 10 days, credit manager about 3 |

**Wave 3 — service and project foundations**

| # | What | Shape | Score | Expert needed |
|---|---|---|---|---|
| 10 | Field service: home services, pest control, solar maintenance, AMC and subscription billing | Extension of Helpdesk + Billing | 24–27 | Service-centre owner about 4 days (design partner) |
| 11 | Bookings and memberships base: gyms, salons, laundry, wellness studios | Industry pack | 24–27 | One owner per vertical, 2–3 days each |
| 12 | Contractors and EPC: government contractors, tendering and bids, solar EPC, engineering consultancies | Extension of Construction + industry packs | 25–26 | Contractor's billing engineer or quantity surveyor about 6 days; a bid manager about 5 |
| 13 | Legal workspace inside Compliance: contracts, company secretarial, IP register, litigation tracker; plus a producer-responsibility (EPR) tracker | Extension of Compliance | 24 | Advocate about 25 days across the workspace, company secretary about 12. The product drafts and reminds only; the advocate signs every template |

**Wave 4 — the only genuinely new Systems (each needs a named design partner first)**

| # | System | Score | Why it is a System | Expert needed |
|---|---|---|---|---|
| 14 | **Fleet & Transport** (trucking, taxi, school bus, packers and movers) | 24 | Trips, duty slips, vehicle compliance and driver settlement have no owner in our Systems | A trucking or corporate-cab operator about 3 days |
| 15 | **Real Estate** (builders with RERA and payment plans; rentals; housing societies) | 21 | Units, allotments, RERA figures and society accounting are new core records | Sales-and-accounts head from a builder; days to be set with the partner |
| 16 | **School** (fees, attendance, transport, parent messages) | 22 | Students, classes and fee plans are new core records | A school administrator or accountant; days to be set with the partner |
| 17 | **Professional Practice** (CA and CS firms first, law-firm matters second) | 24 | Client-work tracking for advisers, and CA firms are also a sales channel to SMBs | A practising CA about 8 days, named before build. A practising advocate about 15 days must be named before the law-firm half starts, because a missed court date costs a client a legal right (gate 2): reminders only, with a visible "not a substitute for the court diary" notice |

### 4.3 Held (gate open, decision waits for a named person)

| What | Score | What it is waiting for |
|---|---|---|
| Clinic front-office and billing pack (no clinical notes) | 23 | A named practising clinician as design partner |
| AYUSH and veterinary clinics | 23 | Same |
| Pharma field force and doctor CRM | 23 | A pharmacy-law reviewer for promotion rules |
| Optical retail and lens job-work | 23 | A design-partner optical retailer |
| Garments (buyer orders, costing) | 24 | A garment industrial engineer, about 8 days, hired from the Tiruppur network |

### 4.4 Not selected, and why

| Domain | Why |
|---|---|
| Hospital information system, full EMR, lab result engine, radiology reporting, blood bank, IVF, dialysis protocols, clinical trials, insurance claim adjudication, standalone telemedicine | Scored 9–18. A wrong answer harms a patient or is a regulated decision (gate 2). We do not build these; where a customer needs one, we connect to a specialist product |
| KYC/AML, background verification, GST filing rails, e-stamp and e-sign, travel booking, benefits providers, social scheduling | Partner or integrate. A licensed provider does the regulated part |
| Vehicle-dealer software, hotel front desk, marketplace order tools, EV-charger control, liquor retail, cinemas, colleges, sugar mills, jewellery | Strong incumbents, heavy regulation, or too little reuse for now |
| NBFC back-office, chit funds, crèche, SEO calendar, influencer payouts, PR, portfolio management | Skip for now |

### 4.5 Medical and health in one view

- **Selected:** occupational health for factories (Wave 1 #1), pharma distribution and medical-device dealers (Wave 2 #5), and the wellness studio pack (Wave 3 #11).
- **Held:** clinic front-office and billing (no clinical notes), AYUSH, veterinary, optical, pharma field force.
- **Not built:** everything clinical (see §4.4).
- **Gates to hospitals, if ever needed:** ABDM milestone certification; NABH software certification, which needs 3 live hospital deployments, a WASA certificate and ISO 27001; and the health-data duties of the Digital Personal Data Protection Rules 2025, which start on 13 May 2027.

### 4.6 Why this order

The order is not raw score order. It puts first what is closest to the first customer (a factory with contract labour, biometric attendance and statutory pay), then what unlocks the most other rows with one build. There are about seven shared foundations behind the packs: staffing, trading, workshop job card, bookings and memberships, field service, fleet and transport, and school and society accounting. Build the foundation once, and each industry on it becomes a starter pack of fields, forms, reports and defaults.

### 4.7 Evidence quality — read before relying on this

- Many Indian market counts are marked UNVERIFIED in the files. Market scores built on them are judgments, not measurements. Salon, gym, dentist, physiotherapist, optical, IVF and temple counts are the weakest.
- The source lists for the first rows of three slices were lost in earlier interruptions. The files say so and do not invent replacements.
- Several statute names, GST rates and post-2025 rule changes are flagged "verify" in the rows. A reviewer must confirm them before any spec quotes them.
- Reddit and G2 could not be read, so incumbent pricing and complaint depth are thin.
- Open-source references were licence-checked live. The mostly copyleft references (Frappe, ERPNext, OpenEMR, Fleetbase, Snipe-IT and others) give ideas only. Permissive ones usable as components after review: Care, OHIF, HAPI FHIR, Medplum, InvenTree, Traccar, Docling, Superset, Vanna.

### 4.8 What this needs from the owner

1. **Named people, not decisions.** The roadmap moves only when someone real is engaged. The first three: a factory medical officer, a staffing and labour-law operations head, and a plant safety officer. The first customer's own contractors and safety officer may be the easiest source.
2. **A design partner per Wave 4 System** before any of them is scoped.
3. **A statutory reviewer** for the "verify" items above.

---

## 5. The size filter and the revised order (added 2026-09-30)

**Rule from the owner:** the buyer is any company with **25 employees or more, up to 50,000 and beyond**, in every industry. Nothing is dropped or demoted because of size. Full working, sources and caveats: `~/Downloads/ICP-25-PLUS-SIZING-AND-RESCORE.md`.

### 5.1 How many buyers there are (India)

There is no official table by these size bands. The best official size data is the Labour Bureau Quarterly Employment Survey (round 6, Jul–Sep 2022), which covers establishments with 10 or more workers in nine sectors. Bands below are **derived** by fitting between published cut-points; treat each as roughly ±15%, and ±2× above 500.

| Employees | Establishments in the nine surveyed sectors | Status |
|---|---|---|
| 10–24 | ~2.2 lakh | Derived |
| **25–49** | **~80,000** | Derived |
| 50–99 | ~43,000 | Derived |
| 100–249 | ~26,000 | Derived |
| 250–499 | ~10,400 | Derived |
| 500 and above | 9,748 | Published |
| 1,000–4,999 | ~3,900 | Derived, unverified |
| 5,000–19,999 | ~700 | Derived, unverified |
| 20,000–49,999 | ~120 | Derived, unverified |
| 50,000+ | ~80 | Derived, unverified |
| **All 25+** | **~1.7 lakh** (hard floor 1.11 lakh, hard ceiling 3.93 lakh) | Derived within published bounds |

- The survey leaves out professional services, real estate, NGOs, mining, utilities and government, so the whole-economy 25+ count is probably 2 to 3 lakh establishments. Companies that might buy payroll software: roughly 1.5 to 2.5 lakh (medium-low confidence).
- Large employers are best sold **by name**: exchange-listed companies and their sustainability filings (which carry employee counts), the Fortune India 500 and ET 500 lists, about 1,000 private provident-fund trusts (31.2 lakh members), and 272 operating central public enterprises. About 15 to 20 Indian employers have more than 100,000 staff.
- By sector, establishments with 25+: manufacturing ~75,000, education ~47,000, trade ~13,600, health ~10,000, financial services ~7,000, accommodation and restaurants ~5,500, transport ~4,100, IT/BPO ~1,600, construction ~1,400 (thin data).

### 5.2 Legal duties that switch on by company size (strongest reason for HRMS plus Compliance)

From secondary legal summaries; **a statutory reviewer must confirm each before any spec quotes it.** The Labour Codes changed several thresholds from what earlier notes said.

| Employees | Duty (verify) |
|---|---|
| 10 | ESI, gratuity, maternity benefit, POSH Internal Committee |
| 20 | Provident fund, bonus, grievance committee; factory rules under the OSH Code (20 with power, 40 without) |
| 25 | No central statutory switch at exactly 25 |
| 50 | Crèche; contract-labour licensing (up from 20) |
| 100 | Canteen (down from 250); works committee |
| 250 | Welfare officer; safety officer in hazardous factories |
| 300 | Standing Orders; retrenchment permission (Industrial Relations Code; earlier notes said 100) |
| 500 | Safety officer in factories |

### 5.3 Sizing tags (a fact about how many buyers exist, not a ranking)

| Tag | Buyers at 25+ | Segments |
|---|---|---|
| **Large** | 20,000 and more | Manpower and staffing (20,000–25,000); factory and plant packs (26,000–57,000 plants); legal workspace (~1 lakh); credit and recovery (~89,000 sellers); field sales (20,000–30,000); school system (30,000–50,000); garments (20,000–40,000); manufacturing sub-sector packs (~75,000); FP&A (~1 lakh); warehouse and 3PL |
| **Mid** | 3,000–20,000 | Trading base (8,000–40,000); job-work engineering (10,000–20,000); field service and AMC (3,000–8,000); contractors and EPC (5,000–15,000); fleet and transport (4,000–10,000); real estate (3,000–8,000); pharma field force (8,000–9,000); hospital back-office (~10,000) |
| **Small but real** | under 3,000, mostly multi-outlet or franchise groups | Gym, salon, laundry and wellness chains; two-wheeler workshop chains and dealer service centres; clinic and polyclinic chains; Ayurveda and veterinary groups; optical chains; CA firms at 25+ (2,000–4,000; 73% of CA firms are sole proprietors); law chambers |

A small-but-real segment is one account with 25 to several thousand staff and a multi-site payroll: fewer sales, larger deals. The raw scans' counts for micro segments overstate the 25+ market by one to three orders of magnitude (for example salons at 60 lakh; FMCG distributors at 4 lakh, of which only 8,000–40,000 have 25+ staff) and must not be quoted under this buyer definition.

### 5.4 Domains promoted or added by the size filter

- **Hospital and nursing-home back-office** (non-clinical: billing, stores, HR, payroll, procurement), about 10,000 health establishments at 25+. It was in no wave before; it is the best find of this pass.
- **Manufacturing sub-sector packs**: plastics, auto components, foundry, tiles, printing and packaging, food processing, spinning, garments, textile processing, furniture, ready-mix concrete, bricks, electrical equipment.
- **Pharma and medical-device manufacturing**: a hard compliance deadline (Schedule M); a QA head and a validation partner must be named first.
- **Finance tools that exist only at this size**: FP&A, treasury and cash forecast, credit control.
- **IT and admin layer**: IT asset and service management, software licences, access reviews, facility upkeep, vehicle pool.
- **Legal and secretarial**: contracts, in-house legal, company secretarial, litigation tracker.
- **Warehouse management and 3PL**; **service firms of 25+** (professional services automation, engineering consultancies); **multi-outlet retail groups**; **cold storages**; **NGOs and trusts**.
- **Back-office sold to always-25+ vertical groups** with a partner core: dealer groups, hotel groups, banquet groups, colleges.
- **Public-sector and very large accounts**, reached by name and tender, which the scans did not cover.

### 5.5 Needs that appear only at 25+, and only at large scale

**From 25 upward** (a 5-to-10-person shop never needs these): departments, reporting lines and delegation of authority with approval limits; multi-site statutory registrations and multi-entity inter-company accounting; roles and segregation of duties; single sign-on and directory sync; audit trails for auditors; policies and letters; self-service at scale; a document and knowledge base; IT and asset controls; procurement approvals; department budgets; HR-to-payroll-to-accounts joins; a compliance calendar at scale; reporting and integration.

**From 1,000 to 50,000+**: single-tenant payroll for tens of thousands; multi-entity and multi-country structures; delegated administration; SAML/OIDC sign-on and SCIM directory sync; data residency and dedicated deployments; sandbox and test environments; API rate limits and integration with SAP, Oracle and Workday; formal change control; security questionnaires with SOC 2 and ISO 27001 evidence; procurement-driven buying with long cycles; 24×7 support with service levels; high-availability and disaster-recovery targets; union and multi-state labour structures; migration tooling. The architecture side is in `RESILIENCE-AND-SCALE.md` §4.3.

### 5.6 Revised order (replaces the waves in §4.2; nothing removed; still nothing before HRMS meets its exit criteria)

1. **HRMS deepened to 25+ depth**, making the large-scale choices early: multi-tenancy, deployment model, identity, audit.
2. **Compliance calendar and registers** with per-site licences. Statutory duties start at 10 and 20 employees, so this is the second half of the wedge.
3. **Core control layer:** approvals, roles, audit trail, SSO and SCIM, delegated administration. Everything later depends on it.
4. **Manpower pack** (staffing, security, housekeeping, facility contractors). Every buyer is a 25+ employer, and it stress-tests payroll.
5. **Factory pack:** occupational health, safety records, canteen, gate pass, vehicle pool, expenses.
6. **Analytics with natural-language questions, and document reading.**
7. **Spend control:** procurement approvals, department budgets, cash forecast, credit and recovery. This exists only at 25+.
8. **Manufacturing sub-sector packs**, starting with job-work.
9. **Trading base with warehouse management.**
10. **Field sales and dealer management**, then pharma field force.
11. **Legal workspace** (cheap on top of Compliance; could move earlier).
12. **Contractors and EPC.**
13. **Hospital and nursing-home back-office.**
14. **B2B field service and maintenance contracts**, with consumer home services on the same engine.
15. **School System**, once a design partner is named.
16. **Fleet & Transport** (as an extension first, then a System with a design partner).
17. **Professional Practice**, which is also a channel to each 25+ company's own CA.
18. **Back-office for always-25+ vertical groups.**
19. **Chain and franchise layer** for the segments that begin as micro-businesses: gyms, salons, laundry, workshops, clinics, optical, retail. "Later" here means effort, not importance.
20. **Enterprise-readiness track, running in parallel from step 3:** dedicated deployment, sandbox environments, SOC 2 and ISO 27001, an API catalogue, 24×7 support.

### 5.7 One gap the arithmetic exposed

The score gates in §3 can be cleared by a segment that loses 99% of its buyers once the 25+ filter is applied. That is why §3 rule 5 now says Market is computed from the 25+ count. Because the owner has said no kind of company should weaken, size does not remove a segment; it is shown as a tag so the sales effort can be planned honestly.
