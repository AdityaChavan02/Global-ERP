# Copies the whole AI folder (code, settings, keys, database files) to a drive, and the continuation prompt beside it.
#   powershell -ExecutionPolicy Bypass -File D:\AI\globalerp\deploy\copy-to-drive.ps1            (drive F)
#   ... -Drive G
# The local copy of the app is stopped for a few minutes so the database files copy cleanly. The online app is not affected.
param([string]$Drive = "F")
$target = "${Drive}:\"
if (-not (Test-Path $target)) { Write-Host "Drive $Drive is not connected. Plug it in and run this again."; exit 1 }

$running = @(docker ps --format "{{.Names}}" | Where-Object { $_ -like "globalerp-*" })
try {
    if ($running.Count) { docker stop $running | Out-Null; Write-Host "Local app stopped for the copy." }
    robocopy "D:\AI" "${Drive}:\AI" /E /COPY:DAT /DCOPY:DAT /R:2 /W:3 /NFL /NDL /NP /XJ
    $code = $LASTEXITCODE
} finally {
    if ($running.Count) { docker start $running | Out-Null; Write-Host "Local app started again." }
}
if ($code -ge 8) { Write-Host "THE COPY DID NOT COMPLETE (code $code). Check the drive and run it again."; exit 1 }
Copy-Item "D:\AI\globalerp\docs\CONTINUATION-PROMPT.md" "${Drive}:\AI\CONTINUATION-PROMPT.md" -Force
Copy-Item "D:\AI\globalerp\docs\NEW-DEV-PC.md" "${Drive}:\AI\NEW-DEV-PC.md" -Force
Copy-Item "D:\AI\globalerp\handover\ACCOUNTS.md" "${Drive}:\AI\ACCOUNTS.md" -Force -ErrorAction SilentlyContinue
$memory = "$env:USERPROFILE\.claude\projects\D--AI-globalerp\memory"
if (Test-Path $memory) { robocopy $memory "${Drive}:\AI\claude-memory" /E /NFL /NDL /NJH /NJS /NP | Out-Null }
Write-Host "Done: ${Drive}:\AI. It holds salary and identity data and every key: keep the drive safe."
