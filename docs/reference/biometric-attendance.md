# Biometric attendance (eSSL / ZKTeco ADMS)

How the office eSSL device feeds `hr_attendance_records`, and how to set it up.

## How it works

The device confirmed support for **Domain Name + HTTPS on port 443**, so it
pushes punch events straight to the app over the ZKTeco **ADMS ("push SDK")**
protocol. No LAN bridge or static IP is needed.

```
eSSL device ──HTTPS POST──▶ https://<app-domain>/iclock/cdata?SN=<serial>&table=ATTLOG
                                    │
                                    ▼
              iclock.routes.ts  ── parse ATTLOG rows
                                    │
              biometricAttendance.service.ts
                 1. store raw punch          → hr_biometric_punches  (idempotent)
                 2. enroll no. → EMPNO       → hr_biometric_enrollments
                 3. fold the day's punches   → hr_attendance_records
                    first punch = punch-in, last = punch-out
                    re-run late / short / red-day / penalty calc
```

- **Idempotent.** The `(device_serial, device_user_id, punch_at)` unique key
  means the device's retries (it resends until it gets `OK`) are no-ops.
- **Unmapped punches are kept.** A punch whose enroll number has no
  `hr_biometric_enrollments` row is stored with `employee_id = NULL` and
  surfaced to HR (`GET /api/attendance/biometric/unmapped`). Adding the
  enrollment and running reconcile back-fills it.
- **Manual entries are never lost.** If a day already has a manual
  (self-service) punch record, the device fold only *widens* the window
  (earliest in, latest out) and marks the row `source = "mixed"`.

`hr_attendance_records.source` is `manual` | `device` | `mixed`; HR sees a
badge for non-manual rows in the attendance dashboard.

## One-time setup

### 1. Server timezone

The device sends local wall-clock time with no zone. Run the backend with
`TZ=Asia/Kolkata` so the fold lines up with the India-local shift policy
times (`attendance.shift.start_time` etc.). On Cloud Run / Render set the
env var `TZ=Asia/Kolkata`.

### 2. Register the device in Global-ERP

As an HR user:

```
POST /api/attendance/biometric/devices
{ "serialNumber": "<the device serial>", "name": "Reception eSSL", "location": "Head office" }
```

A push from an unregistered serial is ignored (logged, `OK` returned so the
device doesn't spin). Set `ESSL_ADMS_AUTOREGISTER=true` to have the first
push auto-create an **inactive** device row you then activate.

### 3. Map enroll numbers to employees

For each employee enrolled on the device (the "User ID" / PIN shown on the
device), as HR:

```
POST /api/attendance/biometric/enrollments
{ "deviceUserId": "101", "employeeId": "EMP123" }
```

Leave `deviceSerial` unset (defaults to `""`) unless there are multiple
devices with overlapping PIN ranges.

### 4. Configure the device (installer)

In the device menu **Comm → Cloud Server / ADMS**:

| Setting | Value |
|---|---|
| Server Mode / Protocol | ADMS (HTTP/DNS) |
| Server Address / Domain | `<app-domain>` (no `https://`, no path) |
| Server Port | `443` |
| Enable Domain Name | Yes |
| Enable HTTPS / SSL | Yes |
| Proxy | Off |

If the firmware exposes a **communication key / auth key**, set the same
value as the backend env var `ESSL_ADMS_KEY` (the receiver then rejects
pushes without `?pushcommkey=<key>`). Leave both unset otherwise.

After saving, the device calls `GET /iclock/cdata` to fetch its config and
begins real-time push. Check the backend logs for
`[iclock] <serial> ATTLOG: {...}`.

## Environment variables

| Var | Default | Purpose |
|---|---|---|
| `TZ` | (system) | set to `Asia/Kolkata` |
| `ESSL_ADMS_KEY` | (unset) | optional shared key; must match the device's comm key |
| `ESSL_ADMS_AUTOREGISTER` | `false` | first push from an unknown serial creates an inactive device row |

## Backfill / reconcile

```
POST /api/attendance/biometric/reconcile        # whole history
POST /api/attendance/biometric/reconcile { "from": "2026-09-01", "to": "2026-09-08" }
```

Re-resolves every unmapped punch and re-folds every affected employee-day.
Safe to re-run; it only recomputes from the stored raw punches.

## Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET/POST | `/iclock/cdata` | device serial | ADMS handshake + ATTLOG push |
| GET | `/iclock/getrequest` | device serial | command poll — issues `DATA QUERY USERINFO` once per device, else `OK` |
| POST | `/iclock/devicecmd` | device serial | command ACK |
| GET/POST/PATCH | `/api/attendance/biometric/devices` | HR | device registry |
| POST | `/api/attendance/biometric/devices/:id/repull-roster` | HR | force a fresh `DATA QUERY USERINFO` |
| GET | `/api/attendance/biometric/device-users` | HR | device roster, classified (matched / unmatched / …) |
| GET | `/api/attendance/biometric/unenrolled-employees` | HR | active employees not on any device |
| GET/POST/DELETE | `/api/attendance/biometric/enrollments` | HR | enroll-no → EMPNO override |
| GET | `/api/attendance/biometric/unmapped` | HR | unresolved punch queue |
| POST | `/api/attendance/biometric/remap` | HR | point a device code at an EMPNO |
| POST | `/api/attendance/biometric/reconcile` | HR | re-resolve + re-fold |
| POST | `/api/attendance/device-events` | HR | idempotent batch ingest (LAN bridge / re-import) |
| POST | `/api/employees/import` | HR | bulk employee upsert (DigiSME roster) |

## Go-live checklist (per employee)

1. **Onboard in Global-ERP** — the employee gets an `EMPNO` (e.g. `AS2124`).
2. **Enrol on the device** under that **exact** `EMPNO` as the enroll id.
3. Verify: `GET /api/attendance/biometric/device-users` shows the row as
   `matched`. If `unmatched`, the code on the device does not equal the
   EMPNO — fix it on the device, or `POST .../remap`.
4. Punches now fold automatically. `GET .../unmapped` should stay empty;
   `GET .../unenrolled-employees` lists anyone still missing from a device.

Bulk onboarding: `POST /api/employees/import` with the roster, then enrol
everyone on the device. The import runs `reconcile()` so any punches that
already arrived resolve immediately.

See `biometric-data-format.md` for the wire format and the full
failure-scenario table.
