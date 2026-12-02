#!/usr/bin/env bash
set -euo pipefail
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OUTPUT_ROOT="${1:-$PWD/.dr-artifacts}"

fail() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

require_command() {
  command -v "$1" >/dev/null 2>&1 || fail "Required command not found: $1"
}

hash_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  else
    fail "sha256sum or shasum is required"
  fi
}

for cmd in pg_dump pg_restore psql date awk; do
  require_command "$cmd"
done

: "${PGHOST:?PGHOST is required}"
: "${PGDATABASE:?PGDATABASE is required}"
: "${PGUSER:?PGUSER is required}"

export PGPORT="${PGPORT:-5432}"
export PGSSLMODE="${PGSSLMODE:-require}"

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
backup_dir="$OUTPUT_ROOT/sports-$timestamp"
mkdir -p "$backup_dir"

dump_file="$backup_dir/sports-public.dump"
counts_file="$backup_dir/source-counts.tsv"
schema_file="$backup_dir/source-schema.tsv"
metadata_file="$backup_dir/metadata.txt"
manifest_file="$backup_dir/manifest.sha256"

server_version="$(psql -X -qAt -v ON_ERROR_STOP=1 -c 'SHOW server_version')"
flyway_version="$(psql -X -qAt -v ON_ERROR_STOP=1 -c "SELECT version FROM public.flyway_schema_history WHERE success = true ORDER BY installed_rank DESC LIMIT 1")"
[[ -n "$flyway_version" ]] || fail "Could not resolve successful Flyway head"

pg_dump \
  --format=custom \
  --schema=public \
  --no-owner \
  --no-privileges \
  --file="$dump_file"

pg_restore --list "$dump_file" >/dev/null

psql -X -qAt -v ON_ERROR_STOP=1 \
  -f "$SCRIPT_DIR/sql/table-counts.sql" > "$counts_file"

psql -X -qAt -v ON_ERROR_STOP=1 \
  -f "$SCRIPT_DIR/sql/schema-signature.sql" > "$schema_file"

cat > "$metadata_file" <<META
created_at_utc=$timestamp
archive_format=pg_dump_custom
schema=public
database=$PGDATABASE
server_version=$server_version
flyway_version=$flyway_version
META

: > "$manifest_file"
for file in sports-public.dump source-counts.tsv source-schema.tsv metadata.txt; do
  printf '%s  %s\n' "$(hash_file "$backup_dir/$file")" "$file" >> "$manifest_file"
done

printf '%s\n' "$backup_dir"
