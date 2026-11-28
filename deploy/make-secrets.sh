#!/bin/sh
# Writes fresh random secrets into .env.prod (created from the example if missing). Run once on the office PC.
set -e
cd "$(dirname "$0")/.."
[ -f .env.prod ] || cp deploy/.env.prod.example .env.prod
chmod 600 .env.prod
rand() { head -c 48 /dev/urandom | base64 | tr -d '/+=\n' | cut -c1-64; }
for k in POSTGRES_PASSWORD JWT_SECRET PHONE_PUNCH_KEY FIELD_KEY PUSH_KEY; do
  if grep -q "^$k=$" .env.prod; then sed -i "s|^$k=$|$k=$(rand)|" .env.prod; echo "generated $k"; fi
done
echo "Edit SITE_ADDRESS, ACME_EMAIL, CORS_ORIGINS, LAN_BIND and the mail settings in .env.prod, then start the stack."
