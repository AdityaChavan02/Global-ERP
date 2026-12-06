# READ-ONLY. Shows what is saved online for one person's access, and the last changes made to it. Nothing is changed or stored.
#   powershell -ExecutionPolicy Bypass -File show-access.ps1 -EmpNo EMP001
param([Parameter(Mandatory = $true)][string]$EmpNo)
$ErrorActionPreference = "Stop"
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$url = (Get-Content (Join-Path $root ".env.cloud") | Where-Object { $_ -match '^DIRECT_URL=' } | Select-Object -First 1) -replace '^DIRECT_URL=', ''
if (-not $url) { throw "DIRECT_URL is missing in .env.cloud" }

$js = @'
const { PrismaClient } = require("/app/node_modules/@prisma/client");
const db = new PrismaClient();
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

try {
    $env:DATABASE_URL = $url.Trim('"')
    $env:EMPNO = $EmpNo
    $js | docker exec -i -e DATABASE_URL -e EMPNO clusterhr-dev-rag-backend-1 node -
} finally {
    Remove-Item Env:\DATABASE_URL, Env:\EMPNO -ErrorAction SilentlyContinue
}
