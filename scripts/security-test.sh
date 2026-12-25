#!/usr/bin/env bash
# Runs the attack tests against a throwaway copy of the server: an empty copy of the database structure, made-up people,
# its own keys, no volumes. Real data is never touched. Everything it creates is removed afterwards.
#   bash scripts/security-test.sh
set -euo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/.."

DB=global_erp_sectest
NAME=clusterhr-sectest
# Test this folder's own containers: another copy on the same PC may run under a different Compose project name.
PROJECT=$(sed -n 's/^COMPOSE_PROJECT_NAME=//p' .env | tr -d '\r"')
PROJECT=${PROJECT:-globalerp}
PG=${PG:-$PROJECT-postgres-1}
IMAGE=${IMAGE:-$PROJECT-rag-backend:latest}
NET=$(docker inspect $PG --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}{{end}}')
PGPASS=$(grep '^POSTGRES_PASSWORD=' .env | cut -d= -f2- | tr -d '\r"')

cleanup() {
  docker rm -f $NAME >/dev/null 2>&1 || true
  docker exec $PG psql -U postgres -d postgres -qc "drop database if exists $DB with (force)" >/dev/null 2>&1 || true
}
trap cleanup EXIT
cleanup

echo "1/3 copying the database structure (no data)"
docker exec $PG psql -U postgres -d postgres -qc "create database $DB"
docker exec $PG sh -c "pg_dump -U postgres -d global_erp --schema-only --schema=public --no-owner | psql -q -U postgres -d $DB >/dev/null 2>&1" || true
docker exec -i $PG psql -U postgres -d $DB -q < scripts/postgres/init/01-extensions.sql >/dev/null 2>&1 || true

# Newer database changes the live structure may not have yet. Each is safe to repeat.
for m in 20261206000000_mfa 20261210000000_rls_everywhere 20261211000000_session_safety 20261212000000_statement_timeout 20261213000000_access_expiry 20261214000000_pin_and_punch_proof 20261215000000_mobile_pin_signin 20261216000000_unpaid_leave 20261216000100_advance_repayments 20261217000000_assets 20261218000000_claim_senior_approver 20261219000000_phone_presence 20261220000000_phone_attempts 20261221000000_asset_parts 20261222000000_training_plan_review_targets 20261223000000_document_verification 20261224000000_extra_reporting_managers 20261225000000_asset_incharge 20261226000000_invoice_read_examples 20270101000000_device_commands 20270102000000_device_commands_more 20270103000000_payslip_reviews 20270104000000_regularisation_undo 20261214000000_regularisation_clear_times 20270105000000_advance_instalments 20270106000000_role_filled_at 20270107000000_tally_agents 20270108000000_tally_records 20270109000000_tally_outbox 20270110000000_erp_w0_foundation 20270111000000_erp_w1_ledgers 20270112000000_emi_features_choices 20270113000000_dsi 20270114000000_dsi_edit_photos 20270115000000_mgmt_tasks_gratuity 20270116000000_mgmt_tasks_meta 20270117000000_dsi_category 20270118000000_task_status_subtasks 20270119000000_salary_ledger 20270120000000_advance_show_on_payslip 20270121000000_student_register 20270122000000_skill_rating_history 20270123000000_hr_forms 20270124000000_requisition_head_remarks 20270125000000_employment_types; do
  docker exec -i $PG psql -U postgres -d $DB -q -v ON_ERROR_STOP=1 < rag_backend/prisma/migrations/$m/migration.sql 2>&1 | grep -v NOTICE || true
done

echo "2/3 starting a separate copy of the server"
docker run -d --name $NAME --network "$NET" \
  -e DATABASE_URL="postgresql://postgres:$PGPASS@postgres:5432/$DB" -e DIRECT_URL="postgresql://postgres:$PGPASS@postgres:5432/$DB" \
  -e JWT_SECRET="$(openssl rand -hex 48)" -e FIELD_KEY="$(openssl rand -hex 48)" -e NODE_ENV=development -e TZ=Asia/Kolkata -e PORT=5000 \
  $IMAGE node dist/server.js >/dev/null
for i in $(seq 1 60); do
  docker exec $NAME node -e "fetch('http://localhost:5000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1 && break
  sleep 2
done

echo "3/3 running the attack tests"
docker cp rag_backend/tests/security/attack.js $NAME:/app/attack.js
docker exec $NAME node /app/attack.js || { echo "--- server errors"; docker logs $NAME 2>&1 | grep -iE -A6 "error" | tail -60; exit 1; }
