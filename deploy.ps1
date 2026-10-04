# Auto-deploy script for the deployment PC (i3)
# Run this on the deployment PC to pull latest code and redeploy.
# Place this in the root of the project folder on the deployment PC.
#
# Usage:
#   .\deploy.ps1
#   .\deploy.ps1 -NoBuild   # skip Docker rebuild (config changes only)

param(
    [switch]$NoBuild = $false
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "=== Global-ERP Auto-Deploy ===" -ForegroundColor Cyan
Write-Host "Project: $ProjectRoot"
Write-Host "Time:    $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
Write-Host ""

# ── 1. Pull latest code from GitHub ──────────────────────────────────────────
Write-Host "[1/3] Pulling latest code from GitHub..." -ForegroundColor Yellow
Set-Location $ProjectRoot
git pull origin main
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: git pull failed. Aborting." -ForegroundColor Red
    exit 1
}
Write-Host "  OK: Code is up to date." -ForegroundColor Green

# ── 2. Rebuild and restart containers ────────────────────────────────────────
Write-Host ""
if ($NoBuild) {
    Write-Host "[2/3] Restarting containers (no rebuild)..." -ForegroundColor Yellow
    docker compose up -d
} else {
    Write-Host "[2/3] Rebuilding and restarting containers..." -ForegroundColor Yellow
    docker compose up -d --build
}

if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: docker compose up failed. Check logs with: docker compose logs -f" -ForegroundColor Red
    exit 1
}
Write-Host "  OK: Containers are running." -ForegroundColor Green

Write-Host "[2/3a] Running Database Migrations..." -ForegroundColor Yellow
docker compose exec rag-backend npx prisma migrate deploy
if ($LASTEXITCODE -ne 0) {
    Write-Host "WARNING: Migrations failed. Check logs." -ForegroundColor Yellow
}

# ── 3. Wait for health check ─────────────────────────────────────────────────
Write-Host ""
Write-Host "[3/3] Waiting for backend health check..." -ForegroundColor Yellow
$MaxAttempts = 12  # 12 x 10s = 2 minutes
$Attempt = 0
$Healthy = $false

Start-Sleep -Seconds 15  # Give Docker a moment to start up

while ($Attempt -lt $MaxAttempts) {
    $Attempt++
    try {
        $Response = Invoke-WebRequest -Uri "http://localhost:5005/api/health" -TimeoutSec 5 -UseBasicParsing -ErrorAction Stop
        if ($Response.StatusCode -eq 200) {
            $Healthy = $true
            break
        }
    } catch {
        Write-Host "  Attempt $Attempt/$MaxAttempts — not ready yet, waiting 10s..."
        Start-Sleep -Seconds 10
    }
}

if ($Healthy) {
    Write-Host "  OK: Backend is healthy!" -ForegroundColor Green
    Write-Host ""
    Write-Host "=== Deploy Complete ===" -ForegroundColor Cyan
    Write-Host "  Frontend: http://localhost:5173"
    Write-Host "  Backend:  http://localhost:5005/api/health"
} else {
    Write-Host "  WARNING: Backend did not respond in time. Check logs:" -ForegroundColor Yellow
    Write-Host "    docker compose logs -f rag-backend"
    exit 1
}

