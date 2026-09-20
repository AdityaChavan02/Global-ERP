# eSSL / ZKTeco TCP poller (LAN "pull" devices)

For devices/software that can't push to Global-ERP over the internet (e.g.
**eTimeTrackLite**, the vendor software already connected to the MB160 device
on the factory LAN) - this is the opposite direction from the ADMS "push"
path in `biometric-data-format.md`: **Global-ERP connects out** to the
device's own IP on the LAN and polls it, the same way eTimeTrackLite itself
does.

## How it's different from the ADMS push path

| | ADMS push (`/iclock/*`) | TCP pull (this) |
|---|---|---|
| Who connects to whom | Device -> Global-ERP (HTTPS) | Global-ERP -> Device (raw TCP, port 4370) |
| Needs a public/reachable server | Yes | No - LAN-only |
| Protocol | HTTP, tab-separated text | ZKTeco binary "SDK" protocol |
| Code | `iclock.routes.ts` | `zktecoPoller.service.ts` |

Both paths write into the exact same tables (`hr_biometric_punches` ->
`ingestPunches()` -> `foldEmployeeDay()`), so once punches are in, late/
short-hours/red-day/shift logic behaves identically regardless of origin.

## Protocol implementation note

`zktecoPoller.service.ts` reimplements the wire format used by the
widely-deployed `pyzk` Python library (packet headers, checksum, the
buffered-read command sequence for pulling the attendance log). It was
written against pyzk's verified source, not from memory, but **has not been
tested against a live device from this environment** - there is no network
path from here to the factory LAN. Before relying on it in production:

1. Confirm the device's actual IP and port (see below).
2. Register it with `connectionMode: "PULL_TCP"` and use the "test poll"
   endpoint to confirm a real connection succeeds.
3. Watch the backend logs for `[zkteco-poller]` lines - every failure
   (timeout, protocol mismatch, auth required) logs a specific reason rather
   than failing silently.

If the device turns out to need a comm key (password), that's not yet
implemented - `connect()` throws a clear "device requires authentication"
error rather than pretending to succeed.

## Finding the device's IP

The eTimeTrackLite software already talks to it, so its address is in
eTimeTrackLite's own Access database. With eTimeTrackLite closed (to avoid a
file lock), query it directly:

```powershell
$conn = New-Object System.Data.OleDb.OleDbConnection(
  "Provider=Microsoft.ACE.OLEDB.12.0;Data Source=C:\Program Files (x86)\essl\eTimeTrackLite\eTimeTrackLite1.mdb")
$conn.Open()
$cmd = $conn.CreateCommand()
$cmd.CommandText = "SELECT DeviceId, DeviceFName, SerialNumber, ConnectionType, IpAddress FROM Devices"
$reader = $cmd.ExecuteReader()
while ($reader.Read()) { Write-Output "$($reader['DeviceFName']): $($reader['IpAddress'])" }
$conn.Close()
```

For this install that returned `IpAddress = 192.168.1.201` for the device
named "Test Device" (`DeviceId 14`). ZKTeco devices default to **port
4370** unless changed on the device menu.

## Registering the device

```
POST /api/attendance/biometric/devices
{
  "serialNumber": "<pick anything stable, e.g. the DeviceId above>",
  "name": "Factory floor MB160",
  "connectionMode": "PULL_TCP",
  "ipAddress": "192.168.1.201",
  "port": 4370,
  "pollIntervalSec": 60
}
```

`serialNumber` doesn't have to be the device's real hardware serial - it's
just the stable key `hr_biometric_punches.device_serial` uses, and can be
anything as long as it doesn't collide with another device.

## Testing the connection

```
POST /api/attendance/biometric/devices/:id/test-poll
```

Runs one poll immediately (rather than waiting for the interval) and
returns `{ ok, ingested, error }`. On success the server also starts an
automatic poll loop for every active `PULL_TCP` device at boot
(`startZkTecoPollers()` in `server.ts`), and again immediately whenever a
device's connection settings are created/edited.

## Everything else

Enrollment (device code -> `Employee.EMPNO`), unmapped-punch handling,
reconcile, and the day/night shift fold are identical to the push path -
see `biometric-data-format.md` and `biometric-attendance.md`.
