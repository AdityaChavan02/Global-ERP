# GlobalERP — Private Fork Implementation Plan

This folder is a **local file copy** of Global-ERP (built originally for [Company Name]), cloned on 2026-09-15 as the starting point for an independent product the owner intends to develop and eventually sell. It is **not connected to the COMPANY GitHub repo** — the `origin` remote has been removed, and this repo's git identity is set locally (not globally) to the owner's personal identity. It carries the full commit history from Global-ERP for reference; that history still contains COMPANY-era commit messages and code, which is expected and fine for a private local repo.

**This repo must never be pushed to `company/Global-ERP` or any COMPANY-controlled remote.** Set up a brand-new remote (private GitHub repo under the owner's own account, or none at all until ready) before ever pushing.

## Safety state as of the clone

- `Frontend/.env` and `rag_backend/.env` — the **live COMPANY credentials** (prod Supabase, Microsoft Graph, OpenRouter, Cloudflare R2, Qdrant, JWT secret) were moved to `*.env.company-reference.DO-NOT-USE` in each folder. They are kept only so you can see which keys exist while filling in your own. **Do not rename them back or load them** — doing so would make this app read/write the company's real production database and send real email through the company's mailbox.
- Fresh, blank `.env` files were seeded from each service's `.env.example` (`rag_backend/.env`, `currency_service/.env`, `Frontend/.env`). Every value needs to be filled with your own credentials before anything will run.
- `globalerp-backups/` (contains real COMPANY production Postgres dumps) was **not copied** — it never left the original folder. Never bring prod data dumps into this fork.
- `node_modules/`, `dist/`, `__pycache__/` were not copied — reinstall fresh (`npm install` in `Frontend/` and `rag_backend/`; set up a venv for `gst_service/` and `currency_service/`).

## Confirmed direction: multi-tenant SaaS (2026-09-15)

Decided: this is being built to onboard multiple customer companies, each with their own users and RBAC, not just re-branded for personal use. This is a real architecture change, not a config change. Scope for the multi-tenant rework:

- **`Organization` becomes a first-class table** (id, name, slug/subdomain for routing, tax/GST id, address, logo, plan/billing status, data-residency region if it ever varies per customer, createdAt). This replaces the hardcoded `COMPANY_INFO` constant in `companyInfo.ts` — company identity for documents/branding is now a row lookup, not a constant.
- **Every tenant-scoped table gets an `organizationId` FK** — employees, projects, invoices, attendance, biometric devices, everything that currently implicitly belongs to "the company." Audit `prisma/schema.prisma` model-by-model.
- **RLS gets an org dimension layered onto the existing RBAC dimension.** `prisma/rls/` already has role-based policies (see `prisma/rls/TAXONOMY.md`) and `src/auth/rlsClaims.ts` already puts claims into the JWT for Postgres RLS to read — extend the JWT claims to carry `organizationId` and extend every policy to filter by it. This is the most safety-critical part of the rework: a bug here means one company can see another company's data.
- **Two separate role systems, don't conflate them:**
  - *Platform roles* (you and your team, not scoped to any one org) — needed for managing customer companies, billing, support access. This role does not exist yet; it needs to be added as a new concept, not derived from the existing per-company RBAC (`SYSTEM_ADMIN` etc. are currently per-org roles).
  - *In-company roles* (the existing RBAC — HR, Finance, PMG, department heads, etc.) — stays as-is conceptually, just gets scoped so it only ever applies within one `organizationId`.
- **Tenant onboarding/signup flow** — a new company needs a way to sign up, create their `Organization` row, and get a first admin user. Doesn't exist yet; currently users are provisioned directly by HR/admin within one hardcoded company.
- **Billing** — not needed for an MVP with a handful of pilot customers, but leave room in the `Organization` model (plan tier, Stripe customer id placeholder) so it's a schema-add later, not a rewrite.
- **Department mailboxes and biometric devices both need the same `organizationId` scoping** — see their sections below; each customer company configures their own department senders and registers their own eSSL device serials.

Recommendation: build the `Organization` model and org-scoping first, before the credential/infra swap — every other item in this doc (branding, mailboxes, biometric devices, even the RAG storage consolidation) is easier to do correctly once data is already org-scoped than to retrofit afterward.

## Hosting/infra (confirmed, corrected 2026-09-15)

Owner's actual stack, confirmed: **Cloudflare Pages** (frontend) + **Render** (backend) + **Supabase** (database, vector embeddings, object storage — everything data-related in one place). Not Firebase — this app has no NoSQL/Firestore shape or Firebase Auth anywhere; it's relational Postgres with hand-rolled JWT + RBAC + RLS, and rewriting that to Firebase would be a rewrite for no benefit. Confirmed choice: stay on this stack.

**Storage consolidation — collapse to Supabase only, drop Qdrant and R2 entirely.** As found in the code audit: Supabase Storage already replaced R2 for department documents (`supabase-storage.ts`), but Qdrant is still live for all 5 RAG engineering-code search tracks (IS-Code, SP-7, ACI, BS Codes, Euro Codes) and R2 is still live for the images those tracks extract from PDFs. Owner confirmed (2026-09-15) those existing indexed documents aren't needed going forward, so **there is no data to migrate** — this simplifies to: rip out the Qdrant client and R2 image calls, add Postgres's `pgvector` extension to the Supabase project, store embeddings as a `vector` column instead of a separate Qdrant collection, and route the extracted images through the same Supabase Storage path documents already use. Ingest fresh documents directly into pgvector whenever there's something worth indexing for the new product — no backfill needed.

- Remove: `QDRANT_URL`, `QDRANT_API_KEY`, `QDRANT_COLLECTION`, all 5 per-track collection env vars, `R2_*` (all 6 vars), `r2-storage.service.ts`, the `qdrant.service.ts` file in each of the 5 `rag/*/` folders.
- Add: `pgvector` extension enabled on the Supabase project, a `vector` column (or dedicated embeddings table) in the schema, one shared "vector store" service that all 5 ingestion/retrieval tracks call instead of each having their own `qdrant.service.ts`.

**Data residency — India.** Checked current facts (not assumed):
- Supabase supports a Mumbai region (`ap-south-1`) as a standard project region — create the new Supabase project there. This covers the database, `pgvector` embeddings, and Storage buckets — i.e. all data at rest.
- Render has **no India region** as of 2026 (Oregon/Ohio/Virginia, Frankfurt, Singapore only; Mumbai is only on their roadmap, no ETA). Singapore is the closest available and meaningfully faster to India than the US regions (~100-150ms vs ~200-300ms). Deploy the backend there.
- This means: data at rest is India-resident (Supabase Mumbai); compute is Singapore (closest Render offers). That's a reasonable default for a preference/performance-driven residency goal. If a specific regulation later requires compute to also be India-resident (not just data), Render can't do that yet and the backend would need to move to AWS/GCP/Azure Mumbai or DigitalOcean Bangalore instead — revisit only if that requirement becomes concrete.

**Email — drop Microsoft Graph.** It requires an Azure AD app registration tied to a paid Microsoft 365 tenant, plus a real mailbox per department per company — doesn't scale to multiple customer tenants and is unnecessary complexity for an indie SaaS. Replace `mailService.ts`'s Graph calls with **Resend** or **Postmark** (both have workable free tiers, no tenant/app-registration ceremony) — see the Department Mailboxes section below for how this interacts with multi-tenancy.

Two Python microservices (`gst_service`, `currency_service`) are unaffected by any of the above — they don't touch Qdrant/R2/Graph, just deploy them same as before under your own accounts.

## Migration checklist — fields/values that must change

### 1. Credentials & infra (must be replaced with the owner's own accounts before this app touches any real service)

- `DATABASE_URL`, `DIRECT_URL`, `RLS_DATABASE_URL` — new personal Supabase project, **region: Mumbai (ap-south-1)**, `pgvector` extension enabled
- `JWT_SECRET` — not a third-party credential, just a random secret string the app signs login tokens with. Generate a new one, never reuse COMPANY's. (`openssl rand -base64 48` or similar.)
- `MICROSOFT_TENANT_ID` / `MICROSOFT_CLIENT_ID` / `MICROSOFT_CLIENT_SECRET` — **remove entirely**, switching to Resend/Postmark
- `MAIL_FROM*` (all department mailbox addresses, currently `*@company.in`) — remove the hardcoded list; replace with one verified sending domain plus a per-organization, per-department "from name"/reply-to stored in the database (see Department Mailboxes below)
- `OPENROUTER_API_KEY`, `GROQ_API_KEY`, `CEREBRAS_API_KEY`, `COHERE_API_KEY`, `VOYAGE_API_KEY` — personal API keys for whichever LLM providers you keep
- ~~`QDRANT_URL`, `QDRANT_API_KEY`, `QDRANT_COLLECTION` + per-track collection vars~~ — **remove entirely**, consolidating into Supabase `pgvector` (see Hosting section)
- ~~`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`, `R2_DOCUMENTS_BUCKET_NAME`, `R2_DOCUMENTS_PUBLIC_URL`~~ — **remove entirely**, consolidating into Supabase Storage
- `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` — your own Supabase project (Mumbai region)
- `VITE_API_BASE_URL`, `VITE_API_PROXY_TARGET` (Frontend) — your own backend URL once deployed
- `Frontend/functions/api/[[catchall]].ts` line 1 (`BACKEND_URL`) — currently hardcoded to `example.invalid`; repoint to your own Render (Singapore region) URL

### 2. Company identity & branding (90 files reference "company" — most are HR/vendor/offer-letter document templates)

- `Frontend/src/app/lib/docTemplates/companyInfo.ts` — the single `COMPANY_INFO` constant (name, GSTIN, address, phone, email, website). Under the multi-tenant model this stops being a hardcoded constant and becomes a lookup against the requesting user's `Organization` row — do this as part of the `Organization` model work, not as a separate rebrand pass.
- `prisma/seed-ceo.ts` — seed data referencing COMPANY org structure
- HR document templates: `docs/reference/hr-forms/COMPANY_*.md` (exit checklist, handover, no-dues, full & final settlement, exit interview, interview application) — rename and re-letterhead
- PDF/doc generators referencing the company (`OfferLetterOutput.tsx`, `vendorPdfGenerator.ts`, `ndaPdfGenerator.ts`, `hrDocumentBuilders.ts`, `payslipDoc.ts`, `formPdf.ts`, `companyDocLayout.tsx`, `exitFormDocs.ts`) — check each for hardcoded COMPANY letterhead/footer beyond what `COMPANY_INFO` already centralizes
- `README.md`, `docs/official/*`, `docs/reference/*` — extensive COMPANY-specific documentation (SRS/FRS/PRD/Architecture/etc.) written for the company handoff; these describe the *original* product intent and are useful as reference but will drift from reality as this fork diverges — don't try to keep them in sync, treat them as historical
- GSTIN `[GSTIN]` is hardcoded in `companyInfo.ts` — statutory forms (GST/ESI/EPF-adjacent documents) assume this specific company's registration; if the product will serve companies other than your own, this needs to become configurable, not a constant

### 3. Biometric attendance (eSSL devices) — keep, already safely isolated, needs org-scoping

Decision (2026-09-15): keep this feature. It's not connected to COMPANY's real device right now, and no extra code is needed to guarantee that — it's already structurally safe:

- The device *pushes* to the backend (`iclock.routes.ts`); the backend never dials out to a device. A device only gets ingested if its serial number is already registered in the `biometricDevice` table, and `ESSL_ADMS_AUTOREGISTER` is off by default — unregistered pushes are logged and dropped.
- This fork's Supabase database starts empty — no COMPANY device serials are registered in it — and will deploy to a different URL than `example.invalid`. COMPANY's physical device is configured (in its own firmware) to push to that COMPANY URL, not this one. As long as you never register that specific serial number here, there's no path for it to connect, by construction.
- **For multi-tenant**: `biometricDevice` (and `biometricDeviceUser`, attendance records) need `organizationId` scoping like every other tenant table, so each customer company registers and sees only their own devices. When a new customer's real eSSL hardware is ready, they register its serial number under their own `Organization` through the existing HR flow — the ADMS-push protocol handling itself (`iclock.routes.ts`) doesn't change per device brand/model as long as it speaks the same ADMS push protocol most eSSL/ZKTeco firmware uses.

### 4. Department mailboxes — explained, and how this changes for multi-tenant

What it was: `MAIL_FROM_ADMIN`, `MAIL_FROM_PROCUREMENT`, `MAIL_FROM_EXPORT`, etc. controlled which email address appeared as the sender depending on which department's workflow sent an email (a procurement RFQ arrived "from" `procurement@company.in`, HR onboarding "from" `hr@company.in`). Each needed a real mailbox inside COMPANY's Microsoft 365 tenant.

Doesn't scale to many customer companies — you can't provision a real mailbox per department per tenant. New design: one verified sending domain for the whole platform (via Resend/Postmark), with a `department` → `{fromName, replyTo}` mapping stored per `Organization` in the database instead of real mailboxes. Emails still look department-specific to the recipient (sender display name + reply-to), without needing actual per-department mailboxes to exist anywhere.

### 4. Git/deploy hygiene going forward

- Local git identity is already set (`user.name`/`user.email`, local only, confirmed via `git config --local --list`) — do not run `git config --global` in this folder.
- No `origin` remote is set. Before the first push, create a new private repo under the owner's own GitHub account and add it as `origin`.
- Never add `company/Global-ERP` as a remote here, and never merge/pull from it into this fork's history in a way that could leak back (this fork's independent commits are fine; going the other direction is the risk to avoid).

