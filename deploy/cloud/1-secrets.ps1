# Turns on the Google services needed and puts every secret into Secret Manager. Prints names, never values.
#   -ReuseLocalFieldKey : needed if this PC's data is copied to the cloud, so the encrypted values can still be read.
param([switch]$ReuseLocalFieldKey)
. "$PSScriptRoot\common.ps1"
Require-Tool gcloud "Install the Google Cloud CLI, then run: gcloud auth login"
Need PROJECT_ID, REGION, DATABASE_URL, DIRECT_URL

function New-Random([int]$Bytes = 48) {
    $b = New-Object byte[] $Bytes
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
    -join ($b | ForEach-Object { $_.ToString("x2") })
}
if ($ReuseLocalFieldKey -and -not $Cfg.FIELD_KEY) {
    $line = Get-Content (Join-Path $Root ".env") | Where-Object { $_ -match '^FIELD_KEY=' } | Select-Object -First 1
    if (-not $line) { throw "No FIELD_KEY in the local .env" }
    $Cfg.FIELD_KEY = $line.Substring(10).Trim('"')
    Add-Content $EnvFile "FIELD_KEY=$($Cfg.FIELD_KEY)"
}
foreach ($name in "JWT_SECRET", "PHONE_PUNCH_KEY", "FIELD_KEY", "PUSH_KEY", "ESSL_ADMS_KEY", "JOBS_KEY") {
    if (-not $Cfg[$name]) { $Cfg[$name] = New-Random; Add-Content $EnvFile "$name=$($Cfg[$name])"; Write-Host "made $name" }
}

Invoke-Checked { gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com cloudscheduler.googleapis.com --project $Cfg.PROJECT_ID }
$number = gcloud projects describe $Cfg.PROJECT_ID --format "value(projectNumber)"
$runner = "$number-compute@developer.gserviceaccount.com"

# Six entries at most, which Google keeps free: three minor keys share one, and the server needs no separate direct
# database address (3-server.ps1 gives it the ordinary one).
$Cfg.SERVICE_KEYS = @{ PUSH_KEY = $Cfg.PUSH_KEY; ESSL_ADMS_KEY = $Cfg.ESSL_ADMS_KEY; JOBS_KEY = $Cfg.JOBS_KEY; MAPS_SERVER_KEY = $Cfg.MAPS_SERVER_KEY } | ConvertTo-Json -Compress
$names = "DATABASE_URL", "JWT_SECRET", "PHONE_PUNCH_KEY", "FIELD_KEY", "SERVICE_KEYS"
if ($Cfg.RESEND_API_KEY) { $names += "RESEND_API_KEY" }
$temp = Join-Path $Root "backups\scratch-secret.tmp"
New-Item -ItemType Directory -Force (Split-Path $temp) | Out-Null
try {
    foreach ($name in $names) {
        [IO.File]::WriteAllText($temp, $Cfg[$name])
        $exists = gcloud secrets list --project $Cfg.PROJECT_ID --filter "name~/$name`$" --format "value(name)"
        if (-not $exists) { Invoke-Checked { gcloud secrets create $name --project $Cfg.PROJECT_ID --replication-policy user-managed --locations $Cfg.REGION } }
        Invoke-Checked { gcloud secrets versions add $name --project $Cfg.PROJECT_ID --data-file $temp }
        Invoke-Checked { gcloud secrets add-iam-policy-binding $name --project $Cfg.PROJECT_ID --member "serviceAccount:$runner" --role roles/secretmanager.secretAccessor --quiet | Out-Null }
        Write-Host "stored $name"
    }
    Invoke-Checked { gcloud storage buckets add-iam-policy-binding "gs://$($Cfg.BUCKET)" --member "serviceAccount:$runner" --role roles/storage.objectAdmin | Out-Null }
    Invoke-Checked { gcloud storage buckets update "gs://$($Cfg.BUCKET)" --public-access-prevention }
}
finally { if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Force } }
Write-Host "Done. Keep a private copy of FIELD_KEY from .env.cloud: without it encrypted data cannot be read."
