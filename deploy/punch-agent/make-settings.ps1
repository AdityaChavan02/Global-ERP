# Writes agent.env from the project's cloud settings (run on the PC that deployed the app). Prints no secrets.
param(
    [string]$DeviceIp = "192.168.1.201",
    [int]$DevicePort = 4370,
    [Parameter(Mandatory = $true)][string]$DeviceSerial,
    [int]$CommKey = 0
)
$ErrorActionPreference = "Stop"
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$cfg = @{}
foreach ($line in Get-Content (Join-Path $root ".env.cloud")) { if ($line -match '^\s*([A-Z_]+)\s*=\s*(.*?)\s*$') { $cfg[$matches[1]] = $matches[2].Trim('"') } }
if (-not $cfg.ESSL_ADMS_KEY) { throw "ESSL_ADMS_KEY is not in .env.cloud. Run deploy\cloud\1-secrets.ps1 first." }
$url = gcloud run services describe $cfg.SERVICE --project $cfg.PROJECT_ID --region $cfg.REGION --format "value(status.url)"
if (-not $url) { throw "The server is not deployed yet." }
$today = (Get-Date).Date.ToString("yyyy-MM-dd") + "T00:00:00+05:30"
@(
    "DEVICE_IP=$DeviceIp"
    "DEVICE_PORT=$DevicePort"
    "DEVICE_COMM_KEY=$CommKey"
    "DEVICE_SERIAL=$DeviceSerial"
    "API_URL=$url"
    "ESSL_ADMS_KEY=$($cfg.ESSL_ADMS_KEY)"
    "INTERVAL_SEC=60"
    "STATE_FILE=agent.state.json"
    "START_FROM=$today"
) | Set-Content -LiteralPath (Join-Path $PSScriptRoot "agent.env") -Encoding ascii
Write-Host "agent.env written for terminal $DeviceSerial -> $url"
