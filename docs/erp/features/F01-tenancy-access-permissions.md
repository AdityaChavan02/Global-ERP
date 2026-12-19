# F01 — Tenancy, sites, roles and permissions

Key: `erp.platform.access` · Phase P1 · Depends on: existing auth, `organization`, HRMS `employee`
Provenance: first-principles; Carbon docs (behaviour: one access level per area, type-based defaults with personal override, API keys under same model); existing product RBAC.

## 1. Purpose and 5 whys
Control who can see/do what, per plant, with an audit trail. Why? Money and stock are sensitive. Why per area and
level, not per screen? Screens change monthly; areas are stable. Why overrides? Real people straddle roles.
Why per site? A buyer at Pune must not post receipts at Nashik. Why audit access? Statutory + insider-risk.

## 2. Actors
Org admin, module admin, any user, API client (key), external party (F08 links, not users).

## 3. Concepts
- **Organization** (tenant, exists) → **legal entity** (GSTIN, PAN, books; F50) → **site** (plant/warehouse/office, own state for GST).
- **Area** = unit of access: `master, sales, purchase, inventory, production, quality, maintenance, finance, settings, integrations, people-link`.
- **Level** per area: `none < view < edit < full` (each includes the lower). `full` adds delete/void/reopen/approve-own-limit.
- **Role** = named bundle of area levels + site scope (all sites | listed sites). Seeded roles: Owner, Plant Head, Sales Exec, Purchase Exec, Store Keeper, Planner, Supervisor, Operator, QC Inspector, Maintenance Tech, Accountant, Viewer.
- **Personal override**: add/lower any area level and site list for one user, with reason and optional expiry.
- **API key**: acts as a synthetic user with a role; scoped, rotatable, shown once, stored hashed.
- **Approval limits** live in F04, not here.

## 4. Data model
- `erp_site` (org, legal_entity_id, code, name, state_code, address, gstin_override, time_zone, active)
- `erp_role` (org, name, system boolean, site_scope text[] or null=all)
- `erp_role_area` (role_id, area, level)
- `erp_user_role` (user_id, role_id, valid_from, valid_to)
- `erp_user_override` (user_id, area, level, site_scope, reason, expires_at)
- `erp_api_key` (org, name, role_id, prefix, key_hash, last_used_at, expires_at, revoked_at)
- `erp_access_log` (append-only: who, action, target, before, after, at)
Indexes: `(org, user_id)` on role and override tables; key lookup by `prefix`.

## 5. Rules
- V1 effective level = max(role levels) then override applied; `none` override wins (explicit deny beats grant).
- V2 every action declares `(area, minLevel)`; edge checks before service runs; site-scoped actions also check `site_id ∈ scope`.
- V3 a user cannot grant a level above their own (no self-escalation); only Owner can create Owners.
- V4 last Owner cannot be removed or demoted.
- V5 overrides with `expires_at` auto-lapse via nightly job; quarterly review report lists all active overrides.
- V6 API keys: minimum role only, expiry mandatory (max 365 days), IP allow-list optional.
- F1 effective(user, area, site) = override(user,area) ?? max over active roles whose site scope contains site.

## 6. API / actions
`access.role.list/create/update`, `access.user.assign`, `access.override.set/clear`, `access.key.create/revoke`,
`access.effective.explain(user, area, site)` ("why can/can't this person do X" — shows the winning rule).

## 7. UI
Settings → Access: users table (role chips, last login), role editor as a grid (areas × levels), "Why?" drawer,
override list with expiry, API keys. Simplicity: assign a seeded role in one click; the grid is for admins only.

## 8. India specifics
Site → state drives GST place-of-supply defaults; legal entity → GSTIN. Statutory roles seeded: "Authorised Signatory".

## 9. Security & tests
RLS on all tables; deny-by-default for unknown area; tests: matrix of role×area×site; override expiry; escalation attempt; key revoked mid-request.

## 10. Improvements over reference
Explicit `explain` endpoint; expiring overrides with quarterly review; site scoping built in; deny-wins rule documented and tested.
