# Builds the server in Google Cloud (nothing is built on this PC) and runs it on Cloud Run in Mumbai.
. "$PSScriptRoot\common.ps1"
Require-Tool gcloud "Install the Google Cloud CLI, then run: gcloud auth login"
Need PROJECT_ID, REGION, SERVICE, BUCKET, SITE_URL

$site = $Cfg.SITE_URL.TrimEnd("/")
$mfa = if ($Cfg.MFA_REQUIRED) { $Cfg.MFA_REQUIRED } else { "true" }
# Every address the website is reached at; EXTRA_ORIGINS holds custom domains, separated by commas.
$origins = (@($site, "https://$($Cfg.PROJECT_ID).web.app", "https://$($Cfg.PROJECT_ID).firebaseapp.com") + "$($Cfg.EXTRA_ORIGINS)".Split(",") |
    ForEach-Object { $_.Trim().TrimEnd("/") } | Where-Object { $_ } | Select-Object -Unique) -join ","

# Ordinary settings (nothing secret) go in a small file, so no shell can mangle them.
$vars = [ordered]@{
    NODE_ENV = "production"; TZ = "Asia/Kolkata"; SINGLE_COOKIE = "true"; DISABLE_DEVICE_POLLER = "true"
    APP_LEVEL_AUTHORIZATION = "true"; TRUST_PROXY_HOPS = "2"; MFA_REQUIRED = $mfa
    CORS_ORIGINS = $origins; CLIENT_URL = $site
    MAIL_FROM = "$($Cfg.MAIL_FROM)"; MAIL_ALLOWED_DOMAIN = "$($Cfg.MAIL_ALLOWED_DOMAIN)"
    LOGIN_ONLY_DOMAINS = "$($Cfg.LOGIN_ONLY_DOMAINS)"; PIN_ONLY = "true"
    MAPS_BROWSER_KEY = "$($Cfg.MAPS_BROWSER_KEY)"
}
$varsFile = Join-Path $Root "backups\cloud-vars.yaml"
New-Item -ItemType Directory -Force (Split-Path $varsFile) | Out-Null
[IO.File]::WriteAllLines($varsFile, ($vars.GetEnumerator() | ForEach-Object { "$($_.Key): '$($_.Value)'" }))

# ESSL_ADMS_KEY is the key set on the attendance terminal; leaving it out makes the server ignore every punch.
$secrets = "DATABASE_URL", "JWT_SECRET", "PHONE_PUNCH_KEY", "FIELD_KEY", "SERVICE_KEYS", "ESSL_ADMS_KEY"
if ($Cfg.RESEND_API_KEY) { $secrets += "RESEND_API_KEY" }
# DIRECT_URL is only used by tools run from a PC; the running server gets the ordinary address under that name.
$secretList = (@($secrets | ForEach-Object { "$_=$($_):latest" }) + "DIRECT_URL=DATABASE_URL:latest") -join ","

# The file store is mounted once and stays on the service; adding it again fails on some gcloud versions.
$hasVolume = (gcloud run services describe $Cfg.SERVICE --project $Cfg.PROJECT_ID --region $Cfg.REGION --format "value(spec.template.spec.volumes[0].name)" 2>$null) -eq "files"
$volume = if ($hasVolume) { @() } else { @("--add-volume", "name=files,type=cloud-storage,bucket=$($Cfg.BUCKET),mount-options=uid=1000;gid=1000", "--add-volume-mount", "volume=files,mount-path=/app/uploads/storage") }
Invoke-Checked {
    gcloud run deploy $Cfg.SERVICE --project $Cfg.PROJECT_ID --region $Cfg.REGION --source (Join-Path $Root "rag_backend") --quiet `
        --allow-unauthenticated --execution-environment gen2 --max-instances 1 --min-instances 0 --cpu 1 --memory 1Gi --timeout 300 `
        --env-vars-file $varsFile --set-secrets $secretList @volume
}
$url = gcloud run services describe $Cfg.SERVICE --project $Cfg.PROJECT_ID --region $Cfg.REGION --format "value(status.url)"
Write-Host "Server: $url"
try {
    Write-Host "Health: $((Invoke-RestMethod "$url/api/health" -TimeoutSec 60).status)"
    # Only after the new server answers: older builds are removed so publishing often does not add storage cost.
    & "$PSScriptRoot\clean-images.ps1"
} catch { Write-Warning "Health check failed. Look at the Cloud Run logs. Older builds were kept." }
