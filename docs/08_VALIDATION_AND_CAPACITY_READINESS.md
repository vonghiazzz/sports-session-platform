# Sports Session Platform — Validation & Capacity Readiness

Last updated: 2026-12-03

## 1. CR-06B — Isolated local/sandbox environment

Status: **VERIFIED — PR #77 / merge `a2297f6f0a4867efdb1856d31e9e8ed41895b838`**

The environment is intentionally independent from Vercel, Render and production Supabase.

Safety contract:

- backend source must be byte-for-byte unchanged under `backend/` relative to application release `136eaa60ccdf2acfeba2009f57f6c4b3b269a03c`;
- PostgreSQL is a dedicated Docker volume named for project `sports-capacity`;
- database is exactly `sports_load_test`;
- PostgreSQL port is not published to the host;
- Docker runtime network is `internal`, blocking outbound runtime traffic;
- Web Push is disabled;
- test credentials are fixed test-only values and must never be reused for production;
- Flyway must reach V18 before any load run;
- reset is fail-closed and requires `LOAD_RESET_ACK=RESET_SPORTS_LOAD_TEST_ONLY`;
- reset verifies Compose project/container/volume labels, database name and backend JDBC target before deleting the test volume.

Local startup:

```bash
git checkout main
git pull --ff-only

bash scripts/load/local-up.sh
```

Backend is intentionally not published to the host; health/metrics probes run through the isolated load-generator container.

Verify:

```bash
bash scripts/load/local-verify.sh
```

Reset between runs:

```bash
LOAD_RESET_ACK=RESET_SPORTS_LOAD_TEST_ONLY \
  bash scripts/load/local-reset.sh
```

Stop without deleting the DB volume:

```bash
bash scripts/load/local-down.sh
```

## 1.1 CR-06B verified 100-player baseline

Exact-head evidence:
- CR-06B #10 / run `47029180021`: PASS;
- Compatibility #205 / `47029180103`: PASS;
- DR #82 / `47029180049`: PASS;
- Flyway V18, 20 successful migrations;
- no Vercel/Render runtime deployment was created by the branch.

100 SSE:
- synthetic Player rows: **100**;
- actual connected SSE streams: **102**;
- error rate: **0%**;
- HTTP/SSE handshake p50/p95/p99: **178.9 / 256.9 / 262.8 ms**;
- SSE event p95: **5 ms**;
- Hikari pending peak: **0**;
- backend memory max: **311 MiB / 1536 MiB**;
- DB max connections: **11**, temp files **0**, deadlocks **0**;
- load generator remained well below its CPU/RAM limits.

Decision: 100 is accepted for progression to a separately reviewed **500 SSE** gate. This is not a production-capacity claim.

## 1.2 CR-06C 500-player SSE gate

Run `47030026593`: **PASS hard gates**.

- Player rows created: **500**.
- Actual connected SSE: **510** (500 Player + 10 Host).
- HTTP/SSE handshake errors: **0%**.
- p50 / p95 / p99 / max: **482 / 1,280 / 1,296 / 1,343 ms**.
- SSE event p50 / p95 / p99 / max: **6 / 17 / 22 / 24 ms**.
- Hikari pending peak: **0**.
- JVM used peak: ~**285 MB**; GC: **18** pauses / **371 ms** total / **142 ms** max.
- Backend Docker: CPU avg **47.23%**, peak **151.04%** on 1.5 CPU; memory max **413.8 MiB**.
- DB: CPU avg **8.47%**, peak **27.90%**, memory **80.49 MiB**, max connections **11**, temp files **0**, deadlocks **0**.
- Load generator: CPU avg **9.46%**, peak **54.11%**, memory **59.48 MiB**.

Interpretation:
- database, memory and generator are not the limiting resource at 500;
- initial 510-connection establishment drives backend CPU close to its cgroup ceiling and p95 close to the 1.5 s hard gate;
- steady SSE event delivery remains fast;
- proceed to **1,000 SSE only** to locate the capacity boundary; do not proceed to 2,000 if 1,000 fails.

## 1.3 CR-06C 1,000-player SSE baseline — FAIL

Run `47030668456` failed the capacity gate:

