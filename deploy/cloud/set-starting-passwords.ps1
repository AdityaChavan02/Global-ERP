# Gives logins a STARTING password that must be replaced at the first sign-in. YOU run it; nothing is stored in the repository.
#
#   powershell -ExecutionPolicy Bypass -File set-starting-passwords.ps1            online, one password you type, shared by all
#   ... -Unique              a different starting password for each person, written to backups\starting-passwords.csv
#   ... -Local               the copy on this PC instead of online
#   ... -IncludeSensitive    also finance, HR, administrators and senior management (left alone unless you ask)
param([switch]$Unique, [switch]$Local, [switch]$IncludeSensitive)
$ErrorActionPreference = "Stop"
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent

$plain = ""
if (-not $Unique) {
    Write-Host "WARNING: with one shared starting password, anyone who knows a colleague's email can sign in as them"
    Write-Host "until that person has signed in and chosen their own. The online app is open to the internet. -Unique avoids this."
    function Read-Hidden($prompt) { (New-Object System.Net.NetworkCredential("", (Read-Host $prompt -AsSecureString))).Password }
    $plain = Read-Hidden "Starting password (6 characters or more)"
    if ($plain.Length -lt 6) { throw "Too short. Nothing changed." }
    if ($plain -cne (Read-Hidden "Type it again")) { throw "The two do not match. Nothing changed." }
}

$js = @'
const crypto = require("crypto");
const bcrypt = require("/app/node_modules/bcrypt");
const { PrismaClient } = require("/app/node_modules/@prisma/client");
const { needsMfa } = require("/app/dist/services/mfa.service");
const db = new PrismaClient();
(async () => {
  const all = await db.user.findMany();
  const sensitive = (u) => needsMfa(u) || u.role === "DIRECTOR" || Object.keys(u.areaAccess || {}).length > 0;
  const chosen = all.filter((u) => process.env.ALL === "1" || !sensitive(u));
  if (process.env.APPLY !== "1") { console.log(chosen.length + " of " + all.length + " logins would be changed."); return process.exit(0); }
  const shared = process.env.START_B64 ? Buffer.from(process.env.START_B64, "base64").toString("utf8") : null;
  const out = [];
  for (const u of chosen) {
    const pw = shared || (crypto.randomBytes(6).toString("base64url") + "#" + crypto.randomInt(10, 99));
    await db.user.update({ where: { id: u.id }, data: { password_hash: await bcrypt.hash(pw, 12), mustChangePassword: true, sessionsValidFrom: new Date() } });
    await db.refreshToken.deleteMany({ where: { user_id: u.id } });
    await db.$executeRawUnsafe("delete from user_pins where user_id = " + Number(u.id)).catch(() => {});
    await db.$executeRawUnsafe("delete from user_pin_devices where user_id = " + Number(u.id)).catch(() => {});
    if (!shared) out.push(u.email + "," + pw);
  }
  if (!shared) process.stdout.write("CSV\nemail,starting password\n" + out.join("\n") + "\n");
  else console.log(chosen.length + " logins now have the starting password. Each must choose their own at first sign-in.");
  process.exit(0);
})().catch((e) => { console.error(String(e.message).split("\n").slice(-2).join(" ")); process.exit(1); });
'@

try {
    if (-not $Local) {
        $url = (Get-Content (Join-Path $root ".env.cloud") | Where-Object { $_ -match '^DIRECT_URL=' } | Select-Object -First 1) -replace '^DIRECT_URL=', ''
        if (-not $url) { throw "DIRECT_URL is missing in .env.cloud" }
        $env:DATABASE_URL = $url.Trim('"')
    }
    $pass = @(); if (-not $Local) { $pass += @("-e", "DATABASE_URL") }
    $env:ALL = if ($IncludeSensitive) { "1" } else { "0" }
    $env:APPLY = "0"
    $js | docker exec -i @pass -e ALL -e APPLY -w /app globalerp-rag-backend-1 node -
    $where = if ($Local) { "the copy on this PC" } else { "the ONLINE app" }
    if ((Read-Host "Change them on $where ? Type YES") -cne "YES") { Write-Host "Nothing changed."; return }
    $env:APPLY = "1"
    if ($plain) { $env:START_B64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($plain)) }
    $result = $js | docker exec -i @pass -e ALL -e APPLY -e START_B64 -w /app globalerp-rag-backend-1 node -
    if ($Unique) {
        $dir = Join-Path $root "backups"; New-Item -ItemType Directory -Force $dir | Out-Null
        $file = Join-Path $dir "starting-passwords.csv"
        $result | Where-Object { $_ -ne "CSV" } | Out-File $file -Encoding utf8
        Write-Host "Saved to $file. Hand each person their own line, then delete the file."
    } else { $result }
} finally {
    Remove-Item Env:\DATABASE_URL, Env:\ALL, Env:\APPLY, Env:\START_B64 -ErrorAction SilentlyContinue
}
