# Biometric device data format (eSSL / ZKTeco ADMS push)

What the office eSSL AIFace device (`NYU7260400654`) sends over the ADMS
"push" protocol, and exactly which Supabase column each field lands in.

The device is a **push** client: it opens outbound HTTP to
`/iclock/*` and POSTs newline-delimited, **tab-separated** records. No
field is JSON. All handling lives in
`rag_backend/src/services/biometricAttendance.service.ts` and
`rag_backend/src/routes/iclock.routes.ts`.

---

## 1. Attendance punches — `table=ATTLOG`

### Wire format

`POST /iclock/cdata.aspx?SN=NYU7260400654&table=ATTLOG`, body:

```
AS2124<TAB>2026-09-08 16:50:19<TAB>255<TAB>15<TAB>0<TAB>0<TAB>0<TAB>0<TAB>0<TAB>0
AS2111<TAB>2026-09-08 16:56:10<TAB>255<TAB>4<TAB>0<TAB>0<TAB>0<TAB>0<TAB>0<TAB>0
```

| Pos | Example | Meaning | Notes |
|----:|---------|---------|-------|
| 1 | `AS2124` | Enroll number ("PIN" / user id on the device) | This is the device's own code, **not** an Global-ERP `EMPNO` yet. Maps to an employee via `hr_biometric_enrollments`. |
| 2 | `2026-09-08 16:50:19` | Punch timestamp | Device **local wall-clock** (IST), no zone. |
| 3 | `255` | Device status code | `0`–`5` = check-in / check-out / break etc. **`255` = no state set** — this device has no in/out keys, every scan is a plain punch. We ignore it for the fold. |
| 4 | `15` | Verify mode | `15` = face, `4` = card/other, `1` = fingerprint, `3` = password. Informational. |
| 5–10 | `0` | Work code + reserved | Unused by this device. |

### Stored in `hr_biometric_punches`

| Column | Source | Example |
|--------|--------|---------|
| `id` | generated (uuid) | |
| `device_serial` | `?SN=` query param | `NYU7260400654` |
| `device_user_id` | field 1 | `AS2124` |
| `punch_at` | field 2, converted to **UTC** | `2026-09-08 11:20:19` (= 16:50:19 IST) |
| `device_status` | field 3 | `255` |
| `verify_mode` | field 4 | `15` |
| `employee_id` | resolved from `hr_biometric_enrollments` at ingest; `NULL` until mapped | |
| `raw_line` | the whole tab-separated line, verbatim | kept for audit / re-parsing |
| `processed_at` | set when the day is folded into `hr_attendance_records` | |
| `created_at` | ingest time | |

Unique key `(device_serial, device_user_id, punch_at)` — the device
retries a batch until it gets `OK`, so re-sends are no-ops.

### Timezone

`punch_at` is stored **UTC** (`16:50 IST` → `11:20Z`). Every other
timestamp in Global-ERP is stored the same way and the app renders back to IST.
Do not "correct" the raw-SQL value — it round-trips correctly through
Prisma with the server running `TZ=Asia/Kolkata`.

---

## 2. Folded attendance — `hr_attendance_records`

Each affected employee-day's punches collapse into one row: **first punch =
`punch_in`, last punch = `punch_out`**. Everything in between (corridor
walk-bys, lunch trips) is ignored.

- **Attendance day = 05:00 → 05:00**, not midnight. A punch before 05:00
  counts toward the previous calendar day, so an evening shift that clocks
  out at 02:00–03:00 stays on the day it started. Normal daytime
  attendance is unaffected.
- `is_late` — `punch_in` after shift start + grace (policy:
  `attendance.shift.start_time` `09:30`, `grace_minutes` `15`).
- `is_short_hours` — worked hours `< attendance.shift.min_daily_hours` (`9`).
- `is_red_day` = `is_late OR is_short_hours`; `penalty` from the red-day
  escalation rules.
- `source` — `device` (from punches only), or `mixed` (a manual/self-service
  row the device only widened, never overwrote).
- `device_synced_at` — last time a device punch touched this row.

A manual row is **augmented, never replaced**: the device can only widen
the window (earlier in, later out).

---

## 3. Device user roster — `table=USERINFO`

Requested by the server with a one-off `DATA QUERY USERINFO` command on
`GET /iclock/getrequest` when we have no roster for that device yet; the
device also volunteers it in `OPERLOG` pushes.

### Wire format

```
USER PIN=AS2124<TAB>Name=Adityachavan<TAB>Pri=0<TAB>Passwd=<TAB>Card=0<TAB>Grp=1<TAB>TZ=...
USER PIN=1<TAB>Name=Admin<TAB>Pri=14<TAB>...
```

Tokens are `key=value`, tab- or space-separated. Non-`USER` lines
(fingerprint / face template blobs, `OPLOG` rows) are skipped.

| Key | Meaning |
|-----|---------|
| `PIN` | Enroll number — same value as `device_user_id` on punches |
| `Name` | Name as typed on the device (often no space: `Adityachavan`) |
| `Pri` | Privilege: `0` = normal user, `14` = super admin, others = enroller/manager |
| `Card` | RFID card number, `0` if none |

### Stored in `hr_biometric_device_users`

| Column | Source |
|--------|--------|
| `device_serial` | `?SN=` |
| `device_user_id` | `PIN` |
| `name` | `Name` |
| `privilege` | `Pri` |
| `card_no` | `Card` (null if `0`) |
| `raw_line` | verbatim line |
| `first_seen_at` / `last_seen_at` | capture times |

Unique key `(device_serial, device_user_id)`. Read-only for the app;
HR sees it at `GET /api/attendance/biometric/device-users`, which also
flags which rows already match an `Employee` by code.

---

## 4. Enroll number → employee

`hr_biometric_device_users` and `hr_biometric_punches` carry the **device**
code (`AS2124`). Linking it to a real person needs a row in
`hr_biometric_enrollments`:

| Column | Meaning |
|--------|---------|
| `device_serial` | specific device, or `""` = applies to every device |
| `device_user_id` | the device code, e.g. `AS2124` |
| `employee_id` | `Employee.EMPNO` |

Adding an enrollment runs `reconcile()`, which retro-resolves every
previously unmapped punch for that code and re-folds the affected days.

The device codes are already in `AS####` form (the same shape as
`Employee.EMPNO`), so once the real employee master is imported with
matching `EMPNO`s the mapping is a straight 1:1.

---

## 5. Endpoints the device uses

| Path (both bare and `.aspx`) | Method | Purpose |
|------|--------|---------|
| `/iclock/cdata` | GET | Handshake — returns device config (`ATTLOGStamp=0` = send everything) |
| `/iclock/cdata` | POST | Punch batch (`table=ATTLOG`) / roster (`table=USERINFO`) / ignored (`OPERLOG`, `ATTPHOTO`) |
| `/iclock/getrequest` | GET | Device polls for server commands; we only ever issue `DATA QUERY USERINFO` once |
| `/iclock/devicecmd` | POST | Command-result ack |

The device authenticates only by its `SN`, checked against
`hr_biometric_devices` (`is_active = true`). An unknown or inactive serial
gets `OK` with the data dropped.
