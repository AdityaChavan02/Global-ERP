#!/usr/bin/env bash
# Creates the database in Supabase from this PC's database. Run from the project folder:
#   bash deploy/cloud/2-database.sh structure          tables only, no data
#   bash deploy/cloud/2-database.sh with-data          tables and this PC's data (REAL personal data: only with the
#                                                      owner's explicit yes and company approval)
# The old attendance-fold audit rows are left out (they would fill the free tier). Nothing on this PC is changed.
set -euo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."
MODE=${1:?say: structure  or  with-data}
[ "$MODE" = structure ] || [ "$MODE" = with-data ] || { echo "say: structure  or  with-data"; exit 2; }
PG=globalerp-postgres-1
URL=$(grep '^DIRECT_URL=' .env.cloud | cut -d= -f2- | tr -d '\r"')
[ -n "$URL" ] || { echo "DIRECT_URL is empty in .env.cloud"; exit 1; }
export TARGET="$URL"
remote() { docker exec -i -e TARGET $PG sh -c 'psql "$TARGET" -v ON_ERROR_STOP=0 -q'; }
ask()    { docker exec -i -e TARGET $PG sh -c 'psql "$TARGET" -Atc "$0"' "$1"; }

[ "$(ask "select count(*) from information_schema.tables where table_schema='public' and table_name='Employee'")" = 0 ] \
  || { echo "The Supabase database already has the tables. Nothing was changed."; exit 1; }

echo "1/4 extensions"
echo 'create extension if not exists vector; create extension if not exists pg_trgm;' | remote

echo "2/4 tables"
docker exec $PG pg_dump -U postgres -d global_erp --schema=public --schema-only --no-owner --no-privileges | remote 2> backups/cloud-schema.log || true
echo "    errors: $(grep -c '^ERROR' backups/cloud-schema.log || true) (see backups/cloud-schema.log)"

if [ "$MODE" = with-data ]; then
  echo "3/4 data"
  docker exec $PG pg_dump -U postgres -d global_erp --schema=public --data-only --no-owner --disable-triggers --exclude-table-data=audit_logs | remote 2> backups/cloud-data.log || true
  docker exec $PG psql -U postgres -d global_erp -c "\copy (select * from audit_logs where action not like 'Attendance folded%') to stdout" \
    | docker exec -i -e TARGET $PG sh -c 'psql "$TARGET" -q -c "\copy audit_logs from stdin"'
  echo "    errors: $(grep -c '^ERROR' backups/cloud-data.log || true) (see backups/cloud-data.log)"
else
  echo "3/4 data: left out"
fi

echo "4/4 lock the public web API out of every table"
remote < rag_backend/prisma/migrations/20261210000000_rls_everywhere/migration.sql 2>/dev/null || true
echo "tables: $(ask "select count(*) from pg_tables where schemaname='public'")   without row security: $(ask "select count(*) from pg_tables where schemaname='public' and not rowsecurity")"
echo "employees: $(ask 'select count(*) from "Employee"')   logins: $(ask 'select count(*) from "User"')"
echo "Now in Supabase: Project Settings > Data API > turn it OFF."
