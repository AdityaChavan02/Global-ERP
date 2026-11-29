#!/usr/bin/env bash
# Creates the database in Supabase from this PC's database. Run from the project folder:
#   bash deploy/cloud/2-database.sh structure          tables only, no data
#   bash deploy/cloud/2-database.sh with-data          tables and this PC's data (REAL personal data: only with the
#                                                      owner's explicit yes)
# What the product no longer needs is simply not copied: the attendance-fold audit rows, sign-in sessions, push
# subscriptions, job locks, the switched-off chat, task and travel data, and the test employee. This PC's database
# is only read. Nothing on it is changed or deleted.
set -euo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."
MODE=${1:?say: structure  or  with-data}
[ "$MODE" = structure ] || [ "$MODE" = with-data ] || { echo "say: structure  or  with-data"; exit 2; }
PG=globalerp-postgres-1
TARGET=$(grep '^DIRECT_URL=' .env.cloud | cut -d= -f2- | tr -d '\r"')
[ -n "$TARGET" ] || { echo "DIRECT_URL is empty in .env.cloud"; exit 1; }
export TARGET
LOG=backups/cloud-load.log
: > $LOG

# Statements from stdin, run on Supabase. "strict" stops at the first error.
remote() { docker exec -i -e TARGET -e PGOPTIONS="-c statement_timeout=0" $PG sh -c 'psql "$TARGET" -q -v ON_ERROR_STOP='"${1:-1}" >>$LOG 2>&1; }
ask()    { printf '%s;\n' "$1" | docker exec -i -e TARGET $PG sh -c 'psql "$TARGET" -At'; }
dump()   { docker exec -e PGOPTIONS="-c statement_timeout=0" $PG pg_dump -U postgres -d global_erp --schema=public --no-owner --no-privileges "$@"; }
local_copy() { docker exec -e PGOPTIONS="-c statement_timeout=0" $PG psql -U postgres -d global_erp -c "$1"; }

[ "$(ask "select count(*) from information_schema.tables where table_schema='public' and table_name='Employee'")" = 0 ] \
  || { echo "The Supabase database already has the tables. Nothing was changed."; exit 1; }

echo "1/4 extensions and tables"
echo 'create extension if not exists vector; create extension if not exists pg_trgm;' | remote
dump --section=pre-data | grep -vE '^(CREATE SCHEMA public;|COMMENT ON SCHEMA public)' | remote

if [ "$MODE" = with-data ]; then
  echo "2/4 data"
  skip=()
  for t in audit_logs '"RefreshToken"' job_locks hr_push_subscriptions '"Message"' '"ChatSession"' '"Personalization"' tasks task_assignees task_comments task_activity task_checklist_items task_time_entries travel_claims; do
    skip+=(--exclude-table-data="public.$t")
  done
  dump --section=data "${skip[@]}" | remote
  local_copy "\copy (select * from audit_logs where action not like 'Attendance folded%' and coalesce(\"targetEmpno\",'') <> 'TEST-005') to stdout" \
    | docker exec -i -e TARGET $PG sh -c 'psql "$TARGET" -q -v ON_ERROR_STOP=1 -c "\copy audit_logs from stdin"' >>$LOG 2>&1
else
  echo "2/4 data: left out"
fi

echo "3/4 keys, links and indexes"
dump --section=post-data | remote 0

if [ "$MODE" = with-data ]; then
  echo "      leaving out the test employee"
  for t in hr_attendance_records hr_leave_accrual_logs hr_leave_balances hr_salary_structures hr_shift_assignments hr_notifications; do
    col=employee_id; [ $t = hr_notifications ] && col=recipient_employee_id
    echo "delete from $t where $col = 'TEST-005';" | remote 0
  done
  echo "delete from \"Employee\" where \"EMPNO\" = 'TEST-005';" | remote
  # Second-step secrets are tied to this PC's signing key, which the cloud does not share.
  echo 'update "User" set totp_enabled = false, totp_secret_enc = null, totp_recovery = ARRAY[]::text[];' | remote
fi

echo "4/4 lock the public web API out of every table"
remote 0 < rag_backend/prisma/migrations/20261210000000_rls_everywhere/migration.sql
echo "errors logged: $(grep -c 'ERROR' $LOG || true) (see $LOG)"
echo "tables: $(ask "select count(*) from pg_tables where schemaname='public'")   without row security: $(ask "select count(*) from pg_tables where schemaname='public' and not rowsecurity")"
for t in '"Employee"' '"User"' hr_attendance_records hr_biometric_punches hr_salary_structures payslips audit_logs; do
  printf '  %-24s %s\n' "$t" "$(ask "select count(*) from $t")"
done
echo "database size: $(ask "select pg_size_pretty(pg_database_size(current_database()))")"
