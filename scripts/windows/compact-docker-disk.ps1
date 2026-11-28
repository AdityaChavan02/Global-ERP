# Gives space on C: back to Windows after Docker images and build cache have been removed.
# Docker's disk file grows by itself but never shrinks by itself. Nothing inside it is deleted by this script.
# Run as Administrator. The product is unavailable for a few minutes while it runs.
$ErrorActionPreference = "Stop"

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole("Administrators")
if (-not $admin) { Write-Host "Run this in an Administrator PowerShell window." -ForegroundColor Yellow; Read-Host "Press Enter to close"; exit 1 }

$disk = Join-Path $env:LOCALAPPDATA "Docker\wsl\disk\docker_data.vhdx"
if (-not (Test-Path $disk)) { throw "Docker disk file not found: $disk" }
$before = (Get-Item $disk).Length / 1GB

Write-Host "1/3 Stopping Docker..."
Get-Process "Docker Desktop", "com.docker.backend", "com.docker.build" -ErrorAction SilentlyContinue | Stop-Process -Force
wsl --shutdown
Start-Sleep -Seconds 8

Write-Host "2/3 Shrinking the disk file (a few minutes)..."
$script = Join-Path $env:TEMP "compact-docker.txt"
@"
select vdisk file="$disk"
attach vdisk readonly
compact vdisk
detach vdisk
"@ | Set-Content -Path $script -Encoding ascii
diskpart /s $script
Remove-Item $script -ErrorAction SilentlyContinue

Write-Host "3/3 Starting Docker again..."
$app = Join-Path $env:LOCALAPPDATA "Programs\DockerDesktop\Docker Desktop.exe"
if (-not (Test-Path $app)) { $app = Join-Path $env:LOCALAPPDATA "Programs\DockerDesktop\frontend\Docker Desktop.exe" }
Start-Process $app

$after = (Get-Item $disk).Length / 1GB
Write-Host ("Done. Docker disk file: {0:N1} GB before, {1:N1} GB now. Free on C: {2:N1} GB." -f $before, $after, ((Get-PSDrive C).Free / 1GB)) -ForegroundColor Green
Read-Host "Press Enter to close"
