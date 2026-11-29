# Sets the password of ONE online login. You type it; it is not shown, stored in a file or printed.
#   powershell -ExecutionPolicy Bypass -File set-one-password.ps1 -Email someone@company.com
param([Parameter(Mandatory = $true)][string]$Email)
$ErrorActionPreference = "Stop"
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$url = (Get-Content (Join-Path $root ".env.cloud") | Where-Object { $_ -match '^DIRECT_URL=' } | Select-Object -First 1) -replace '^DIRECT_URL=', ''
if (-not $url) { throw "DIRECT_URL is missing in .env.cloud" }

function Read-Hidden($prompt) { (New-Object System.Net.NetworkCredential("", (Read-Host $prompt -AsSecureString))).Password }
$first = Read-Hidden "New password for $Email (12 characters or more, not containing your name)"
if ($first.Length -lt 12) { throw "Too short. Nothing changed." }
if ($first -cne (Read-Hidden "Type it again")) { throw "The two do not match. Nothing changed." }

$js = @'
const bcrypt = require("/app/node_modules/bcrypt");
const { PrismaClient } = require("/app/node_modules/@prisma/client");
const db = new PrismaClient();
(async () => {
  const u = await db.user.findFirst({ where: { email: process.env.LOGIN_EMAIL.trim().toLowerCase() } });
  if (!u) throw new Error("No login with that email.");
  const password_hash = await bcrypt.hash(Buffer.from(process.env.NEW_PASSWORD_B64, "base64").toString("utf8").trim(), 12);
  await db.user.update({ where: { id: u.id }, data: { password_hash, mustChangePassword: false, sessionsValidFrom: new Date() } });
  await db.refreshToken.deleteMany({ where: { user_id: u.id } });
  console.log("Password set for " + u.email);
  await db.$disconnect();
})().catch((e) => { console.error(String(e.message).split("\n").slice(-2).join(" ")); process.exit(1); });
'@

try {
    $env:DATABASE_URL = $url.Trim('"')
    $env:LOGIN_EMAIL = $Email
    $env:NEW_PASSWORD_B64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($first))
    $js | docker exec -i -e DATABASE_URL -e LOGIN_EMAIL -e NEW_PASSWORD_B64 globalerp-rag-backend-1 node -
} finally {
    Remove-Item Env:\DATABASE_URL, Env:\LOGIN_EMAIL, Env:\NEW_PASSWORD_B64 -ErrorAction SilentlyContinue
}