- 1,000 Player rows created.
- **1,020/1,020 SSE streams connected**; request failure rate **0%**.
- Handshake p50 / p95 / p99 / max: **1,498 / 2,489 / 3,257 / 3,263 ms**.
- SSE event p50 / p95 / p99 / max after connection: **8 / 23 / 63 / 67 ms**.
- Hikari pending peak: **81**.
- Backend CPU avg **61.22%**, max **153.14%** of 1.5 CPU; memory max **509.10 MiB**.
- JVM GC: **30** pauses, **544 ms** total, **163 ms** max.
- DB CPU avg **8.86%**, max **29.69%**; max connections **11**; temp files **0**; deadlocks **0**.
- Load generator CPU avg **17.36%**, max **74.26%**; memory **85.32 MiB**.

Decision: **STOP before 2,000**.

Root-cause evidence:
- Flyway V8 creates UNIQUE `personal_access_token`, so missing index is not indicated.
- Player SSE establishment resolves the token once through `findByPersonalAccessToken` before subscribing to the in-memory broker; no N+1 was found in this endpoint.
- Application config does not set a Hikari maximum; observed DB connections stay around the default-sized pool while pending rises sharply.
- Established SSE event delivery remains fast, so fan-out steady-state is not the primary bottleneck.
- DB engine/load generator/memory are not saturated.

CR-06D controlled experiment: same 1k workload, same CPU/RAM, only isolated Hikari max pool changes from **10 to 20**. This does not change production configuration.

## 1.4 CR-06D Hikari20 experiment — FAIL, partial root cause confirmed

Same 1k workload, same 1.5 backend CPU, only Hikari max pool changed 10→20.

Before → after:
- p50: **1,498 → 1,081 ms**;
- p95: **2,489 → 1,602 ms**;
- p99: **3,257 → 1,659 ms**;
- pending: **81 → 22**;
- max DB connections: **11 → 21**;
- backend CPU avg: **61.22% → 62.42%**; Docker max remains at cgroup ceiling;
- DB CPU avg: **8.86% → 10.24%**;
- 1,020/1,020 streams connected and 0 request errors in both runs.

Interpretation: pool contention is confirmed as a major contributor, but it is not sufficient by itself. The next experiment keeps Hikari20 and changes only backend CPU 1.5→2.0. No production tuning is approved from this result.

## 1.5 CR-06D Hikari20 + CPU2 experiment — FAIL

Same 1k workload with Hikari20, backend CPU changed 1.5→2.0 only:

- 1,020/1,020 SSE, 0 request errors;
- p50 **1,334 ms**, p95 **2,293 ms** FAIL, p99 **2,323 ms**;
- Hikari pending **0**;
- event p95 **20 ms**;
- backend Docker CPU avg **64.96%**, max **202.15%** of 2 CPU; memory **502 MiB**;
- DB CPU avg **11.85%**, max **44.13%**, max connections **21**, no temp/deadlock;
- loadgen CPU avg **12.44%**, max **44.44%**.

Interpretation: eliminating pool wait did not meet handshake latency. Do not keep increasing resources. Next diagnostic returns to baseline 1.5CPU/Hikari10 and changes only connection arrival shape to 50 connections per 100 ms.

## 2. CR-06C — Capacity sequence

Current CR-06 target: **2,000 concurrent Players**. The 5,000 and 10,000 stages are **DEFERRED_FUTURE_SCALE** and are not executed in the current phase.

A stage creates synthetic Player rows first. That is **not** the same as simultaneous connected clients.

Evidence fields:

- `scenario.sessions * scenario.playersPerSession` = synthetic Player rows created for the run;
- `metrics.sse.connected` = successful concurrent SSE streams actually opened by scenario D;
- HTTP request totals/latencies describe generated requests, not unique users;
- load-generator Docker CPU/RAM is recorded separately to detect generator saturation.

Required progression:

| Stage | Sessions | Players/session | Total synthetic Players | Next stage |
|---:|---:|---:|---:|---|
| 100 | 2 | 50 | 100 | only after evidence review |
| 500 | 10 | 50 | 500 | only after evidence review |
| 1,000 | 20 | 50 | 1,000 | only after evidence review |
| 2,000 | 20 | 100 | 2,000 | only after evidence review |
| 5,000 | 50 | 100 | 5,000 | **DEFERRED_FUTURE_SCALE** |
| 10,000 | 100 | 100 | 10,000 | **DEFERRED_FUTURE_SCALE** |

