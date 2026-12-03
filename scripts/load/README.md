# Sports Session Platform load harness

This harness exercises the real HTTP/SSE API against an **isolated non-production backend**.
It creates disposable synthetic venues, courts, players and sessions through public API routes,
then runs one of the P0.5 scenarios from `docs/01_MASTER_PLAN.md`.

## Safety

Production is blocked by default. The runner refuses these hosts unless an explicit override is set:

- `sports-session-platform-api.onrender.com`
- `sports-session-platform-web.vercel.app`

Do **not** set `ALLOW_PRODUCTION_LOAD_TEST=true` unless a separate production load test is explicitly approved.
The intended workflow is local/staging/sandbox only.

The current harness creates persistent synthetic Venue/Court/Player/Session data and has **no cleanup path**.
Therefore a real run against any remote non-production host is also blocked by default. Use an ephemeral/resettable isolated database where possible. Only set `LOAD_ALLOW_PERSISTENT_FIXTURES=true` when fixture retention has been explicitly accepted for that isolated target.

Use `LOAD_DRY_RUN=true` to inspect the exact scenario and fixture footprint without sending any HTTP request.

## Scenarios

- `A`: 1 session × 50 players × 4 courts, polling baseline.
- `B`: 20 sessions × 50 players/session × 4 courts, polling baseline.
- `C`: 50 sessions × 100 players/session × 8 courts, polling + TurnCall burst/ACK measurement.
- `D`: 20 sessions × 50 players/session × 4 courts, 1,000 Player SSE streams + 20 Host SSE streams.

`LOAD_SCALE` scales session/player/court counts for smoke/ramp tests. Counts never fall below one.

## Example

```bash
LOAD_BASE_URL=http://127.0.0.1:8080 \
LOAD_SCENARIO=D \
LOAD_SCALE=1 \
LOAD_DURATION_SECONDS=30 \
LOAD_POLL_INTERVAL_MS=5000 \
LOAD_OUTPUT=/tmp/p0-5-d.json \
node scripts/load/session-load.mjs
```

## Environment variables

- `LOAD_BASE_URL` — backend origin, default `http://127.0.0.1:8080`.
- `LOAD_SCENARIO` — `A`, `B`, `C`, or `D`.
- `LOAD_SCALE` — positive multiplier, default `1`.
- `LOAD_SESSIONS` — optional exact positive-integer Session override after scaling.
- `LOAD_PLAYERS_PER_SESSION` — optional exact positive-integer players/Session override.
- `LOAD_COURTS_PER_SESSION` — optional exact positive-integer Court override.
- `LOAD_DRY_RUN=true` — print scenario + fixture footprint and exit without network or fixture creation.
- `LOAD_ALLOW_PERSISTENT_FIXTURES=true` — permit a remote non-production run despite the current lack of cleanup; requires an explicitly accepted isolated target.
- `LOAD_DURATION_SECONDS` — measured load window, default `30`.
- `LOAD_POLL_INTERVAL_MS` — polling/mutation cadence, default `5000`.
- `LOAD_FIXTURE_CONCURRENCY` — fixture creation concurrency, default `20`.
- `LOAD_REQUEST_TIMEOUT_MS` — HTTP timeout, default `5000`.
- `LOAD_HIKARI_MAX_POOL_SIZE` — isolated backend Hikari maximum pool size, default `10`; test-only diagnostic input, never a production setting.
- `LOAD_TURNCALL_BURST=true` — force TurnCall burst outside scenario C.
- `LOAD_OUTPUT` — JSON evidence path.
- `ALLOW_PRODUCTION_LOAD_TEST=true` — bypass production guard; intentionally dangerous and not for normal use.

## Measurements

The JSON report includes:

- request count, requests/sec and error rate;
- HTTP/SSE p50/p95/p99/max latency;
- SSE connected streams and invalidation event latency;
- sampled peak process/system CPU;
- sampled peak JVM memory;
- sampled Hikari active/pending connections when Actuator metrics are enabled;
- TurnCall creation/ACK count and ACK p50/p95/p99/max when burst mode is enabled.

Web Push network delivery is intentionally not synthesized because that requires an external Push service and production-like credentials. Push delivery counters remain covered by P0.4 observability.

## Unit test

```bash
node --test scripts/load/load-core.test.mjs
node --check scripts/load/session-load.mjs
git diff --check
```


## Exact ramp planning

