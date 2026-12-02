#!/usr/bin/env bash
# Keeps Google storage (and its cost) small. Run once; the rules then apply by themselves. Safe to run again.
#   - build images: only the newest is kept (to go back, publish the earlier code again), older ones are deleted after a day;
#   - uploaded source code from each publish: deleted after 7 days.
# Run from the project folder:  bash deploy/cloud/6-storage-rules.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
G=${GCLOUD:-/d/tools/google-cloud-sdk/bin/gcloud.cmd}
P=clusterhr-663a3
R=asia-south1
"$G" artifacts repositories set-cleanup-policies cloud-run-source-deploy --project $P --location $R --policy=deploy/cloud/cleanup-policy.json --no-dry-run < /dev/null
echo '{"rule":[{"action":{"type":"Delete"},"condition":{"age":7}}]}' > deploy/cloud/.lifecycle.json
"$G" storage buckets update "gs://run-sources-$P-$R" --lifecycle-file=deploy/cloud/.lifecycle.json --project $P < /dev/null
rm -f deploy/cloud/.lifecycle.json
echo "Storage rules are in place."
