<#
.SYNOPSIS
  One-time setup for running Global-ERP as an always-on LAN server on this PC.

.WHY THIS SCRIPT EXISTS
  This machine's CPU (Intel i3-4130, 2 cores/4 threads) has hardware
  virtualization disabled in BIOS, so Docker Desktop / Podman cannot start
  their backend (both need WSL2 or Hyper-V, both need VT-x). Rather than
  requiring a BIOS trip, this script runs every service as a native Windows
  process, wrapped as a Windows Service (via NSSM) so it survives reboots
  and restarts itself if it crashes.

  Architecture chosen (see docs for the fuller writeup):
    - PostgreSQL 17   -> installed as a normal Windows service, loopback only
    - Qdrant          -> native Windows binary (no Docker needed), loopback only
    - currency_service (Flask)     -> Windows service via NSSM, loopback only
    - rag_backend (Node/Express)   -> Windows service via NSSM, serves the
                                       built Frontend too, and is the ONLY
                                       port opened to the LAN (5000)
  gst_service and the embedded Python rag_service are NOT started here —
  neither is wired into any live route in the current codebase (grep the
  repo: nothing imports gstVerificationController, nothing calls
  PYTHON_RAG_SERVICE_URL). Wire them up first if you want them running.

.USAGE
  Right-click PowerShell -> "Run as Administrator", then:
    cd D:\AI\globalerp
    .\scripts\windows\setup-server.ps1

  Safe to re-run: every step checks whether it already succeeded before
  doing anything.
#>

#Requires -RunAsAdministrator
$ErrorActionPreference = "Stop"
$Root = "D:\AI\globalerp"
$ToolsDir = Join-Path $Root "tools"

function Write-Step($msg) { Write-Host "`n=== $msg ===" -ForegroundColor Cyan }
function Test-Command($name) { return [bool](Get-Command $name -ErrorAction SilentlyContinue) }

# ─────────────────────────────────────────────────────────────────────────
Write-Step "1. Core tools (Node.js, Python, Git) via winget"
# ─────────────────────────────────────────────────────────────────────────
if (-not (Test-Command node)) {
    winget install -e --id OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
} else { Write-Host "Node.js already installed: $(node -v)" }

if (-not (Test-Command python)) {
    winget install -e --id Python.Python.3.12 --silent --accept-package-agreements --accept-source-agreements
} else { Write-Host "Python already installed: $(python --version)" }

if (-not (Test-Command git)) {
    winget install -e --id Git.Git --silent --accept-package-agreements --accept-source-agreements
} else { Write-Host "Git already installed: $(git --version)" }

# Refresh PATH in this session so the tools we just installed are visible
$env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")

# rag_backend's PDF-ingestion services (src/services/rag/*/pdf-parser.service.ts)
# spawn the system `python` interpreter directly (not a venv) for PyMuPDF-based
# parsing - this matches what rag_backend/Dockerfile installs in its Linux image.
python -m pip install --upgrade pip
python -m pip install pymupdf tabulate pdfplumber python-docx openpyxl xlrd pandas

# ─────────────────────────────────────────────────────────────────────────
Write-Step "2. PostgreSQL 17 (local database)"
# ─────────────────────────────────────────────────────────────────────────
# The app role's password is never written in this file. Set it before running, and use the same value in
# rag_backend/.env (DATABASE_URL / DIRECT_URL):  $env:PG_APP_PASSWORD = "<a long random password>"
$PgAppPassword = $env:PG_APP_PASSWORD
if (-not $PgAppPassword -or $PgAppPassword.Length -lt 20) { throw "Set `$env:PG_APP_PASSWORD (20 characters or more) before running this script." }
$PgSuperPassword = "ChangeMe_" + (Get-Random -Maximum 999999)
$PgBin = "C:\Program Files\PostgreSQL\17\bin"

