#!/bin/sh
# Dump the todo database and upload a gzipped SQL file to Cloud Storage.
# Auth comes from the GKE metadata server (Workload Identity). No key file.
set -eu

if [ -z "${PGHOST:-}" ] || [ -z "${PGUSER:-}" ] || [ -z "${PGDATABASE:-}" ] || [ -z "${PGPASSWORD:-}" ]; then
  echo 'Postgres connection env is incomplete (PGHOST, PGUSER, PGDATABASE, PGPASSWORD)' >&2
  exit 1
fi

if [ -z "${BACKUP_BUCKET:-}" ]; then
  echo 'BACKUP_BUCKET is not configured' >&2
  exit 1
fi

stamp=$(date -u +%Y%m%dT%H%M%SZ)
object="todo-db/todos-${stamp}.sql.gz"
plain="/tmp/todos-${stamp}.sql"
gzipped="/tmp/todos-${stamp}.sql.gz"

echo "Dumping ${PGDATABASE} from ${PGHOST}"
pg_dump --no-owner --no-privileges --file="$plain"

gzip -c "$plain" > "$gzipped"
rm -f "$plain"

email=$(curl -fsS --max-time 10 -H 'Metadata-Flavor: Google' \
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/email')
echo "Uploading as ${email}"

token=$(curl -fsS --max-time 10 -H 'Metadata-Flavor: Google' \
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token' \
  | sed -n 's/.*"access_token"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')

if [ -z "$token" ]; then
  echo 'The metadata server did not return an access token' >&2
  exit 1
fi

name=$(printf '%s' "$object" | sed 's|/|%2F|g')
code=$(curl -sS --max-time 120 -o /tmp/upload-response.json -w '%{http_code}' \
  -X POST \
  -H "Authorization: Bearer ${token}" \
  -H 'Content-Type: application/gzip' \
  --data-binary @"$gzipped" \
  "https://storage.googleapis.com/upload/storage/v1/b/${BACKUP_BUCKET}/o?uploadType=media&name=${name}")

if [ "$code" != '200' ]; then
  echo "Upload failed with HTTP ${code}" >&2
  cat /tmp/upload-response.json >&2 || true
  exit 1
fi

rm -f "$gzipped" /tmp/upload-response.json
echo "Uploaded gs://${BACKUP_BUCKET}/${object}"
