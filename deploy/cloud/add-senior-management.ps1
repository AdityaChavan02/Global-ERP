# Adds Rajesh Chavan, Sagar Shinde and Santosh Tidke (or finds them if they are already employees), gives each a login with
# the Senior Management role and their mobile number (read from handover\senior-people.json: a list of {name, mobile}; kept off GitHub), and a starting PIN of their own. YOU run it. Nothing is deleted.
# The PINs are written to handover\SENIOR-STARTING-PINS.csv (not in GitHub): hand each person their line, then delete the file.
#   powershell -ExecutionPolicy Bypass -File add-senior-management.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
function Get-Setting($name) {
    ((Get-Content (Join-Path $root ".env.cloud") | Where-Object { $_ -match "^$name=" } | Select-Object -First 1) -replace "^$name=", "").Trim('"')
}
$js = Get-Content (Join-Path $PSScriptRoot "add-senior-management.js") -Raw
try {
    $env:DATABASE_URL = Get-Setting "DIRECT_URL"
    $env:JWT_SECRET = Get-Setting "JWT_SECRET"
    $env:FIELD_KEY = Get-Setting "FIELD_KEY"
    $env:SENIOR_PEOPLE = (Get-Content (Join-Path $root "handover\senior-people.json") -Raw | ConvertFrom-Json | ConvertTo-Json -Compress )
    $out = $js | docker run --rm -i -e DATABASE_URL -e JWT_SECRET -e FIELD_KEY -e SENIOR_PEOPLE -e NODE_ENV=development -w /app clusterhr-dev-rag-backend:latest node -
    if ($LASTEXITCODE -ne 0) { throw "It did not work; nothing was written." }
    $file = Join-Path $root "handover\SENIOR-STARTING-PINS.csv"
    $out | Out-File $file -Encoding utf8
    Write-Host ($out -join "`n")
    Write-Host "`nWritten to $file. Hand each person their PIN, then delete the file."
} finally {
    Remove-Item Env:\DATABASE_URL, Env:\JWT_SECRET, Env:\FIELD_KEY, Env:\SENIOR_PEOPLE -ErrorAction SilentlyContinue
}
