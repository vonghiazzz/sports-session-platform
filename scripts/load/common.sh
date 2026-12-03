#!/usr/bin/env bash
set -euo pipefail

LOAD_ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
LOAD_COMPOSE_FILE="$LOAD_ROOT_DIR/scripts/load/docker-compose.capacity.yml"
LOAD_PROJECT="sports-capacity"
LOAD_DB_NAME="sports_load_test"
LOAD_DB_USER="sports_load"
LOAD_DB_PASSWORD="sports-load-test-only"
LOAD_EXPECTED_APPLICATION_RELEASE_SHA="${EXPECTED_APPLICATION_RELEASE_SHA:-32af4d0729c53e6c445e59f175931419bb6d8124}"
LOAD_EXPECTED_BACKEND_TREE_SHA="${EXPECTED_BACKEND_TREE_SHA:-747c4d5cf483ef24c90768a442134afee824e019}"
LOAD_EXPECTED_FLYWAY_VERSION="${EXPECTED_FLYWAY_VERSION:-18}"

load_fail() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

load_require_command() {
  command -v "$1" >/dev/null 2>&1 || load_fail "Required command not found: $1"
}

load_compose() {
  docker compose -p "$LOAD_PROJECT" -f "$LOAD_COMPOSE_FILE" "$@"
}

load_require_docker() {
  load_require_command docker
  docker info >/dev/null 2>&1 || load_fail "Docker daemon is not available"
  docker compose version >/dev/null 2>&1 || load_fail "Docker Compose v2 is required"
}

load_container_id() {
  local service="$1"
  load_compose ps -q "$service" 2>/dev/null | head -n 1
}

load_label() {
  local container="$1"
  local key="$2"
  docker inspect -f "{{ index .Config.Labels \"$key\" }}" "$container"
}

load_env_value() {
  local container="$1"
  local key="$2"
  docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$container" |
    awk -F= -v key="$key" '$1 == key {sub(/^[^=]*=/, ""); print; exit}'
}

load_assert_backend_release_parity() {
  load_require_command git
  local current_tree backend_status
  current_tree="$(git -C "$LOAD_ROOT_DIR" ls-tree HEAD backend | awk '{print $3}')"
  [[ "$current_tree" == "$LOAD_EXPECTED_BACKEND_TREE_SHA" ]] ||
    load_fail "backend tree differs from application release $LOAD_EXPECTED_APPLICATION_RELEASE_SHA: expected=$LOAD_EXPECTED_BACKEND_TREE_SHA actual=${current_tree:-missing}"
  backend_status="$(git -C "$LOAD_ROOT_DIR" status --porcelain -- backend/)"
  [[ -z "$backend_status" ]] ||
    load_fail "backend/ has local changes; capacity evidence requires the pinned application-release backend tree"
}

load_assert_db_target() {
  local db_container
  db_container="$(load_container_id db)"
  [[ -n "$db_container" ]] || load_fail "capacity-test db container is not running"
  [[ "$(load_label "$db_container" io.sports-session.platform.environment)" == "capacity-test" ]] ||
    load_fail "db container is missing capacity-test marker"
  [[ "$(load_label "$db_container" io.sports-session.platform.database)" == "$LOAD_DB_NAME" ]] ||
    load_fail "db container marker does not match $LOAD_DB_NAME"
  [[ "$(load_env_value "$db_container" POSTGRES_DB)" == "$LOAD_DB_NAME" ]] ||
    load_fail "db container POSTGRES_DB does not match $LOAD_DB_NAME"

  local actual_db
  actual_db="$(load_compose exec -T db psql -U "$LOAD_DB_USER" -d "$LOAD_DB_NAME" -qAt     -c 'select current_database()' 2>/dev/null || true)"
  [[ "$actual_db" == "$LOAD_DB_NAME" ]] ||
    load_fail "database identity check failed: expected=$LOAD_DB_NAME actual=${actual_db:-unavailable}"
}

load_assert_backend_target() {
  local backend_container
  backend_container="$(load_container_id backend)"
  [[ -n "$backend_container" ]] || load_fail "capacity-test backend container is not running"
  [[ "$(load_label "$backend_container" io.sports-session.platform.environment)" == "capacity-test" ]] ||
    load_fail "backend container is missing capacity-test marker"
  [[ "$(load_label "$backend_container" io.sports-session.platform.application-release)" == "$LOAD_EXPECTED_APPLICATION_RELEASE_SHA" ]] ||
    load_fail "backend application-release marker does not match expected release"

  local jdbc push_enabled hikari_max
  jdbc="$(load_env_value "$backend_container" SPRING_DATASOURCE_URL)"
  push_enabled="$(load_env_value "$backend_container" APP_WEB_PUSH_ENABLED)"
  hikari_max="$(load_env_value "$backend_container" SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE)"
  [[ "$jdbc" == "jdbc:postgresql://db:5432/$LOAD_DB_NAME" ]] ||
    load_fail "backend JDBC target is not the isolated capacity database: $jdbc"
  [[ "$push_enabled" == "false" ]] ||
    load_fail "Web Push must remain disabled in the capacity environment"
  [[ "$hikari_max" == "${LOAD_HIKARI_MAX_POOL_SIZE:-10}" ]] ||
    load_fail "backend Hikari max pool mismatch: expected=${LOAD_HIKARI_MAX_POOL_SIZE:-10} actual=${hikari_max:-missing}"
}

load_wait_for_db() {
  for _ in $(seq 1 90); do
    if load_compose exec -T db pg_isready -U "$LOAD_DB_USER" -d "$LOAD_DB_NAME" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  load_compose logs db >&2 || true
  load_fail "PostgreSQL readiness timeout"
}

load_internal_get() {
  local url="$1"
  load_compose --profile loadgen run --rm -T \
    -e CHECK_URL="$url" \
    loadgen node -e '
      const response = await fetch(process.env.CHECK_URL);
      const text = await response.text();
      if (!response.ok) {
        console.error(`GET ${process.env.CHECK_URL} -> ${response.status}: ${text.slice(0, 300)}`);
        process.exit(1);
      }
      process.stdout.write(text);
    '
}

load_wait_for_backend() {
  for _ in $(seq 1 180); do
    if load_internal_get "http://backend:8080/api/health" 2>/dev/null | grep -Fq '"UP"'; then
      return 0
    fi
    sleep 1
  done
  load_compose logs backend >&2 || true
  load_fail "backend readiness timeout inside isolated Docker network"
}
