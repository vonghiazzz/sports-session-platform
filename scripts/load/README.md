# Sports Session Platform load harness

This harness exercises the real HTTP/SSE API against an **isolated non-production backend**.
It creates disposable synthetic venues, courts, players and sessions through public API routes,
then runs one of the P0.5 scenarios from `docs/SPORTS_PLATFORM_OPTIMIZATION_PLAN.md`.

## Safety

Production is blocked by default. The runner refuses these hosts unless an explicit override is set:

- `sports-session-platform-api.onrender.com`
- `sports-session-platform-web.vercel.app`

Do **not** set `ALLOW_PRODUCTION_LOAD_TEST=true` unless a separate production load test is explicitly approved.
The intended workflow is local/staging/sandbox only.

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
- `LOAD_DURATION_SECONDS` — measured load window, default `30`.
- `LOAD_POLL_INTERVAL_MS` — polling/mutation cadence, default `5000`.
- `LOAD_FIXTURE_CONCURRENCY` — fixture creation concurrency, default `20`.
- `LOAD_REQUEST_TIMEOUT_MS` — HTTP timeout, default `5000`.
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
