# Keeps the punch agent running and writes what it says to agent.log. Started by Windows (see install-agent.ps1).
$here = $PSScriptRoot
Set-Location $here   # agent.env names its state file relative to this folder, so the folder can be moved
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = "D:\tools\node\node.exe" }
$log = Join-Path $here "agent.log"
while ($true) {
    # Keep the log small.
    if ((Test-Path -LiteralPath $log) -and (Get-Item -LiteralPath $log).Length -gt 5MB) { Move-Item -LiteralPath $log "$log.old" -Force }
    Add-Content -LiteralPath $log -Value "$(Get-Date -Format s) starting" -Encoding utf8
    & $node (Join-Path $here "punchAgent.js") (Join-Path $here "agent.env") 2>&1 | ForEach-Object { Add-Content -LiteralPath $log -Value "$_" -Encoding utf8 }
    Add-Content -LiteralPath $log -Value "$(Get-Date -Format s) stopped, starting again in a minute" -Encoding utf8
    Start-Sleep -Seconds 60
}
