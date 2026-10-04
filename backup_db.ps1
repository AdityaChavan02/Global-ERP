# Database Backup Script for Global-ERP
# Dumps PostgreSQL data from the running Docker container to a local backup folder.
# Run this manually or schedule it with Windows Task Scheduler.
#
# Usage:
#   .\backup_db.ps1
#   .\backup_db.ps1 -BackupDir "D:\Backups\globalerp"   # custom backup location
#
# Restore instructions:
#   docker compose exec -T postgres psql -U postgres global_erp < .\backups\global_erp_TIMESTAMP.sql

param(
    [string]$BackupDir = "$PSScriptRoot\backups"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$Timestamp   = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$BackupFile  = Join-Path $BackupDir "global_erp_$Timestamp.sql"
$MaxBackups  = 14  # Keep 14 most recent backups (adjust as needed)

Write-Host "=== Global-ERP Database Backup ===" -ForegroundColor Cyan
Write-Host "Time:       $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
Write-Host "Backup dir: $BackupDir"
Write-Host "File:       global_erp_$Timestamp.sql"
Write-Host ""

# ── 1. Create backup directory if it doesn't exist ───────────────────────────
if (-not (Test-Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
    Write-Host "[1/3] Created backup directory: $BackupDir" -ForegroundColor Yellow
} else {
    Write-Host "[1/3] Backup directory exists: $BackupDir" -ForegroundColor Green
}

# ── 2. Run pg_dump inside the postgres container ─────────────────────────────
Write-Host ""
Write-Host "[2/3] Running pg_dump inside Docker container..." -ForegroundColor Yellow

Set-Location $ProjectRoot
docker compose exec -T postgres pg_dump -U postgres global_erp > $BackupFile

if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: pg_dump failed. Is the postgres container running?" -ForegroundColor Red
    Write-Host "  Check with: docker compose ps"
    Remove-Item -Path $BackupFile -ErrorAction SilentlyContinue
    exit 1
}

$FileSizeKB = [math]::Round((Get-Item $BackupFile).Length / 1KB, 1)
Write-Host "  OK: Backup written ($FileSizeKB KB)" -ForegroundColor Green

# ── 3. Rotate old backups (keep only the last N) ─────────────────────────────
Write-Host ""
Write-Host "[3/3] Rotating old backups (keeping last $MaxBackups)..." -ForegroundColor Yellow

$AllBackups = Get-ChildItem -Path $BackupDir -Filter "global_erp_*.sql" |
              Sort-Object LastWriteTime -Descending

if ($AllBackups.Count -gt $MaxBackups) {
    $ToDelete = $AllBackups | Select-Object -Skip $MaxBackups
    foreach ($f in $ToDelete) {
        Remove-Item -Path $f.FullName -Force
        Write-Host "  Removed old backup: $($f.Name)"
    }
} else {
    Write-Host "  OK: $($AllBackups.Count) backup(s) on disk — no rotation needed."
}

Write-Host ""
Write-Host "=== Backup Complete ===" -ForegroundColor Cyan
Write-Host "  File: $BackupFile"
Write-Host ""
Write-Host "To restore this backup:"
Write-Host "  docker compose exec -T postgres psql -U postgres global_erp < '$BackupFile'"
