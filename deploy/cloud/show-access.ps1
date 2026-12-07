# READ-ONLY. Shows what is saved online for one person's access, and the last changes made to it. Nothing is changed or stored.
#   powershell -ExecutionPolicy Bypass -File show-access.ps1 -EmpNo EMP001
param([Parameter(Mandatory = $true)][string]$EmpNo)
$ErrorActionPreference = "Stop"
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$url = (Get-Content (Join-Path $root ".env.cloud") | Where-Object { $_ -match '^DIRECT_URL=' } | Select-Object -First 1) -replace '^DIRECT_URL=', ''
if (-not $url) { throw "DIRECT_URL is missing in .env.cloud" }

$js = @'
const db = require("/app/dist/prisma/client").default;
(async () => {
  const emp = process.env.EMPNO;
  const users = await db.user.findMany({ where: { employee_id: emp }, select: { id: true, role: true, department_id: true, areaAccess: true, accessPacks: true, grantsExpireAt: true } });
  console.log("Logins for " + emp + ": " + users.length);
  for (const u of users) console.log(JSON.stringify(u, null, 1));
  const rows = await db.auditLog.findMany({ where: { moduleName: "AccessControl", targetEmpno: emp }, orderBy: { createdAt: "desc" }, take: 5, select: { createdAt: true, action: true, newValue: true } });
  console.log("Last access changes:");
  for (const r of rows) console.log(r.createdAt.toISOString() + "  " + r.action + "\n  " + JSON.stringify((r.newValue || {}).grants ?? r.newValue));
  await db.$disconnect();
})().catch((e) => { console.error(String(e.message).split("\n").slice(-2).join(" ")); process.exit(1); });
'@

function Get-Setting($name) {
    ((Get-Content (Join-Path $root ".env.cloud") | Where-Object { $_ -match "^$name=" } | Select-Object -First 1) -replace "^$name=", "").Trim('"')
}
try {
    $env:DATABASE_URL = $url.Trim('"')
    $env:JWT_SECRET = Get-Setting "JWT_SECRET"
    $env:FIELD_KEY = Get-Setting "FIELD_KEY"
    $env:EMPNO = $EmpNo
    # Same image the other scripts here use (the current server build on this PC; the older globalerp image lacks newer fields). Read-only.
    $out = $js | docker run --rm -i -e DATABASE_URL -e JWT_SECRET -e FIELD_KEY -e EMPNO -e NODE_ENV=development -w /app clusterhr-dev-rag-backend:latest node -
    if ($LASTEXITCODE -ne 0) { throw "It did not work. Nothing was changed. Send me the line above." }
    $out
} finally {
    Remove-Item Env:\DATABASE_URL, Env:\JWT_SECRET, Env:\FIELD_KEY, Env:\EMPNO -ErrorAction SilentlyContinue
}
