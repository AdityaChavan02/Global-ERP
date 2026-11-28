# Warns before the disk fills up or when the product stops answering. Changes nothing.
#   powershell -ExecutionPolicy Bypass -File D:\AI\globalerp\scripts\windows\check-health.ps1
# To run it every hour, add it in Windows Task Scheduler yourself (Action: start powershell with the arguments above).
param([double]$MinFreeGB = 10, [string]$Url = "http://localhost:5173/api/health")
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$problems = @()
foreach ($letter in "C", "D") {
    $drive = Get-PSDrive $letter -ErrorAction SilentlyContinue
    if ($drive -and ($drive.Free / 1GB) -lt $MinFreeGB) { $problems += ("Drive {0}: only {1:N1} GB free" -f $letter, ($drive.Free / 1GB)) }
}
try { if ((Invoke-WebRequest $Url -UseBasicParsing -TimeoutSec 20).StatusCode -ne 200) { $problems += "The product is not answering properly" } }
catch { $problems += "The product is not answering: $($_.Exception.Message)" }

$log = Join-Path $root "backups\health.log"
New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null
$line = "{0}  {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm"), $(if ($problems) { $problems -join "; " } else { "ok" })
Add-Content -Path $log -Value $line -Encoding utf8
Write-Output $line
if ($problems) {
    & msg.exe * /TIME:600 "ClusterHR: $($problems -join '. ')" 2>$null
    exit 1
}
