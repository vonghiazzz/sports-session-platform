#!/usr/bin/env bash
set -euo pipefail

backup_dir="${1:-}"
[[ -n "$backup_dir" ]] || { printf 'Usage: %s <backup-directory>\n' "$0" >&2; exit 2; }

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

for cmd in pg_restore psql awk; do
  require_command "$cmd"
done

[[ "${DRILL_ACK:-}" == "RESTORE_TO_ISOLATED_DATABASE_ONLY" ]] ||
  fail "Set DRILL_ACK=RESTORE_TO_ISOLATED_DATABASE_ONLY"

: "${DRILL_PGHOST:?DRILL_PGHOST is required}"
: "${DRILL_PGDATABASE:?DRILL_PGDATABASE is required}"
: "${DRILL_PGUSER:?DRILL_PGUSER is required}"

case "$DRILL_PGHOST" in
  localhost|127.0.0.1|::1|sports-dr-*) ;;
  *) fail "Restore target host is not an approved isolated target: $DRILL_PGHOST" ;;
esac

shopt -s nocasematch
[[ "$DRILL_PGDATABASE" =~ (drill|restore|sandbox|test) ]] ||
  fail "Restore target database name must include drill, restore, sandbox, or test"
shopt -u nocasematch

if [[ -n "${PRODUCTION_PGHOST:-}" && -n "${PRODUCTION_PGDATABASE:-}" ]] &&
   [[ "$DRILL_PGHOST" == "$PRODUCTION_PGHOST" ]] &&
   [[ "$DRILL_PGDATABASE" == "$PRODUCTION_PGDATABASE" ]]; then
  fail "Refusing to restore to the declared production database"
fi

manifest_file="$backup_dir/manifest.sha256"
dump_file="$backup_dir/sports-public.dump"
[[ -f "$manifest_file" && -f "$dump_file" ]] || fail "Backup archive or manifest is missing"

while read -r expected file; do
  [[ -n "$expected" && -n "$file" ]] || continue
  actual="$(hash_file "$backup_dir/$file")"
  [[ "$actual" == "$expected" ]] || fail "Checksum mismatch: $file"
done < "$manifest_file"

export PGHOST="$DRILL_PGHOST"
export PGPORT="${DRILL_PGPORT:-5432}"
export PGDATABASE="$DRILL_PGDATABASE"
export PGUSER="$DRILL_PGUSER"
export PGPASSWORD="${DRILL_PGPASSWORD:-}"
export PGSSLMODE="${DRILL_PGSSLMODE:-disable}"

existing_tables="$(psql -X -qAt -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")"
[[ "$existing_tables" == "0" ]] ||
  fail "Restore target public schema is not empty ($existing_tables tables)"

pg_restore \
  --clean \
  --if-exists \
  --exit-on-error \
  --no-owner \
  --no-privileges \
  --dbname="$PGDATABASE" \
  "$dump_file"

printf 'PASS: restored %s into isolated database %s\n' "$dump_file" "$DRILL_PGDATABASE"
