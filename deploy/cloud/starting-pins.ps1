# Gives a starting PIN of their own to the online logins that do not accept the common one (finance, HR, directors,
# senior management, administrators) and have a mobile number but no PIN yet. YOU run it. The PINs are written to
# handover\STARTING-PINS.csv (not in GitHub): hand each person their line, then delete the file.
#   powershell -ExecutionPolicy Bypass -File starting-pins.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
function Get-Setting($name) {
    ((Get-Content (Join-Path $root ".env.cloud") | Where-Object { $_ -match "^$name=" } | Select-Object -First 1) -replace "^$name=", "").Trim('"')
}
$js = @'
const prisma = require("/app/dist/prisma/client").default;
const pins = require("/app/dist/services/pin.service");
(async () => {
  const rows = await prisma.$queryRaw`select m.user_id, m.mobile from login_mobiles m left join user_pins p on p.user_id = m.user_id where p.user_id is null`;
  console.log("name,mobile,starting PIN");
  for (const r of rows) {
    const u = await prisma.user.findUnique({ where: { id: r.user_id } });
    if (u && u.role !== "DIRECTOR" && pins.sensitive(u)) console.log(`${u.username},${r.mobile},${await pins.giveStartingPin(u.id)}`);
  }
  process.exit(0);
})().catch((e) => { console.error(String(e.message).split("\n").slice(-2).join(" ")); process.exit(1); });
'@
try {
    $env:DATABASE_URL = Get-Setting "DIRECT_URL"
    $env:JWT_SECRET = Get-Setting "JWT_SECRET"
    $env:FIELD_KEY = Get-Setting "FIELD_KEY"
    $out = $js | docker run --rm -i -e DATABASE_URL -e JWT_SECRET -e FIELD_KEY -e NODE_ENV=development -w /app globalerp-rag-backend:latest node -
    if ($LASTEXITCODE -ne 0) { throw "It did not work; nothing was written." }
    $lines = @($out | Where-Object { $_ -match "," })
    if ($lines.Count -le 1) { Write-Host "Everyone who needs one already has a PIN."; return }
    $file = Join-Path $root "handover\STARTING-PINS.csv"
    $lines | Out-File $file -Encoding utf8
    Write-Host "$($lines.Count - 1) starting PINs written to $file"
} finally {
    Remove-Item Env:\DATABASE_URL, Env:\JWT_SECRET, Env:\FIELD_KEY -ErrorAction SilentlyContinue
}
