#!/usr/bin/env bash
# Proves a backup can be restored: loads it into a throwaway database, compares row counts with the live one, then
# removes the throwaway. The live database is only read.
#   bash scripts/restore-test.sh backups/2026-11-28/db-just-before-switch-on.sql.gz
set -euo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/.."
FILE=${1:?give the backup file}
PG=globalerp-postgres-1
DB=global_erp_restoretest

drop() { docker exec $PG psql -U postgres -d postgres -qc "drop database if exists $DB with (force)" >/dev/null 2>&1 || true; }
trap drop EXIT
drop
start=$(date +%s)
docker exec $PG psql -U postgres -d postgres -qc "create database $DB"
docker exec -i $PG psql -U postgres -d $DB -q < scripts/postgres/init/01-extensions.sql >/dev/null 2>&1 || true
gunzip -c "$FILE" | docker exec -i $PG psql -U postgres -d $DB -q >/dev/null 2>backups/restore-errors.log || true
echo "restore took $(( $(date +%s) - start )) seconds; error lines: $(grep -c '^ERROR' backups/restore-errors.log || true)"

fail=0
for t in '"Employee"' '"User"' audit_logs hr_biometric_punches '"LeaveApplication"' '"Reimbursement"'; do
  live=$(docker exec $PG psql -U postgres -d global_erp -Atc "select count(*) from $t" 2>/dev/null || echo "-")
  back=$(docker exec $PG psql -U postgres -d $DB -Atc "select count(*) from $t" 2>/dev/null || echo "-")
  [ "$live" = "-" ] && continue
  printf '%-26s live %-9s restored %s\n' "$t" "$live" "$back"
  [ "$back" = "-" ] && fail=1
  [ "$back" = "0" ] && [ "$live" != "0" ] && fail=1
done
[ $fail = 0 ] && echo "RESTORE OK (counts can differ by what changed since the backup)" || { echo "RESTORE FAILED"; exit 1; }
