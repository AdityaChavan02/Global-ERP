# F33 — Shop-floor execution (operator app)

Key: `erp.production.floor` · P1 · Depends on: F31, F13, F28, F36, F40, F35
Provenance: first-principles (MES basics: dispatch list, start/stop, report qty, downtime, material issue, inspection); Carbon docs (behaviour: tablet app, sign-in methods, no offline in their build, setup/labour/machine events, quantities production/scrap/rework, guided steps). We design **offline-tolerant** because Indian plant networks are unreliable.

## 1. Purpose and 5 whys
Operators record truth with minimum taps. Why a separate app? Different user (gloves, tablet, shared station), different tasks. Why offline queue? A dropped Wi-Fi must not stop a shift or lose counts. Why operator-level identity? Time, quality and skill records must be attributable.

## 2. Model
- `erp_station` (org, site_id, name, work_centre_ids[], device_id, kind shared_tablet|personal|kiosk, last_seen_at)
- `erp_operator_session` (user_id, station_id, started_at, ended_at, method pin|badge|passkey|otp)
- Reuses `erp_wo_event`, `erp_wo_operation`, `erp_hold`, `erp_ncr` etc. New: `erp_floor_outbox` (device-side queue persisted in IndexedDB; mirrored here as `erp_client_batch` idempotency log: client_op_id unique, device, payload hash, applied_at, result).

## 3. Operator flows (each ≤ 3 taps from the dispatch list)
1. **Sign in**: badge scan / PIN / passkey; station remembers work centre.
2. **Dispatch list**: operations scheduled for my work centre sorted by F32; status chips (ready/waiting for material/waiting for predecessor); shows customer-hard-date ones first.
3. **Start**: choose Setup or Run; timer starts; material confirmation (scan lot/serial → verify against recipe, wrong lot → block with reason).
4. **Report**: good/scrap/rework qty with reason codes and photo; partial reports allowed anytime.
5. **Pause/downtime**: reason picker (tool wait, power, breakdown → opens maintenance dispatch F39, material wait).
6. **Steps**: procedure steps from F35 (measure, checkbox, photo, sign-off); inspection operations open F36 lot.
7. **Complete operation**: confirms qty flow; next op becomes ready; WO completes when last done.
8. **Raise issue**: NCR with photo/voice note (F37) in 2 taps.
9. **Tool/gauge check**: scan gauge; blocks out-of-calibration (F38).

## 4. Rules
- V1 server idempotency by `client_op_id`; replays after reconnection are safe; conflicts (e.g. op already completed) return a clear resolution prompt ("keep server / re-apply").
- V2 clock: client sends device time and server time delta; events stored with server-corrected time and a `device_time_skew` flag when > 2 minutes.
- V3 an operator can run multiple ops concurrently only if work centre allows parallel capacity or the op is flagged `attended=false`; otherwise starting a new op auto-pauses the previous with prompt.
- V4 skill/qualification gate (F40) per work centre/op with warn/block.
- V5 the app cannot post financial documents; it writes execution events only (posting by system rules at op/WO completion).
- V6 data minimisation: station sessions auto-timeout after N minutes idle; shared tablets show only own-station data.
- V7 attendance link (P2): sign-in can optionally feed HRMS attendance with consent and works-council style opt-in, never silently (plan §2.22 biometric/people rules).
- V8 limited offline: dispatch list for the shift, recipes/steps, and last 24 h of material locations cached; creating new NCR/photo queued; cannot start an op whose predecessor completion is unknown **offline-risk** warning.

## 5. UI
Large-touch, high-contrast, Hindi/Marathi/English, 3-colour status, numeric keypad, no scrolling forms. Shift handover note. Supervisor view (same app, role-gated): live board of stations, stuck ops, today's output vs plan.

## 6. Tests
Offline replay idempotency; clock skew flag; parallel op rule; wrong lot block; skill gate; session timeout; 2-minute training scenario scripted for UX review.
