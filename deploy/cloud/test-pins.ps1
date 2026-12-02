# FOR TESTING ONLY. Gives every login that has a mobile number the same PIN, and can put the earlier PINs back.
# YOU run it. While it is in force, anyone who knows a person's mobile number can sign in as them, including finance,
# HR and directors (salary, bank and Aadhaar details). Restore as soon as testing is over.
#
#   Set the test PIN :  powershell -ExecutionPolicy Bypass -File deploy\cloud\test-pins.ps1 -Pin 122026
#   Put PINs back    :  powershell -ExecutionPolicy Bypass -File deploy\cloud\test-pins.ps1 -Restore
#   Add -Local to act on the test copy on this PC instead of the live database.
param([string]$Pin, [switch]$Restore, [switch]$Local)
$ErrorActionPreference = "Stop"
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$where = if ($Local) { "local" } else { "live" }
$saved = Join-Path $root "backups\pins-before-test-$where.json"
if (-not $Restore -and $Pin -notmatch '^[0-9]{6}$') { throw "Give the 6-digit test PIN with -Pin, or use -Restore." }
if ($Restore -and -not (Test-Path $saved)) { throw "There are no saved PINs to put back ($saved)." }
if (-not $Restore -and (Test-Path $saved)) { throw "A test PIN is already in force (saved PINs exist). Run with -Restore first." }

# One job per run: "backup" reads the PINs as they are, "set" gives the test PIN, "restore" puts the saved ones back.
$js = @'
const fs = require("fs");
const prisma = require("/app/dist/prisma/client").default;
const pins = require("/app/dist/services/pin.service");
(async () => {
  const input = JSON.parse(fs.readFileSync(0, "utf8").trim()); // trim also drops the mark PowerShell puts first
  const people = (await prisma.$queryRaw`select user_id from login_mobiles`).map((r) => r.user_id);
  if (input.job === "backup") {
    const rows = await prisma.$queryRaw`select p.user_id, p.pin_hash, p.set_at::text as set_at, p.must_change from user_pins p join login_mobiles m on m.user_id = p.user_id`;
    console.log("ROWS " + JSON.stringify(rows));
  } else if (input.job === "set") {
    for (const id of people) await pins.setPin(id, input.pin);
    console.log("DONE " + people.length);
  } else {
    if (!Array.isArray(input.rows) || !input.rows.every((r) => Number.isInteger(r.user_id) && typeof r.pin_hash === "string" && r.pin_hash)) throw new Error("The saved file does not look right. Nothing changed.");
    // All or nothing: a failure leaves the PINs as they are.
    await prisma.$transaction([
      ...people.map((id) => prisma.$executeRaw`delete from user_pins where user_id = ${id}`),
      ...input.rows.map((r) => prisma.$executeRaw`insert into user_pins (user_id, pin_hash, failed, set_at, must_change, locked_until) values (${r.user_id}, ${r.pin_hash}, 0, ${r.set_at}::timestamp, ${r.must_change}, null) on conflict (user_id) do update set pin_hash = excluded.pin_hash, failed = 0, set_at = excluded.set_at, must_change = excluded.must_change, locked_until = null`),
    ]);
    console.log("DONE " + input.rows.length);
  }
  process.exit(0);
})().catch((e) => { console.error(String(e.message).split("\n").slice(-2).join(" ")); process.exit(1); });
'@

function Get-Setting($name) {
    ((Get-Content (Join-Path $root ".env.cloud") | Where-Object { $_ -match "^$name=" } | Select-Object -First 1) -replace "^$name=", "").Trim('"')
}
$code = Join-Path $env:TEMP "clusterhr-test-pins.js"
function Invoke-Job([string]$payload) {
    if ($Local) {
        docker cp $code clusterhr-dev-rag-backend-1:/tmp/test-pins.js | Out-Null
        $out = $payload | docker exec -i -w /app -e NODE_PATH=/app/node_modules clusterhr-dev-rag-backend-1 node /tmp/test-pins.js
    } else {
        $out = $payload | docker run --rm -i -e DATABASE_URL -e JWT_SECRET -e FIELD_KEY -e NODE_ENV=development -e NODE_PATH=/app/node_modules -v "${code}:/tmp/test-pins.js:ro" -w /app clusterhr-dev-rag-backend:latest node /tmp/test-pins.js
    }
    if ($LASTEXITCODE -ne 0) { throw "It did not work. Check the message above." }
    @($out | Where-Object { $_ -like "ROWS *" -or $_ -like "DONE *" })[-1]
}

if (-not $Local) {
    $answer = Read-Host "This changes sign-in on the LIVE site. Type LIVE to continue"
    if ($answer -cne "LIVE") { Write-Host "Nothing changed."; return }
}
[IO.File]::WriteAllText($code, $js)
try {
    if (-not $Local) {
        $env:DATABASE_URL = Get-Setting "DIRECT_URL"
        $env:JWT_SECRET = Get-Setting "JWT_SECRET"
        $env:FIELD_KEY = Get-Setting "FIELD_KEY"
    }
    if ($Restore) {
        # The saved text is passed on as it is, so nothing is re-written on the way.
        $rows = [IO.File]::ReadAllText($saved).Trim()
        $n = (Invoke-Job ('{"job":"restore","rows":' + $rows + '}')) -replace "^DONE ", ""
        Remove-Item $saved
        Write-Host "Earlier PINs put back: $n. Anyone who had none has none again."
    } else {
        $rows = (Invoke-Job '{"job":"backup"}') -replace "^ROWS ", ""
        New-Item -ItemType Directory -Force (Split-Path $saved) | Out-Null
        [IO.File]::WriteAllText($saved, $rows)
        if (-not (Test-Path $saved)) { throw "The earlier PINs could not be saved, so nothing was changed." }
        Write-Host "Earlier PINs saved (scrambled) to $saved"
        $n = (Invoke-Job ('{"job":"set","pin":"' + $Pin + '"}')) -replace "^DONE ", ""
        Write-Host "$n logins now use the test PIN. Restore when testing is over."
    }
} finally {
    Remove-Item $code -ErrorAction SilentlyContinue
    if (-not $Local) { Remove-Item Env:\DATABASE_URL, Env:\JWT_SECRET, Env:\FIELD_KEY -ErrorAction SilentlyContinue }
}
