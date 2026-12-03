#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

target="${1:-}"
mode="${2:-sse}"
duration="${3:-20}"

case "$target" in
  100) sessions=2; players_per_session=50; courts=4 ;;
  500) sessions=10; players_per_session=50; courts=4 ;;
  1000) sessions=20; players_per_session=50; courts=4 ;;
  2000) sessions=20; players_per_session=100; courts=8 ;;
  5000) sessions=50; players_per_session=100; courts=8 ;;
  10000) sessions=100; players_per_session=100; courts=8 ;;
  *) load_fail "Stage must be one of: 100 500 1000 2000 5000 10000" ;;
esac

case "$mode" in
  sse) scenario=D; turncall=false ;;
  poll) scenario=B; turncall=false ;;
  turncall) scenario=C; turncall=true ;;
  *) load_fail "Mode must be one of: sse poll turncall" ;;
esac

[[ "$duration" =~ ^[0-9]+$ ]] && [[ "$duration" -gt 0 ]] ||
  load_fail "duration must be a positive integer"

load_require_docker
load_assert_backend_release_parity
[[ "${LOAD_RESET_ACK:-}" == "RESET_SPORTS_LOAD_TEST_ONLY" ]] ||
  load_fail "Each capacity stage starts from a fresh DB. Set LOAD_RESET_ACK=RESET_SPORTS_LOAD_TEST_ONLY."

bash "$SCRIPT_DIR/local-reset.sh" >/dev/null

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
run_id="cr06-${target}-${mode}-${timestamp}"
artifact_dir="$LOAD_ROOT_DIR/.load-artifacts/$run_id"
mkdir -p "$artifact_dir"

{
  printf 'run_id=%s\n' "$run_id"
  printf 'created_at_utc=%s\n' "$timestamp"
  printf 'git_head=%s\n' "$(git -C "$LOAD_ROOT_DIR" rev-parse HEAD)"
  printf 'application_release=%s\n' "$LOAD_EXPECTED_APPLICATION_RELEASE_SHA"
  printf 'target_players=%s\n' "$target"
  printf 'hikari_max_pool_size=%s\n' "${LOAD_HIKARI_MAX_POOL_SIZE:-10}"
  printf 'sessions=%s\nplayers_per_session=%s\ncourts=%s\nmode=%s\nduration_seconds=%s\n'     "$sessions" "$players_per_session" "$courts" "$mode" "$duration"
  uname -a
  docker info --format 'docker_host_cpus={{.NCPU}} docker_host_memory_bytes={{.MemTotal}} docker_os={{.OperatingSystem}} docker_arch={{.Architecture}}'
  for service in backend db; do
    cid="$(load_container_id "$service")"
    printf '%s_nano_cpus=%s %s_memory_bytes=%s\n'       "$service" "$(docker inspect -f '{{.HostConfig.NanoCpus}}' "$cid")"       "$service" "$(docker inspect -f '{{.HostConfig.Memory}}' "$cid")"
  done
} > "$artifact_dir/environment.txt"

report_rel="$run_id/report.json"
load_log="$artifact_dir/loadgen.log"
stats_file="$artifact_dir/docker-stats.tsv"
db_file="$artifact_dir/postgres-stats.tsv"
: > "$stats_file"
: > "$db_file"

args=(
  --profile loadgen run --rm -T
  -e LOAD_BASE_URL=http://backend:8080
  -e LOAD_ALLOW_PERSISTENT_FIXTURES=true
  -e LOAD_SCENARIO="$scenario"
  -e LOAD_SESSIONS="$sessions"
  -e LOAD_PLAYERS_PER_SESSION="$players_per_session"
  -e LOAD_COURTS_PER_SESSION="$courts"
  -e LOAD_DURATION_SECONDS="$duration"
  -e LOAD_POLL_INTERVAL_MS="${LOAD_POLL_INTERVAL_MS:-5000}"
  -e LOAD_FIXTURE_CONCURRENCY="${LOAD_FIXTURE_CONCURRENCY:-20}"
  -e LOAD_REQUEST_TIMEOUT_MS="${LOAD_REQUEST_TIMEOUT_MS:-5000}"
  -e LOAD_TURNCALL_BURST="$turncall"
  -e LOAD_OUTPUT="/artifacts/$report_rel"
  loadgen node scripts/load/session-load.mjs
)