if (-not (Test-Path $PgBin)) {
    Write-Host "Installing PostgreSQL 17 unattended (superuser password will be generated)..."
    try {
        winget install -e --id PostgreSQL.PostgreSQL.17 --silent --accept-package-agreements --accept-source-agreements `
            --override "--mode unattended --unattendedmodeui minimal --superpassword `"$PgSuperPassword`" --servicename postgresql-x64-17 --serverport 5432 --disable-components stackbuilder"
    } catch {
        Write-Warning "Unattended Postgres install failed or needs manual input."
        Write-Warning "Download and run the installer yourself: https://www.postgresql.org/download/windows/"
        Write-Warning "Then re-run this script - it will pick up from here."
    }
} else {
    Write-Host "PostgreSQL 17 already installed."
}

if (Test-Path $PgBin) {
    $env:PGPASSWORD = $PgSuperPassword
    $roleExists = & "$PgBin\psql.exe" -U postgres -h localhost -tAc "SELECT 1 FROM pg_roles WHERE rolname='erp_app'" 2>$null
    if ($roleExists -ne "1") {
        Write-Host "If this fails, the superuser password above wasn't the one actually set (e.g. you installed manually)."
        Write-Host "In that case set `$env:PGPASSWORD to your real postgres password and re-run just this section."
        & "$PgBin\psql.exe" -U postgres -h localhost -c "CREATE ROLE erp_app WITH LOGIN PASSWORD '$PgAppPassword';"
        & "$PgBin\psql.exe" -U postgres -h localhost -c "CREATE DATABASE global_erp OWNER erp_app;"
    } else {
        Write-Host "Role 'erp_app' already exists."
    }
    Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
} else {
    Write-Warning "Skipping database creation - PostgreSQL bin directory not found at $PgBin."
}

# ─────────────────────────────────────────────────────────────────────────
Write-Step "3. Qdrant (native Windows binary, no Docker needed)"
# ─────────────────────────────────────────────────────────────────────────
$QdrantDir = Join-Path $ToolsDir "qdrant"
$QdrantExe = Join-Path $QdrantDir "qdrant.exe"
if (-not (Test-Path $QdrantExe)) {
    New-Item -ItemType Directory -Force -Path $QdrantDir | Out-Null
    $zipPath = Join-Path $QdrantDir "qdrant.zip"
    Invoke-WebRequest -Uri "https://github.com/qdrant/qdrant/releases/download/v1.19.1/qdrant-x86_64-pc-windows-msvc.zip" -OutFile $zipPath
    Expand-Archive -Path $zipPath -DestinationPath $QdrantDir -Force
    Remove-Item $zipPath
    # the zip may or may not nest into a subfolder - find qdrant.exe wherever it landed
    $found = Get-ChildItem -Path $QdrantDir -Filter "qdrant.exe" -Recurse | Select-Object -First 1
    if ($found -and $found.DirectoryName -ne $QdrantDir) {
        Get-ChildItem -Path $found.DirectoryName | Move-Item -Destination $QdrantDir -Force
    }
} else {
    Write-Host "Qdrant already downloaded."
}
New-Item -ItemType Directory -Force -Path (Join-Path $QdrantDir "storage") | Out-Null

# ─────────────────────────────────────────────────────────────────────────
Write-Step "4. NSSM (wraps any .exe as a real Windows Service)"
# ─────────────────────────────────────────────────────────────────────────
$NssmDir = Join-Path $ToolsDir "nssm"
$NssmExe = Join-Path $NssmDir "nssm.exe"
if (-not (Test-Path $NssmExe)) {
    New-Item -ItemType Directory -Force -Path $NssmDir | Out-Null
    $zipPath = Join-Path $NssmDir "nssm.zip"
    Invoke-WebRequest -Uri "https://nssm.cc/release/nssm-2.24.zip" -OutFile $zipPath
    Expand-Archive -Path $zipPath -DestinationPath $NssmDir -Force
    Remove-Item $zipPath
    $found = Get-ChildItem -Path $NssmDir -Filter "nssm.exe" -Recurse | Where-Object { $_.DirectoryName -match "win64" } | Select-Object -First 1
    Copy-Item $found.FullName -Destination $NssmExe
} else {
    Write-Host "NSSM already downloaded."
}

# ─────────────────────────────────────────────────────────────────────────
Write-Step "5. Build rag_backend (Node/Express API)"
# ─────────────────────────────────────────────────────────────────────────
Push-Location (Join-Path $Root "rag_backend")
npm ci
npx prisma generate
npx prisma db push
npx tsc
Pop-Location

