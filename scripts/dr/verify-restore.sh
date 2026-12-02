#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
backup_dir="${1:-}"
[[ -n "$backup_dir" ]] || { printf 'Usage: %s <backup-directory>\n' "$0" >&2; exit 2; }

fail() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

: "${DRILL_PGHOST:?DRILL_PGHOST is required}"
: "${DRILL_PGDATABASE:?DRILL_PGDATABASE is required}"
: "${DRILL_PGUSER:?DRILL_PGUSER is required}"

case "$DRILL_PGHOST" in
  localhost|127.0.0.1|::1|sports-dr-*) ;;
  *) fail "Verification target is not an approved isolated target: $DRILL_PGHOST" ;;
esac

export PGHOST="$DRILL_PGHOST"
export PGPORT="${DRILL_PGPORT:-5432}"
export PGDATABASE="$DRILL_PGDATABASE"
export PGUSER="$DRILL_PGUSER"
export PGPASSWORD="${DRILL_PGPASSWORD:-}"
export PGSSLMODE="${DRILL_PGSSLMODE:-disable}"

tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT

psql -X -qAt -v ON_ERROR_STOP=1 \
  -f "$SCRIPT_DIR/sql/table-counts.sql" > "$tmp_dir/restored-counts.tsv"

psql -X -qAt -v ON_ERROR_STOP=1 \
  -f "$SCRIPT_DIR/sql/schema-signature.sql" > "$tmp_dir/restored-schema.tsv"

diff -u "$backup_dir/source-counts.tsv" "$tmp_dir/restored-counts.tsv" ||
  fail "Restored row counts differ from source snapshot"

diff -u "$backup_dir/source-schema.tsv" "$tmp_dir/restored-schema.tsv" ||
  fail "Restored schema signature differs from source snapshot"

source_flyway="$(awk -F= '$1 == "flyway_version" { print $2 }' "$backup_dir/metadata.txt")"
restored_flyway="$(psql -X -qAt -v ON_ERROR_STOP=1 -c "SELECT version FROM public.flyway_schema_history WHERE success = true ORDER BY installed_rank DESC LIMIT 1")"

[[ -n "$source_flyway" && "$restored_flyway" == "$source_flyway" ]] ||
  fail "Flyway head mismatch: source=$source_flyway restored=$restored_flyway"

if [[ -n "${EXPECTED_FLYWAY_VERSION:-}" ]]; then
  [[ "$restored_flyway" == "$EXPECTED_FLYWAY_VERSION" ]] ||
    fail "Expected Flyway $EXPECTED_FLYWAY_VERSION but restored $restored_flyway"
fi

printf 'PASS: schema, row counts, and Flyway head %s match source snapshot\n' "$restored_flyway"
