#!/bin/sh
# Nightly encrypted backup of the database and uploaded documents. Run from cron. Keep a copy off the PC (in India) too.
#   BACKUP_DIR (default ./backups)   BACKUP_PASSFILE (a file holding the encryption passphrase, mode 600)   KEEP_DAYS (default 30)
set -e
cd "$(dirname "$0")/.."
. ./.env.prod
DIR="${BACKUP_DIR:-./backups}"; mkdir -p "$DIR"; chmod 700 "$DIR"
STAMP=$(date +%Y%m%d-%H%M%S)
[ -f "${BACKUP_PASSFILE:-}" ] || { echo "Set BACKUP_PASSFILE to a file holding the passphrase" >&2; exit 1; }
docker compose -f deploy/docker-compose.prod.yml --env-file .env.prod exec -T postgres pg_dump -U postgres -d global_erp \
  | gzip | openssl enc -aes-256-cbc -pbkdf2 -salt -pass file:"$BACKUP_PASSFILE" -out "$DIR/db-$STAMP.sql.gz.enc"
tar -C "${DATA_DIR:-./data}" -czf - storage 2>/dev/null | openssl enc -aes-256-cbc -pbkdf2 -salt -pass file:"$BACKUP_PASSFILE" -out "$DIR/files-$STAMP.tar.gz.enc"
find "$DIR" -type f -mtime +"${KEEP_DAYS:-30}" -delete
echo "backup written: $DIR/db-$STAMP.sql.gz.enc"
# Restore test (do this once, and after any change):
#   openssl enc -d -aes-256-cbc -pbkdf2 -pass file:$BACKUP_PASSFILE -in db-XXXX.sql.gz.enc | gunzip | psql ...