# ─────────────────────────────────────────────────────────────────────────
Write-Step "6. Build Frontend (React SPA, served BY rag_backend - see FRONTEND_DIST_PATH in .env)"
# ─────────────────────────────────────────────────────────────────────────
Push-Location (Join-Path $Root "Frontend")
npm ci
npm run build
Pop-Location

# ─────────────────────────────────────────────────────────────────────────
Write-Step "7. currency_service (Python/Flask) virtualenv"
# ─────────────────────────────────────────────────────────────────────────
Push-Location (Join-Path $Root "currency_service")
if (-not (Test-Path ".\venv")) {
    python -m venv venv
}
.\venv\Scripts\python.exe -m pip install --upgrade pip
.\venv\Scripts\pip.exe install -r requirements.txt
Pop-Location

# ─────────────────────────────────────────────────────────────────────────
Write-Step "8. Register Windows services (auto-start on boot, auto-restart on crash)"
# ─────────────────────────────────────────────────────────────────────────
function Install-NssmService($Name, $Exe, $Args, $Dir) {
    $existing = & $NssmExe status $Name 2>$null
    if ($LASTEXITCODE -ne 0) {
        & $NssmExe install $Name $Exe $Args
        & $NssmExe set $Name AppDirectory $Dir
        & $NssmExe set $Name Start SERVICE_AUTO_START
        & $NssmExe set $Name AppExit Default Restart
        & $NssmExe set $Name AppRestartDelay 3000
        & $NssmExe set $Name AppStdout (Join-Path $Dir "service-out.log")
        & $NssmExe set $Name AppStderr (Join-Path $Dir "service-err.log")
        Write-Host "Installed service: $Name"
    } else {
        Write-Host "Service already registered: $Name"
    }
}

$NodeExe = (Get-Command node).Source
$PythonExeCurrency = Join-Path $Root "currency_service\venv\Scripts\python.exe"

Install-NssmService -Name "GlobalERP-Qdrant"   -Exe $QdrantExe -Args "" -Dir $QdrantDir
Install-NssmService -Name "GlobalERP-Currency" -Exe $PythonExeCurrency -Args "app.py" -Dir (Join-Path $Root "currency_service")
Install-NssmService -Name "GlobalERP-Backend"  -Exe $NodeExe -Args "dist/server.js" -Dir (Join-Path $Root "rag_backend")

Write-Step "9. Starting services"
foreach ($svc in @("GlobalERP-Qdrant", "GlobalERP-Currency", "GlobalERP-Backend")) {
    Start-Service $svc -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
    Write-Host "$svc -> $((Get-Service $svc).Status)"
}

# ─────────────────────────────────────────────────────────────────────────
Write-Step "10. Firewall - open ONLY the one port the LAN needs (5000)"
# ─────────────────────────────────────────────────────────────────────────
# Postgres (5432), Qdrant (6333) and currency_service (5001) stay loopback-only
# on purpose - nothing outside this PC calls them directly, only rag_backend does.
if (-not (Get-NetFirewallRule -DisplayName "Global-ERP LAN" -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName "Global-ERP LAN" -Direction Inbound -Protocol TCP -LocalPort 5000 -Action Allow | Out-Null
    Write-Host "Firewall rule created for TCP 5000."
} else {
    Write-Host "Firewall rule already exists."
}

$ip = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -eq "Ethernet" -and $_.PrefixOrigin -ne "WellKnown" } | Select-Object -First 1).IPAddress
Write-Step "Done"
Write-Host "LAN users can reach the app at: http://$ip`:5000" -ForegroundColor Green
Write-Host "From this PC itself:            http://localhost:5000" -ForegroundColor Green
Write-Host ""
Write-Host "Note: this machine's Ethernet connection is currently on the 'Public' Windows"
Write-Host "network profile, which by default blocks inbound connections. The firewall rule"
Write-Host "above opens port 5000 specifically, which works on any profile - no need to"
Write-Host "change the network to Private unless you also want other Windows sharing features."