printf 'CR-06C stage %s mode=%s: created players=%s; expected concurrent SSE=%s\n'   "$target" "$mode" "$target" "$([[ "$mode" == "sse" ]] && echo $((target + sessions)) || echo 0)"
load_compose "${args[@]}" >"$load_log" 2>&1 &
load_pid=$!

sample() {
  while kill -0 "$load_pid" >/dev/null 2>&1; do
    now="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    ids="$(docker ps -q --filter "label=com.docker.compose.project=$LOAD_PROJECT")"
    if [[ -n "$ids" ]]; then
      docker stats --no-stream --format "$now\t{{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.NetIO}}\t{{.PIDs}}" $ids         >> "$stats_file" 2>/dev/null || true
    fi
    {
      printf '%s\t' "$now"
      load_compose exec -T db psql -U "$LOAD_DB_USER" -d "$LOAD_DB_NAME" -qAt -F $'\t' -c         "select numbackends,xact_commit,xact_rollback,blks_read,blks_hit,tup_inserted,tup_updated,tup_deleted,temp_files,deadlocks from pg_stat_database where datname=current_database()"         2>/dev/null || printf 'unavailable'
      printf '\n'
    } >> "$db_file"
    sleep 1
  done
}
sample &
sampler_pid=$!

set +e
wait "$load_pid"
load_status=$?
set -e
wait "$sampler_pid" >/dev/null 2>&1 || true

if [[ "$load_status" -ne 0 ]]; then
  cat "$load_log" >&2
  load_fail "load generator failed with exit $load_status"
fi

report_path="$artifact_dir/report.json"
[[ -f "$report_path" ]] || load_fail "load report was not produced: $report_path"

set +e
load_compose --profile loadgen run --rm -T   loadgen node scripts/load/evaluate-stage.mjs "/artifacts/$report_rel" "$mode" "$target"   > "$artifact_dir/evaluation.json"
eval_status=$?
set -e
cat "$artifact_dir/evaluation.json"

awk -F '\t' '
  function pct(value) { gsub(/%/, "", value); return value + 0 }
  function mem_mib(value, parts, token, number) {
    split(value, parts, " / ")
    token = parts[1]
    number = token + 0
    if (token ~ /GiB$/) return number * 1024
    if (token ~ /MiB$/) return number
    if (token ~ /KiB$/) return number / 1024
    if (token ~ /kB$/) return number / 1024
    if (token ~ /MB$/) return number
    if (token ~ /GB$/) return number * 1024
    return number / 1048576
  }
  {
    role = "other"
    if ($2 ~ /backend/) role = "backend"
    else if ($2 ~ /loadgen/) role = "loadgen"
    else if ($2 ~ /db/) role = "db"
    cpu = pct($3)
    mem = mem_mib($4)
    count[role]++
    cpu_sum[role] += cpu
    if (cpu > cpu_max[role]) cpu_max[role] = cpu
    if (mem > mem_max_mib[role]) mem_max_mib[role] = mem
  }
  END {
    for (role in count) {
      printf "%s samples=%d cpu_avg_pct=%.2f cpu_max_pct=%.2f mem_used_max_mib=%.2f\n",
        role, count[role], cpu_sum[role] / count[role], cpu_max[role], mem_max_mib[role]
    }
  }
' "$stats_file" | sort > "$artifact_dir/resource-summary.txt"

awk -F '\t' '
  NR == 1 || $2 > max_backends { max_backends = $2 }
  $10 > max_temp_files { max_temp_files = $10 }
  $11 > max_deadlocks { max_deadlocks = $11 }
  END {
    printf "postgres_max_numbackends=%s postgres_max_temp_files=%s postgres_max_deadlocks=%s\n",
      max_backends + 0, max_temp_files + 0, max_deadlocks + 0
  }
' "$db_file" >> "$artifact_dir/resource-summary.txt"

cat "$artifact_dir/resource-summary.txt"

printf 'Artifacts: %s\n' "$artifact_dir"
printf 'Created Player rows are not the same as concurrent clients. For SSE, use metrics.sse.connected as the concurrent stream evidence.\n'
printf 'No larger stage is started automatically. Review evaluation.json, docker-stats.tsv and postgres-stats.tsv first.\n'
exit "$eval_status"
