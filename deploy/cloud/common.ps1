# Shared by the cloud scripts. Reads D:\...\.env.cloud without ever printing a value.
$ErrorActionPreference = "Stop"
$Root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$EnvFile = Join-Path $Root ".env.cloud"
if (-not (Test-Path $EnvFile)) { throw "Copy deploy\cloud\cloud.env.example to $EnvFile and fill it first." }

$Cfg = @{}
foreach ($line in Get-Content $EnvFile) {
    if ($line -match '^\s*([A-Z_]+)\s*=\s*(.*?)\s*$' -and $matches[1]) { $Cfg[$matches[1]] = $matches[2].Trim('"') }
}
function Need([string[]]$Names) {
    $missing = $Names | Where-Object { -not $Cfg[$_] }
    if ($missing) { throw "Missing in .env.cloud: $($missing -join ', ')" }
}
function Require-Tool([string]$Name, [string]$Hint) {
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) { throw "$Name is not installed. $Hint" }
}
function Invoke-Checked([scriptblock]$Command) {
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "A command failed (exit $LASTEXITCODE). Nothing further was done." }
}