## Suggested order of work for the new session

1. Stand up your own Supabase project in the **Mumbai (ap-south-1)** region; enable the `pgvector` extension.
2. Add the `Organization` model and `organizationId` scoping across the schema (the foundational multi-tenant change — do this before anything else so every later step builds on org-scoped data, not on top of it).
3. Extend `src/auth/rlsClaims.ts` and the RLS policies in `prisma/rls/` to filter by `organizationId` in addition to the existing role-based rules. Add the separate platform-admin role concept (not derived from per-org RBAC).
4. Run `npx prisma migrate deploy` (or `db push` if starting fresh) against the new Supabase project from `rag_backend/`.
5. Fill in `rag_backend/.env`, `currency_service/.env`, `Frontend/.env` per the checklist above — drop the Microsoft Graph and Qdrant/R2 vars entirely, add Resend/Postmark and a fresh `JWT_SECRET`.
6. Rip out `r2-storage.service.ts`'s image path and each track's `qdrant.service.ts`; add one shared pgvector-backed vector store service in their place. No re-ingestion needed — start empty.
7. Turn `companyInfo.ts` into an `Organization`-row lookup; move department mailbox config into the database as described above.
8. Build a minimal tenant signup/onboarding flow (create `Organization` + first admin user).
9. Get the app running locally end-to-end (`npm install` in `Frontend/` and `rag_backend/`; Python venvs for `gst_service`/`currency_service`).
10. Add `organizationId` scoping to `biometricDevice`/`biometricDeviceUser`/attendance tables.
11. Deploy: Cloudflare Pages (frontend), Render in the **Singapore** region (backend + microservices), your Mumbai Supabase project.
12. Only then start layering on new product features / commercial polish / billing.
