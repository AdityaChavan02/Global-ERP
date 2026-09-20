<#
.SYNOPSIS
  Step 2 of the Docker path. Run this ONLY after step 1 is done:

  STEP 1 (you, physically, ~2 minutes):
    Reboot -> press Del at the ASUS splash screen -> F7 (Advanced Mode)
    -> Advanced -> CPU Configuration -> Intel(R) Virtualization Technology
    -> Enabled -> F10 to save and exit.

  This script cannot run step 1 for you - VT-x is a firmware setting read
  before Windows boots, and this board has no software/WMI interface for
  BIOS config (checked: only ASUSHW/ASUSManagement, which are fan/temp
  sensors and raw SMBus access, not BIOS settings).

.USAGE
  Right-click PowerShell -> "Run as Administrator":
    cd D:\AI\globalerp
    .\scripts\windows\enable-docker.ps1
  Then REBOOT when it tells you to - WSL2/Hyper-V only take effect after that.
#>

#Requires -RunAsAdministrator
$ErrorActionPreference = "Stop"

Write-Host "Checking hardware virtualization is now enabled in firmware..." -ForegroundColor Cyan
$vtx = (Get-CimInstance Win32_Processor).VirtualizationFirmwareEnabled
if (-not $vtx) {
    Write-Warning "VirtualizationFirmwareEnabled is still False."
    Write-Warning "The BIOS change either wasn't made, wasn't saved, or this PC hasn't been rebooted since."
    Write-Warning "Redo step 1 above, reboot, then re-run this script."
    exit 1
}
Write-Host "VT-x is enabled. Proceeding." -ForegroundColor Green

Write-Host "`nEnabling Windows Subsystem for Linux + Virtual Machine Platform..." -ForegroundColor Cyan
dism.exe /online /enable-feature /featurename:Microsoft-Windows-Subsystem-Linux /all /norestart
dism.exe /online /enable-feature /featurename:VirtualMachinePlatform /all /norestart

Write-Host "`nOpening the one port the LAN needs for the Docker path (5173, the frontend container)..." -ForegroundColor Cyan
if (-not (Get-NetFirewallRule -DisplayName "Global-ERP LAN (Docker frontend)" -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName "Global-ERP LAN (Docker frontend)" -Direction Inbound -Protocol TCP -LocalPort 5173 -Action Allow | Out-Null
}

Write-Host "`n=== A reboot is required now for WSL2/Hyper-V to actually activate. ===" -ForegroundColor Yellow
Write-Host "After rebooting:"
Write-Host "  1. wsl --set-default-version 2"
Write-Host "  2. Open Docker Desktop (already installed) and wait for it to say 'Docker Desktop is running'"
Write-Host "  3. docker info    <- should succeed instead of hanging"
Write-Host "  4. cd D:\AI\globalerp; docker compose up -d --build"
Write-Host ""
Write-Host "Note: while Docker is running, stop the native services first so ports don't clash:"
Write-Host "  Stop-Service GlobalERP-Backend, GlobalERP-Currency, GlobalERP-Qdrant"
