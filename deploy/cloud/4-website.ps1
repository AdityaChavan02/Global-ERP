# Builds the website (inside the local web container) and publishes it to Firebase Hosting.
. "$PSScriptRoot\common.ps1"
Require-Tool firebase "Install the Firebase CLI, then run: firebase login"
Need PROJECT_ID

Invoke-Checked { docker exec globalerp-frontend-1 sh -c "cd /app && rm -rf /tmp/site && npx vite build --outDir /tmp/site --emptyOutDir" }
$dist = Join-Path $Root "Frontend\dist"
if (Test-Path -LiteralPath $dist) { Remove-Item -LiteralPath $dist -Recurse -Force }
Invoke-Checked { docker cp "globalerp-frontend-1:/tmp/site" $dist }
Push-Location $Root
try { Invoke-Checked { firebase deploy --only hosting --project $Cfg.PROJECT_ID } } finally { Pop-Location }
