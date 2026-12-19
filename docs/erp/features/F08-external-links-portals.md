# F08 — External share links and customer/supplier portals

Key: `erp.platform.portal` · P2 · Depends on: F01, F05, F06
Provenance: first-principles; Carbon docs (behaviour: login-free private links for quote acceptance, supplier quote response, SCAR response, read-only customer order status). We harden the credential model.

## 1. Purpose and 5 whys
Let outsiders act on one record without us creating users. Why links? Suppliers will not install or sign up. Why risky? The URL is a credential.
So: signed, expiring, revocable, rate-limited, optionally OTP-gated, scoped to one document and one action set.

## 2. Model
`erp_share_link` (org, kind, entity, entity_id, party_id, token_hash, scopes[] (view, accept, respond, upload), expires_at default +30d, revoked_at, otp_required, otp_channel, created_by, last_used_at, use_count, max_uses)
`erp_share_event` (link_id, at, ip, ua, action, outcome)
Portal = a standing link per party showing only that party's documents (`kind=portal`, expiry max 180 days, renewable).

## 3. Rules
- V1 token = 32 random bytes, stored hashed; URL carries it once; never logged (log redaction rule).
- V2 link works only while the underlying record is in an actionable state (expired/answered quote → read-only automatically; closed NCR locks the SCAR).
- V3 per-link and per-IP rate limits; lockout after 5 OTP failures; generic error text.
- V4 responses (quote acceptance, supplier price) create **drafts/pending responses** the internal user confirms; they never post anything (V4 safety).
- V5 acceptance captures name, designation, timestamp, IP, and a PDF snapshot of what was accepted (evidentiary).
- V6 portal shows only fields on an allow-list per kind (e.g. no costs, no internal notes, no other customers); files only if flagged `external_ok`.
- V7 revoke is immediate; "revoke all for party" one click; weekly report of links never used.

## 4. Kinds
Quote acceptance; RFQ response (supplier quotes with price breaks, lead time, validity); PO acknowledgement; ASN (advance shipping notice) upload; SCAR response (F37); delivery confirmation (POD photo/signature); customer order-status portal; supplier statement view.

## 5. UI
Internal: "Share" button on each document → choose scope/expiry/OTP → copy link or send by email/WhatsApp. External pages: one-screen mobile layout, company branding, Hindi/Marathi toggle, no login chrome.

## 6. Tests
Expired token → generic page; revoked mid-session; OTP lockout; scope escape (try other record id) → 404; accepted quote snapshot immutable; allow-list leak test.
