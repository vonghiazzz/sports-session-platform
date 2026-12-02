# P0.5 Realistic Load Test Evidence — 2026-12-02

## Evidence interpretation / maintenance note — 2026-12-02

This is a frozen historical load-test evidence record; do not rewrite measured values to reflect later releases. HTTP polling request latency and SSE event delivery latency measure different operations. The 1,020 connected streams are an isolated scenario result, not a production concurrency guarantee or a measured 10,000-user capacity. Full 5,000-player Scenario C remains deferred to dedicated production-like staging. P1.4 introduced database audit triggers (V15) after this baseline; remeasure mutation and database load on an isolated environment before claiming equivalent capacity for newer releases. No new load test was executed during this documentation sync. Use [roadmap](./SPORTS_PLATFORM_OPTIMIZATION_PLAN.md) for current status and [deployment](./DEPLOYMENT.md) for safe operations.


## Scope and environment

All load tests were executed against an isolated Vercel Sandbox, **not production**.

- sandbox: 2 vCPU / 4 GB RAM, Node 22
- backend: Java 25 / Spring Boot 3.5.16
- database: local PostgreSQL 18 in the same sandbox
- Actuator metrics enabled only in the sandbox
- test data: synthetic fixtures created through public APIs
- production user/session data: untouched

These numbers describe this isolated test environment. They are useful for relative comparisons and saturation behavior, but they are **not a production SLO or capacity guarantee** for Render/Supabase.

## Harness validation

- core tests: 5/5 PASS
- production-target guard: PASS
- Java/backend package before load runs: BUILD SUCCESS
- polling smoke: PASS
- SSE smoke: PASS
- TurnCall burst/ACK smoke: PASS

## Results

| Run | Effective load | Result | p50 | p95 | p99 | Peak Hikari pending | Peak system CPU |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| A full | 1 session, 50 players, 4 courts, 5s polling | 220/220 HTTP 200 | 20.8 ms | 148.4 ms | 152.9 ms | 24 | 14.1% |
| B 0.5 | 10 sessions × 25 players = 250 players | 600/600 HTTP 200 | 144.1 ms | 315.5 ms | 1072.4 ms | 2 | 39.7% |
| B 0.75 | 15 sessions × 38 players = 570 players | 1290/1290 HTTP 200 | 209.0 ms | 1147.0 ms | 1184.1 ms | 31 | 51.2% |
| B full | 20 sessions × 50 players = 1,000 players | 2200/2200 HTTP 200 | 415.3 ms | 1293.1 ms | 1369.3 ms | 186 | 99.5% |
| D full | 1,000 Player SSE + 20 Host SSE | 1020/1020 streams 200 | handshake 513.8 ms | handshake 1414.9 ms | handshake 1428.7 ms | 0 | 66.5% |

### SSE event delivery at D full

- connected streams: 1,020/1,020
- invalidation events observed: 160
- event p50: 9 ms
- event p95: 20 ms
- event p99: 25 ms
- event max: 25 ms
- Hikari pending: 0
- JVM memory peak: ~344 MB

The initial SSE handshake burst is intentionally worst-case: 1,020 connections are opened together. After connection establishment, invalidation delivery remained low-latency and did not create DB-pool queueing.

### TurnCall burst smoke

Scaled scenario C validated the mutation path before any larger run:

- 3 sessions × 5 players
- 12 TurnCalls created
- 12/12 ACK PASS
- ACK p50: 8.9 ms
- ACK p95/p99/max: 15.9 ms
- polling requests: 150/150 HTTP 200
- DB pending: 0

A full 50×100 scenario C was **not executed** on the 2-vCPU sandbox. Scenario B full had already reached clear local saturation (system CPU ~99.5%, 186 Hikari waiters). Running another 5,000-player polling storm would add cost without identifying a higher safe operating point. The full-C harness remains available for a dedicated staging environment with production-like compute/database sizing.

## Saturation finding

For the old synchronized polling behavior on this isolated 2-vCPU environment:

- ~250 players: healthy, p95 ~316 ms, Hikari pending 2.
- ~570 players: warning zone, p95 ~1.15 s, Hikari pending 31.
- 1,000 players: saturated, p95 ~1.29 s, system CPU ~99.5%, Hikari pending 186.

This confirms the P0.3 SSE migration materially changes the bottleneck profile. At the same 1,000-player scale, SSE held all streams with 0 errors, event p95 20 ms and Hikari pending 0.

## Operational interpretation

1. Keep SSE as the normal Player/Host transport; polling is fallback only.
2. Do not size production from the historical polling baseline.
3. Treat mass reconnect as a separate burst: 1,020 simultaneous handshakes reached p95 ~1.4 s even though steady-state event delivery was fast.
4. Keep the existing Player broker cap (1,000/process) and Host cap (200/process) until production observability provides enough real traffic evidence for a change.
5. Consider reconnect jitter before materially increasing the per-process SSE caps so a regional/network recovery does not reconnect every client on the same 1s boundary.
6. Run full scenario C only on a dedicated staging environment with production-like backend/DB resources, never on production by default.

## Acceptance

P0.5 is accepted for the current engineering phase because:

- a repeatable, production-guarded load harness now exists;
- polling saturation was measured rather than guessed;
- a 1,000-Player + 20-Host real SSE test passed at the current configured Player connection ceiling;
- TurnCall ACK latency was measured through the real API path;
- DB pool, CPU, JVM memory and HTTP/SSE latency evidence are captured in machine-readable JSON;
- the harness can be rerun against future staging tiers to re-establish capacity after infrastructure changes.