Run 100 SSE first:

```bash
LOAD_RESET_ACK=RESET_SPORTS_LOAD_TEST_ONLY \
  bash scripts/load/run-local-stage.sh 1000 sse 30
```

100 and 500 have been reviewed and accepted. The next explicit command is 1,000 SSE; do not run 2,000 automatically after it. Review:

- `.load-artifacts/.../evaluation.json`;
- `docker-stats.tsv`;
- `postgres-stats.tsv`;
- `report.json`;
- `loadgen.log`.

Initial stage acceptance thresholds are based on the existing isolated baseline and the current observability alert boundary:

- HTTP error rate <= 1%;
- p95 <= 1,500 ms hard gate; preferred 100-player baseline target <= 500 ms;
- p99 <= 2,500 ms;
- SSE mode must connect at least all Player streams plus one Host stream per Session;
- Hikari pending peak <= 5 for SSE/TurnCall modes, <= 25 for polling fallback;
- no backend/DB/load-generator restart or OOM;
- process CPU > 85% is a headroom warning;
- load-generator CPU/RAM saturation is a stop condition;
- database deadlocks > 0 are a stop condition;
- no larger stage starts automatically.

These thresholds are local/sandbox acceptance thresholds, **not a claim of production capacity**.

### CR-06C test modes still required after environment validation

Each scale should be evidence-driven, not one giant mixed run:

1. SSE steady-state.
2. SSE reconnect/churn.
3. Polling fallback.
4. Host concurrent writes across multiple Sessions.
5. Match start/finish.
6. TurnCall/notification workload using a non-production test sink; current CR-06B keeps Web Push disabled, so this remains a CR-06C harness task.
7. Traffic spike.
8. Recovery after spike.

The 100-player GitHub-hosted smoke validates the environment + SSE baseline only. It does not close the eight-mode CR-06C matrix.

## 3. CR-06D — Bottleneck optimization evidence template

Do not open an optimization task without a reproduced bottleneck.

For every optimization record:

- stage/mode/hardware/container limits;
- before p50/p95/p99/error/CPU/RAM/JVM/GC/Hikari/DB/SSE evidence;
- concrete root cause;
- code/query/index/config change;
- regression tests;
- same-stage after evidence;
- measurable delta;
- rollback risk.

Candidate areas are investigated only when evidence points there: indexes, slow/N+1 queries, pool saturation, transaction contention, SSE fan-out, threads, allocation/GC, cache behavior or polling amplification.

Horizontal scaling remains out of scope until shared rate limiting, scheduling, SSE fan-out and notification idempotency are ready.

## 4. CR-07 — Physical device acceptance

Status remains **UNVERIFIED_DEVICE** until observed on real hardware.

For iPhone and Android, use a permitted test Session:

- [ ] Scan Host QR and land on the expected Player View.
- [ ] Add to Home Screen; relaunch opens Player View, not Host View.
- [ ] Grant notification permission through the supported user flow.
- [ ] Lock/background the phone and receive the turn notification.
- [ ] Tap the notification and return to the correct Player/session.
- [ ] Tap `Đã thấy`; Host/Player state reconciles correctly.
- [ ] Without tapping `Đã thấy`, start the Match; Player/Host show `Đang thi đấu` and old reminder action disappears.
- [ ] Replace the Player; new Player receives the correct state/ack path and old Player cannot act.
- [ ] Use QR rescan.
- [ ] Deny then recover camera permission; verify photo/manual recovery where available.
- [ ] Go offline, reconnect and verify authoritative state restores without duplicate action.

Record device model, OS version, browser/PWA mode, release SHA and PASS/FAIL per item. Chromium/WebKit simulation is supporting automation only.

## 5. CR-14 — Real-user production UAT

Current status:

- automated/release state: **PRODUCTION_SMOKE_PASS / PRODUCTION_VERIFIED**;
- human validation state: **REAL_USER_UAT_PENDING**.

