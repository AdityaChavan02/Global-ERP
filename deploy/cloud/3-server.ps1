# Builds the server in Google Cloud (nothing is built on this PC) and runs it on Cloud Run in Mumbai.
. "$PSScriptRoot\common.ps1"
Require-Tool gcloud "Install the Google Cloud CLI, then run: gcloud auth login"
Need PROJECT_ID, REGION, SERVICE, BUCKET, SITE_URL

$site = $Cfg.SITE_URL.TrimEnd("/")
$alt = "https://$($Cfg.PROJECT_ID).firebaseapp.com"
$mfa = if ($Cfg.MFA_REQUIRED) { $Cfg.MFA_REQUIRED } else { "true" }
# '^;^' lets the origin list contain a comma.
$vars = "^;^NODE_ENV=production;TZ=Asia/Kolkata;SINGLE_COOKIE=true;DISABLE_DEVICE_POLLER=true;APP_LEVEL_AUTHORIZATION=true;TRUST_PROXY_HOPS=2;MFA_REQUIRED=$mfa;CORS_ORIGINS=$site,$alt;CLIENT_URL=$site;MAIL_FROM=$($Cfg.MAIL_FROM);MAIL_ALLOWED_DOMAIN=$($Cfg.MAIL_ALLOWED_DOMAIN)"
$secrets = "DATABASE_URL", "DIRECT_URL", "JWT_SECRET", "PHONE_PUNCH_KEY", "FIELD_KEY", "PUSH_KEY", "ESSL_ADMS_KEY", "JOBS_KEY"
if ($Cfg.RESEND_API_KEY) { $secrets += "RESEND_API_KEY" }
$secretList = ($secrets | ForEach-Object { "$_=$($_):latest" }) -join ","

Invoke-Checked {
    gcloud run deploy $Cfg.SERVICE --project $Cfg.PROJECT_ID --region $Cfg.REGION --source (Join-Path $Root "rag_backend") `
        --allow-unauthenticated --execution-environment gen2 --max-instances 1 --min-instances 0 --cpu 1 --memory 1Gi --timeout 60 `
        --set-env-vars $vars --set-secrets $secretList `
        --add-volume "name=files,type=cloud-storage,bucket=$($Cfg.BUCKET),mount-options=uid=1000;gid=1000" `
        --add-volume-mount "volume=files,mount-path=/app/uploads/storage"
}
$url = gcloud run services describe $Cfg.SERVICE --project $Cfg.PROJECT_ID --region $Cfg.REGION --format "value(status.url)"
Write-Host "Server: $url"
try { Write-Host "Health: $((Invoke-RestMethod "$url/api/health" -TimeoutSec 60).status)" } catch { Write-Warning "Health check failed. Look at the Cloud Run logs." }