Do not infer exact total players from `LOAD_SCALE`, because scaling both Session count and players/Session changes total fixture size non-linearly. Prefer exact overrides for the Commercial Readiness ramp.

| Target player entries | Sessions | Players / Session | Example courts |
|---:|---:|---:|---:|
| 100 | 2 | 50 | 4 |
| 500 | 10 | 50 | 4 |
| 1,000 | 20 | 50 | 4 |
| 2,000 | 20 | 100 | 8 |
| 5,000 | 50 | 100 | 8 |
| 10,000 | 100 | 100 | 8 |

Planning example only — this sends **zero** requests:

```bash
LOAD_BASE_URL=https://sports-session-platform-api-staging.onrender.com \
LOAD_SCENARIO=C \
LOAD_SESSIONS=100 \
LOAD_PLAYERS_PER_SESSION=100 \
LOAD_COURTS_PER_SESSION=8 \
LOAD_DRY_RUN=true \
node scripts/load/session-load.mjs
```

Before any real remote run:
1. verify the backend is built from the intended current release;
2. verify its database is isolated and disposable/resettable, or explicitly accept persistent fixture retention;
3. start with the smallest ramp point;
4. record latency/errors/CPU/memory/DB/SSE and recovery before increasing load;
5. never point the harness at production.


## CR-06B local isolated Docker environment

The preferred current-release capacity environment is local/sandbox Docker, not production and not necessarily Render staging.

```bash
bash scripts/load/local-up.sh
bash scripts/load/local-verify.sh
```

The scripts now default to the current runtime backend release `32af4d0729c53e6c445e59f175931419bb6d8124` (CR-06D O(1) SSE admission fix), use PostgreSQL 18 on the internal `sports-capacity` Docker network, keep Web Push disabled, publish no backend/database port to the host, probe health/metrics from the internal load-generator container, and require Flyway V18.

Destructive reset is fail-closed:

```bash
LOAD_RESET_ACK=RESET_SPORTS_LOAD_TEST_ONLY \
  bash scripts/load/local-reset.sh
```

Run the first capacity stage only:

```bash
LOAD_RESET_ACK=RESET_SPORTS_LOAD_TEST_ONLY \
  bash scripts/load/run-local-stage.sh 100 sse 20
```

The runner never advances to 500 automatically. It records the generated Player count separately from actual SSE connections plus Docker/PostgreSQL samples under `.load-artifacts/`.

CR-06B intentionally keeps real Web Push disabled. TurnCall + notification-worker workload with a non-production sink remains a CR-06C task; do not use real push endpoints for capacity testing.


## Current-release local verification after CR-06D

Default local capacity commands now pin the current runtime backend tree:

```bash
bash scripts/load/local-up.sh
bash scripts/load/local-verify.sh
```

Expected verification includes application release `32af4d0729c53e6c445e59f175931419bb6d8124`, PostgreSQL `sports_load_test`, Flyway V18, Web Push disabled, and Hikari max pool 10 unless an isolated diagnostic explicitly overrides it.

For the evidence-backed **same-scale 1,000-player diagnostic** after the O(1) admission fix, the sole intended variable is Hikari 10 → 20:

```bash
LOAD_HIKARI_MAX_POOL_SIZE=20 \
LOAD_BACKEND_CPUS=1.5 \
LOAD_BACKEND_MEMORY=1536m \
LOAD_DB_CPUS=1.0 \
LOAD_DB_MEMORY=1024m \
LOAD_GENERATOR_CPUS=1.0 \
LOAD_GENERATOR_MEMORY=768m \
bash scripts/load/local-up.sh

LOAD_HIKARI_MAX_POOL_SIZE=20 \
LOAD_BACKEND_CPUS=1.5 \
LOAD_BACKEND_MEMORY=1536m \
LOAD_DB_CPUS=1.0 \
LOAD_DB_MEMORY=1024m \
LOAD_GENERATOR_CPUS=1.0 \
LOAD_GENERATOR_MEMORY=768m \
LOAD_RESET_ACK=RESET_SPORTS_LOAD_TEST_ONLY \
bash scripts/load/run-local-stage.sh 1000 sse 30
```

This repeats the failing 1,000 stage for diagnosis; it does **not** authorize 2,000. Compare p50/p95/p99, Hikari active/pending, backend CPU, DB connections, GC and load-generator saturation with the post-O(1) Hikari10 run before changing code or production configuration.
