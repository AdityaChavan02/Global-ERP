# Gives every contractor's employee who has a mobile number a login that starts with the company starting PIN (112026); they choose their own at first sign-in.
# YOU run it. Publish the server first, so that pay and claims are already blocked for these logins.
#   powershell -ExecutionPolicy Bypass -File deploy\cloud\contractor-logins.ps1
# Add -ListOnly to see who would get a login without changing anything.
# The list is written to handover\CONTRACTOR-LOGINS.csv (not in GitHub): hand each person their line, then delete it.
# Safe to run again after adding mobile numbers in Employee Master: people who already have a login are left alone.
param([switch]$ListOnly)
$ErrorActionPreference = "Stop"
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
function Get-Setting($name) {
    ((Get-Content (Join-Path $root ".env.cloud") | Where-Object { $_ -match "^$name=" } | Select-Object -First 1) -replace "^$name=", "").Trim('"')
}
$js = @'
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const prisma = require("/app/dist/prisma/client").default;
const pins = require("/app/dist/services/pin.service");
const q = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
(async () => {
  const listOnly = process.env.LIST_ONLY === "1";
  const contractors = new Map((await prisma.contractor.findMany({ select: { id: true, name: true } })).map((c) => [c.id, c.name]));
  const people = await prisma.employee.findMany({ where: { status: "ACTIVE", deletedAt: null, contractorId: { not: null } },
    select: { EMPNO: true, name: true, contractorId: true, presentMobile: true, companyMobile: true, useCompanyMobile: true }, orderBy: [{ contractorId: "asc" }, { name: "asc" }] });
  console.log("CSV " + ["Contractor", "Employee code", "Name", "Sign-in mobile", "First PIN", "Note"].map(q).join(","));
  for (const e of people) {
    const company = pins.tenDigits(e.companyMobile ?? "");
    const mobile = e.useCompanyMobile && company.length === 10 ? company : pins.tenDigits(e.presentMobile ?? "");
    const line = (number, pin, note) => console.log("CSV " + [contractors.get(e.contractorId), e.EMPNO, e.name, number, pin, note].map(q).join(","));
    const user = await prisma.user.findFirst({ where: { employee_id: e.EMPNO, NOT: { email: { endsWith: "@closed.invalid" } } }, select: { id: true } });
    if (user) { line(mobile, "", "Already has a login"); continue; }
    if (mobile.length !== 10) { line("", "", "No mobile number: add it in Employee Master, then run again"); continue; }
    const taken = await prisma.$queryRaw`select user_id from login_mobiles where mobile = ${mobile}`;
    if (taken.length) { line(mobile, "", "This number already signs in as someone else"); continue; }
    if (listOnly) { line(mobile, "", "Will get a login"); continue; }
    const made = await prisma.user.create({ data: { organizationId: "default-org", employee_id: e.EMPNO, username: e.name, email: `${e.EMPNO.toLowerCase()}@nomail.invalid`,
      password_hash: await bcrypt.hash(crypto.randomBytes(32).toString("base64url"), 12), role: "JUNIOR" }, select: { id: true } });
    await prisma.$executeRaw`insert into login_mobiles (user_id, mobile) values (${made.id}, ${mobile})`;
    line(mobile, process.env.PIN_START || "112026", "New login");
  }
  process.exit(0);
})().catch((e) => { console.error(String(e.message).split("\n").slice(-3).join(" ")); process.exit(1); });
'@
if (-not $ListOnly -and (Read-Host "This creates sign-ins on the LIVE site. Type LIVE to continue") -ne "LIVE") { Write-Host "Nothing changed."; return }
# The current server code, built fresh: the Docker image on its own is older than the code.
$dist = Join-Path $env:TEMP "clusterhr-dist"
Push-Location (Join-Path $root "rag_backend")
npx tsc -p . --outDir $dist | Out-Null
Pop-Location
if (-not (Test-Path (Join-Path $dist "services\pin.service.js"))) { throw "Could not build the server code. Nothing changed." }
try {
    $env:DATABASE_URL = Get-Setting "DIRECT_URL"
    $env:JWT_SECRET = Get-Setting "JWT_SECRET"
    $env:FIELD_KEY = Get-Setting "FIELD_KEY"
    $env:LIST_ONLY = if ($ListOnly) { "1" } else { "0" }
    $out = $js | docker run --rm -i -e DATABASE_URL -e JWT_SECRET -e FIELD_KEY -e LIST_ONLY -e NODE_ENV=development -v "${dist}:/app/dist:ro" -w /app clusterhr-dev-rag-backend:latest node -
    $failed = $LASTEXITCODE -ne 0
    # Written even after a failure: logins made before it have PINs that exist nowhere else.
    $lines = @($out | Where-Object { $_ -like "CSV *" } | ForEach-Object { $_.Substring(4) })
    if ($lines.Count -gt 1) {
        New-Item -ItemType Directory -Force (Join-Path $root "handover") | Out-Null
        $file = Join-Path $root ("handover\CONTRACTOR-LOGINS-" + (Get-Date -Format "yyyyMMdd-HHmm") + ".csv")
        $lines | Out-File $file -Encoding utf8
        Write-Host "$($lines.Count - 1) people listed in $file"
    }
    if ($failed) { throw "It stopped part way. Check the message above and the list." }
} finally {
    Remove-Item Env:\DATABASE_URL, Env:\JWT_SECRET, Env:\FIELD_KEY, Env:\LIST_ONLY -ErrorAction SilentlyContinue
}
