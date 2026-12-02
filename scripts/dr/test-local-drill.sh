#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ARTIFACT_ROOT="$ROOT_DIR/.dr-artifacts"
network="sports-dr-net-$$"
source_container="sports-dr-source-$$"
target_container="sports-dr-target-$$"
source_password="source-dr-password"
target_password="target-dr-password"
source_db="sports_source"
target_db="sports_restore_drill"

cleanup() {
  docker rm -f "$source_container" "$target_container" >/dev/null 2>&1 || true
  docker network rm "$network" >/dev/null 2>&1 || true
  docker run --rm -v "$ROOT_DIR:/work" postgres:18 \
    sh -c 'rm -rf /work/.dr-artifacts' >/dev/null 2>&1 || true
  rm -rf "$ARTIFACT_ROOT" >/dev/null 2>&1 || true
}
trap cleanup EXIT

rm -rf "$ARTIFACT_ROOT"
docker network create "$network" >/dev/null

docker run -d --rm \
  --name "$source_container" \
  --network "$network" \
  -e POSTGRES_PASSWORD="$source_password" \
  -e POSTGRES_DB="$source_db" \
  postgres:18 >/dev/null

docker run -d --rm \
  --name "$target_container" \
  --network "$network" \
  -e POSTGRES_PASSWORD="$target_password" \
  -e POSTGRES_DB="$target_db" \
  postgres:18 >/dev/null

wait_for_postgres() {
  local container="$1"
  local database="$2"
  local init_complete=false

  for _ in $(seq 1 90); do
    if [[ "$(docker inspect -f '{{.State.Running}}' "$container" 2>/dev/null || true)" != "true" ]]; then
      printf 'ERROR: PostgreSQL container exited early: %s\n' "$container" >&2
      docker logs "$container" >&2 || true
      return 1
    fi

    # The official postgres image briefly starts a temporary bootstrap server
    # during first-time initialization. pg_isready can succeed against that
    # temporary server immediately before the entrypoint shuts it down.
    # Wait for the entrypoint's init-complete marker first, then require the
    # final postmaster to accept connections.
    if [[ "$init_complete" != "true" ]] && \
       docker logs "$container" 2>&1 | grep -Fq 'PostgreSQL init process complete; ready for start up.'; then
      init_complete=true
    fi

    if [[ "$init_complete" == "true" ]] && \
       docker exec "$container" pg_isready -U postgres -d "$database" >/dev/null 2>&1; then
      printf 'DR: PostgreSQL final server ready: %s/%s\n' "$container" "$database"
      return 0
    fi

    sleep 1
  done

  printf 'ERROR: PostgreSQL final-server readiness timeout: %s/%s\n' "$container" "$database" >&2
  docker logs "$container" >&2 || true
  return 1
}

wait_for_postgres "$source_container" "$source_db"
wait_for_postgres "$target_container" "$target_db"

mapfile -t migrations < <(
  python3 - "$ROOT_DIR/backend/src/main/resources/db/migration" <<'PY'
from pathlib import Path
import sys

root = Path(sys.argv[1])

def version_key(path: Path):
    raw = path.name[1:].split("__", 1)[0].replace("_", ".")
    return tuple(int(part) for part in raw.split("."))

for path in sorted(root.glob("V*.sql"), key=version_key):
    print(path)
PY
)

[[ "${#migrations[@]}" -gt 0 ]] || { echo "No Flyway migrations found" >&2; exit 1; }
printf 'DR: applying %s migrations to isolated source\n' "${#migrations[@]}"

for migration in "${migrations[@]}"; do
  printf 'Applying %s\n' "$(basename "$migration")"
  docker exec -i "$source_container" \
    psql -U postgres -d "$source_db" -v ON_ERROR_STOP=1 < "$migration" >/dev/null
done

docker exec -i "$source_container" psql -U postgres -d "$source_db" -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
CREATE TABLE flyway_schema_history (
    installed_rank INTEGER PRIMARY KEY,
    version VARCHAR(50),
    description VARCHAR(200) NOT NULL,
    type VARCHAR(20) NOT NULL,
    script VARCHAR(1000) NOT NULL,
    checksum INTEGER,
    installed_by VARCHAR(100) NOT NULL,
    installed_on TIMESTAMP NOT NULL DEFAULT now(),
    execution_time INTEGER NOT NULL,
    success BOOLEAN NOT NULL
);

INSERT INTO flyway_schema_history (
    installed_rank, version, description, type, script, installed_by, execution_time, success
) VALUES (
    18, '18', 'dr drill verified migration head', 'SQL',
    'V18__add_shuttle_inventory_snapshot.sql', 'drill', 0, true
);

INSERT INTO players (id, display_name, created_at, updated_at)
VALUES ('00000000-0000-0000-0000-000000000001', 'DR Drill Player', now(), now());

INSERT INTO venues (id, name, location_text, active, created_at, updated_at)
VALUES ('00000000-0000-0000-0000-000000000010', 'DR Drill Venue', 'isolated', true, now(), now());

INSERT INTO sessions (
    id, venue_id, title, sport_code, match_format, planned_start_at, planned_end_at,
    status, version, created_at, updated_at
) VALUES (
    '00000000-0000-0000-0000-000000000020',
    '00000000-0000-0000-0000-000000000010',
    'DR Drill Session',
    'BADMINTON',
    'DOUBLES',
    now(),
    now() + interval '2 hours',
    'PLANNED',
    0,
    now(),
    now()
);
SQL

backup_dir="$(
  docker run --rm \
    --network "$network" \
    -v "$ROOT_DIR:/work" \
    -w /work \
    -e PGHOST="$source_container" \
    -e PGPORT=5432 \
    -e PGDATABASE="$source_db" \
    -e PGUSER=postgres \
    -e PGPASSWORD="$source_password" \
    -e PGSSLMODE=disable \
    postgres:18 \
    bash scripts/dr/backup-logical.sh /work/.dr-artifacts |
    tail -n 1
)"

docker run --rm \
  --network "$network" \
  -v "$ROOT_DIR:/work" \
  -w /work \
  -e DRILL_ACK=RESTORE_TO_ISOLATED_DATABASE_ONLY \
  -e DRILL_PGHOST="$target_container" \
  -e DRILL_PGPORT=5432 \
  -e DRILL_PGDATABASE="$target_db" \
  -e DRILL_PGUSER=postgres \
  -e DRILL_PGPASSWORD="$target_password" \
  -e DRILL_PGSSLMODE=disable \
  postgres:18 \
  bash scripts/dr/restore-isolated.sh "$backup_dir"

docker run --rm \
  --network "$network" \
  -v "$ROOT_DIR:/work" \
  -w /work \
  -e DRILL_PGHOST="$target_container" \
  -e DRILL_PGPORT=5432 \
  -e DRILL_PGDATABASE="$target_db" \
  -e DRILL_PGUSER=postgres \
  -e DRILL_PGPASSWORD="$target_password" \
  -e DRILL_PGSSLMODE=disable \
  -e EXPECTED_FLYWAY_VERSION=18 \
  postgres:18 \
  bash scripts/dr/verify-restore.sh "$backup_dir"

player_count="$(
  docker exec "$target_container" \
    psql -U postgres -d "$target_db" -qAt \
    -c "SELECT count(*) FROM players WHERE display_name = 'DR Drill Player'"
)"
[[ "$player_count" == "1" ]] || { echo "Restored fixture player missing" >&2; exit 1; }

printf 'PASS: isolated logical backup/restore drill completed through Flyway V18\n'
