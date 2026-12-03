#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

load_require_docker
load_assert_backend_release_parity
[[ "${LOAD_RESET_ACK:-}" == "RESET_SPORTS_LOAD_TEST_ONLY" ]] ||
  load_fail "Set LOAD_RESET_ACK=RESET_SPORTS_LOAD_TEST_ONLY before destructive reset"

# Fail closed before deleting any volume.
load_assert_db_target
load_assert_backend_target

db_container="$(load_container_id db)"
volume_name="$LOAD_PROJECT"_capacity_pgdata
actual_volume="$(
  docker inspect -f '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}' "$db_container"
)"
[[ "$actual_volume" == "$volume_name" ]] ||
  load_fail "Unexpected PostgreSQL volume: expected=$volume_name actual=${actual_volume:-missing}"

[[ "$(docker volume inspect -f '{{ index .Labels "io.sports-session.platform.environment" }}' "$actual_volume")" == "capacity-test" ]] ||
  load_fail "PostgreSQL volume is missing capacity-test marker"
[[ "$(docker volume inspect -f '{{ index .Labels "io.sports-session.platform.database" }}' "$actual_volume")" == "$LOAD_DB_NAME" ]] ||
  load_fail "PostgreSQL volume database marker mismatch"

printf 'CR-06B reset: verified isolated target %s/%s; recreating only project %s...\n'   "$LOAD_PROJECT" "$LOAD_DB_NAME" "$LOAD_PROJECT"
load_compose down -v --remove-orphans
load_compose up -d db backend
load_wait_for_db
load_wait_for_backend
exec "$SCRIPT_DIR/local-verify.sh"
