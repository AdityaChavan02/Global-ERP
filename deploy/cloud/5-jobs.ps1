# Cloud Scheduler wakes the server for its jobs (a sleeping server runs no timers of its own).
. "$PSScriptRoot\common.ps1"
Require-Tool gcloud "Install the Google Cloud CLI, then run: gcloud auth login"
Need PROJECT_ID, REGION, SERVICE, JOBS_KEY

$url = gcloud run services describe $Cfg.SERVICE --project $Cfg.PROJECT_ID --region $Cfg.REGION --format "value(status.url)"
foreach ($job in @(@{ n = "clusterhr-frequent"; s = "*/10 7-21 * * *"; p = "/internal/run/frequent" }, @{ n = "clusterhr-daily"; s = "0 6 * * *"; p = "/internal/run/daily" })) {
    $exists = gcloud scheduler jobs list --project $Cfg.PROJECT_ID --location $Cfg.REGION --filter "name~$($job.n)" --format "value(name)"
    $verb = if ($exists) { "update" } else { "create" }
    $headerFlag = if ($exists) { "--update-headers" } else { "--headers" }
    Invoke-Checked {
        gcloud scheduler jobs $verb http $job.n --project $Cfg.PROJECT_ID --location $Cfg.REGION --schedule $job.s --time-zone "Asia/Kolkata" --attempt-deadline 300s `
            --uri "$url$($job.p)" --http-method POST $headerFlag "x-jobs-key=$($Cfg.JOBS_KEY)" | Out-Null
    }
    Write-Host "$($job.n): $($job.s)"
}