Use only a permitted production test Session. Do not touch a real Session accidentally.

- [ ] Male/female participant: `Thu đủ` uses the actual amount owed.
- [ ] Record a partial payment, then use `Thu đủ`; total does not double count.
- [ ] Reload and confirm collected/outstanding values persist.
- [ ] Delete a shuttle preset using the confirmation flow.
- [ ] Confirm historical Session cost snapshot remains unchanged.
- [ ] Start a Match while the Player has not tapped `Đã thấy`.
- [ ] Host shows `Đang thi đấu`.
- [ ] Previous reminder/ACK action is no longer actionable; no fake ACK is created.
- [ ] Walk the Host/Player operational flow and note any unnecessary English/technical wording or mobile overflow.
- [ ] Tap `Nhật ký hoạt động`; it opens and scrolls to the section, including repeated tap, without sticky-header obstruction.

If a real-user issue is reproduced: capture release SHA + Session/Match IDs as needed, add a regression test, identify root cause, fix locally, then use the normal full-regression/exact-head/release policy.

## 6. CR-02 — Actual backup verification inputs

Repository tooling already supports logical backup, isolated restore, row-count/schema comparison and Flyway verification.

If Sports Supabase/provider access is not connected here, the operator needs to obtain locally:

- database host;
- port;
- database name;
- database user;
- SSL mode/CA requirement;
- provider plan;
- managed-backup/PITR status and retention shown by provider;
- region;
- approximate DB size.

Do **not** send database passwords, connection strings containing passwords, access tokens, dumps or PII to chat/GitHub.

Safe logical backup is run locally with credentials in environment variables only. The resulting dump stays outside Git:

```bash
export PGHOST='<provider-db-host>'
export PGPORT='5432'
export PGDATABASE='<sports-db-name>'
export PGUSER='<read-capable-backup-user>'
export PGPASSWORD='<set only in your Terminal>'
export PGSSLMODE='require'

bash scripts/dr/backup-logical.sh "$PWD/.dr-artifacts"
```

Restore only to an isolated PostgreSQL target using the existing `restore-isolated.sh` guard. Then run `verify-restore.sh` to compare row counts, schema signature and Flyway head. Measure elapsed backup/restore time separately as observed RPO/RTO evidence; do not advertise an RPO/RTO guarantee from a single drill.

## 7. CR-11 — Missing cost inputs

Keep using `scripts/cost/infrastructure-cost.mjs`.

Still required before the model is complete:

- Supabase monthly plan charge and relevant database/storage/egress/backup add-ons;
- domain annual renewal cost converted to a monthly equivalent for modeling;
- paid monitoring cost, if any;
- backup-storage/retention cost, if any.

Also record Vercel and Render usage/plan evidence even when their verified base plan charge is currently zero, because overage or plan changes must not be silently ignored.

Do not send provider passwords/tokens. Screenshots or copied billing line items without secrets are enough.

Once all required monthly VND values are verified:

```bash
node scripts/cost/infrastructure-cost.mjs \
  --supabase-vnd=<monthly-vnd> \
  --domain-vnd=<annual-domain-vnd-divided-by-12> \
  --monitoring-vnd=<monthly-vnd> \
  --backup-vnd=<monthly-vnd>
```

Unknown values remain UNKNOWN, never zero. Pricing and Session quotas remain hypotheses after the cost model completes.

## 8. Residual TURN_CALL_OVERDUE=2

Evidence checked on 2026-12-03:

- one warning at backend startup reported `TURN_CALL_OVERDUE=2`;
- that interval had 0 requests, 0 5xx, 0 DB pending, 0 push failures, 0 SSE rejections and 0 frontend runtime errors;
- no later warning or error was found in the checked post-start window.

The aggregate metric does not expose TurnCall IDs, so current evidence cannot truthfully classify the two rows as actionable, historical, stale metric or implementation error.

Decision:

- do not delete/mutate production data;
- do not open a bug from the count alone;
- if the warning recurs, use a read-only production query or an authorized operational endpoint to inspect the two TurnCalls against Match status, expiry, ACK/ARRIVED state and reminder timestamps;
- open a fix only if an actionable stale reminder/business-state error is reproduced.
