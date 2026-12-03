#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

load_require_docker
load_assert_backend_release_parity
load_wait_for_db
load_wait_for_backend
load_assert_db_target
load_assert_backend_target

flyway_version="$(
  load_compose exec -T db psql -U "$LOAD_DB_USER" -d "$LOAD_DB_NAME" -qAt     -c "select version from public.flyway_schema_history where success = true order by installed_rank desc limit 1"
)"
[[ "$flyway_version" == "$LOAD_EXPECTED_FLYWAY_VERSION" ]] ||
  load_fail "Flyway head mismatch: expected=$LOAD_EXPECTED_FLYWAY_VERSION actual=${flyway_version:-missing}"

migration_count="$(
  load_compose exec -T db psql -U "$LOAD_DB_USER" -d "$LOAD_DB_NAME" -qAt     -c "select count(*) from public.flyway_schema_history where success = true"
)"
[[ "$migration_count" -ge 20 ]] ||
  load_fail "Expected at least 20 successful Flyway entries through V18, found $migration_count"

curl --fail --silent --max-time 3 "http://127.0.0.1:$LOAD_BACKEND_PORT/actuator/metrics/process.cpu.usage" >/dev/null ||
  load_fail "Actuator metrics endpoint is unavailable; capacity evidence would be incomplete"
curl --fail --silent --max-time 3 "http://127.0.0.1:$LOAD_BACKEND_PORT/actuator/metrics/hikaricp.connections.pending" >/dev/null ||
  load_fail "Hikari metrics endpoint is unavailable; capacity evidence would be incomplete"

backend_container="$(load_container_id backend)"
db_container="$(load_container_id db)"

printf 'PASS: CR-06B isolated environment verified\n'
printf '  application_release=%s\n' "$LOAD_EXPECTED_APPLICATION_RELEASE_SHA"
printf '  backend_url=http://127.0.0.1:%s\n' "$LOAD_BACKEND_PORT"
printf '  database=%s (not published to host)\n' "$LOAD_DB_NAME"
printf '  flyway=%s successful_entries=%s\n' "$flyway_version" "$migration_count"
printf '  web_push=false runtime_network=internal\n'
printf '  docker_backend_nano_cpus=%s memory_bytes=%s\n'   "$(docker inspect -f '{{.HostConfig.NanoCpus}}' "$backend_container")"   "$(docker inspect -f '{{.HostConfig.Memory}}' "$backend_container")"
printf '  docker_db_nano_cpus=%s memory_bytes=%s\n'   "$(docker inspect -f '{{.HostConfig.NanoCpus}}' "$db_container")"   "$(docker inspect -f '{{.HostConfig.Memory}}' "$db_container")"
docker info --format '  docker_host_cpus={{.NCPU}} docker_host_memory_bytes={{.MemTotal}} docker_os={{.OperatingSystem}} docker_arch={{.Architecture}}'
