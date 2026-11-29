# Makes this PC send the attendance terminal's punches to the online app, automatically.
#
# Moving to another PC: copy this whole folder (including agent.env, which holds a key - carry it privately), install
# Node.js 20 or later there, and run this script. Then remove it from the old PC:  install-agent.ps1 -Remove
param([switch]$Remove)
$ErrorActionPreference = "Stop"
$name = "ClusterHR punch agent"
$here = $PSScriptRoot

if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) {
    Stop-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName $name -Confirm:$false
}
# Stop a copy of the agent that is still running.
Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='powershell.exe'" |
    Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -match 'punchAgent\.js|run-agent\.ps1' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
if ($Remove) { Write-Host "The punch agent was removed from this PC."; return }

if (-not (Test-Path (Join-Path $here "agent.env"))) { throw "agent.env is missing. Create it with make-settings.ps1 or copy it from the old PC." }
if (-not (Get-Command node -ErrorAction SilentlyContinue) -and -not (Test-Path "D:\tools\node\node.exe")) { throw "Install Node.js 20 or later first (nodejs.org)." }

$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$here\run-agent.ps1`"" -WorkingDirectory $here
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole("Administrators")
if ($admin) {
    # Runs from the moment Windows starts, even if nobody signs in.
    Register-ScheduledTask -TaskName $name -Action $action -Settings $settings -Trigger (New-ScheduledTaskTrigger -AtStartup) -User "SYSTEM" -RunLevel Limited | Out-Null
    $when = "when Windows starts"
} else {
    $me = "$env:USERDOMAIN\$env:USERNAME"
    Register-ScheduledTask -TaskName $name -Action $action -Settings $settings -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $me) | Out-Null
    $when = "when $env:USERNAME signs in to Windows (run this script as Administrator to start it without signing in)"
}
Start-ScheduledTask -TaskName $name
Write-Host "Installed. It starts $when. Its messages are in $here\agent.log"
