# Deletes every stored server build except the one that is running, so repeated publishing does not add storage cost.
# Safe to run at any time; 3-server.ps1 runs it after each publish.
#   powershell -ExecutionPolicy Bypass -File deploy\cloud\clean-images.ps1
$project = "clusterhr-663a3"; $region = "asia-south1"; $service = "clusterhr-api"
$repo = "$region-docker.pkg.dev/$project/cloud-run-source-deploy/$service"

# The build that is serving. If it cannot be read for certain, nothing is deleted.
$revision = gcloud run services describe $service --project $project --region $region --format "value(status.latestReadyRevisionName)"
$serving = (gcloud run revisions describe $revision --project $project --region $region --format "value(status.imageDigest)") -replace '^.*@', ''
if ($serving -notmatch '^sha256:[0-9a-f]{64}$') { Write-Warning "Could not read the running build; nothing deleted."; return }
$all = @(gcloud artifacts docker images list $repo --format "value(version)" 2>$null)
if ($all -notcontains $serving) { Write-Warning "The running build is not in the list; nothing deleted."; return }

$old = @($all | Where-Object { $_ -ne $serving })
foreach ($digest in $old) {
    gcloud artifacts docker images delete "$repo@$digest" --project $project --delete-tags --quiet 2>$null | Out-Null
    Write-Host "deleted old build $($digest.Substring(0, 19)): $($LASTEXITCODE -eq 0)"
}
Write-Host "Builds kept: 1 (the running one). Removed: $($old.Count)."
