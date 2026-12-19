# F05 — Events, automations, webhooks and notifications

Key: `erp.platform.events` · P1 (outbox, notifications) / P2 (visual automations) · Depends on: F01
Provenance: first-principles; plan §2.3b event contract; Carbon docs (behaviour: change events feed search/webhooks/audit; trigger→condition→action workflows; in-app/email/push/chat notifications with mute).

## 1. Purpose and 5 whys
Make one thing happening cause the right other things, reliably. Why an outbox? Publishing before commit loses or lies.
Why one event stream? Search, audit, webhooks, notifications and peer-sync all need the same facts. Why user-built automations?
Plants have a hundred small "when X, tell Y" rules we should not code. Why throttle notifications? Noise gets muted, then missed.

## 2. Model
- `erp_event_outbox` (id, org, name, version, producer, entity, entity_id, payload jsonb, idempotency_key, occurred_at, published_at, attempts, error) — written in the same transaction as the change.
- `erp_event_catalog` (name, version, owner module, payload schema, allowed consumers) — code-registered, readable in UI.
- `erp_subscription` (org, consumer: webhook|automation|internal, filter, active)
- `erp_webhook` (org, url, secret_hash, events[], active, last_status) / `erp_webhook_delivery` (webhook_id, event_id, status, http_code, attempt, next_try_at, response_snippet)
- `erp_automation` (org, name, trigger {event|schedule}, conditions jsonb tree, actions jsonb[], active, owner, last_run_at, run_count)
- `erp_automation_run` (automation_id, event_id, status, log jsonb, started_at)
- `erp_notification` (org, user_id, kind, title, body, link, read_at, created_at, dedupe_key)
- `erp_notification_pref` (user_id, kind, in_app bool, email bool, whatsapp bool, push bool, digest none|daily)

## 3. Rules
- V1 event envelope: id, name, schemaVersion, producer, orgId, occurredAt, idempotencyKey, payload. Breaking payload change = new version; old kept ≥2 releases.
- V2 delivery at-least-once; consumers dedupe on idempotency key; retries exponential (1m,5m,30m,2h,12h), then dead-letter with operator screen and one-click replay.
- V3 webhooks: HMAC-SHA256 signature header, timestamp ≤5 min skew, per-org rate cap, SSRF guard (block private IP ranges), TLS only, secret rotation with 24h overlap.
- V4 automation actions (P2): notify, assign, create task, change field, create document (draft only), call webhook, hold document. **No automation may post a financial or stock document** (humans or explicit scheduled jobs only). Loop guard: an automation's own changes don't re-trigger it; max chain depth 3.
- V5 notifications dedupe on `dedupe_key` within a window; digest option; in-app cannot be disabled; critical kinds (approval waiting >24h, period close blocked, stock-out on firm order) cannot be muted by email only.
- V6 quiet hours per user for push/WhatsApp.
- V7 payloads for webhooks contain ids and minimal fields; PII fields opt-in per webhook.

## 4. Events (seed catalogue, partial)
`sales_order.confirmed`, `shipment.posted`, `invoice.posted`, `payment.posted`, `po.approved`, `receipt.posted`, `stock.below_reorder`, `work_order.released|completed`, `operation.late`, `inspection.failed`, `ncr.opened|closed`, `period.closed`, `approval.requested|decided`, `payroll_run.completed` (from HRMS), `tally.synced`.

## 5. Actions & UI
`events.webhook.create/test/rotate`, `events.replay(event_id)`, `automation.create/enable/dry-run`, `notify.send` (internal). UI: Settings → Integrations → Webhooks (delivery log with response), Automations list with plain-sentence summary ("When a sales order over ₹5 lakh is confirmed → notify Plant Head"), bell inbox, per-kind preferences page.

## 6. Tests
Outbox written only on commit; crash between commit and publish → still published; duplicate delivery harmless; signature verification vector; SSRF block list; loop guard.
