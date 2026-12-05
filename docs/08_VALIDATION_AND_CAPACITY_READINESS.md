# Sports Session Platform — Validation & Capacity Readiness

## 2026-12-05 - Final isolated HTTPS UAT checkpoint

Feature commit: `c35955484b3f1553ba3bbdf1b1d79e159f212daf`.
Feature tree: `2b2aecf248947d74bf8bc4097e6977d6fe1a8807`.
Local branch: `integration/sports-online-uat`.
Remote/main baseline: `d52adf6eafb76027a32e5c1238024e48305f452f`.
Flyway V18; 39 cumulative feature paths; zero migration changes.
[PM authorization](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434470132); [Final feature build](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434524167).

Local final feature assembly/build and static HTTP smoke PASS.
Inherited parent backend 773/773, frontend 616/616 owner summary,
F02 separate 4/4, H/C and Finance scoped QA, Host Result 7/7.
See 03_TESTING_AND_QUALITY for exact evidence and scope.

F02 query count/equivalence evidence is not a new latency,
capacity or production throughput measurement. No load rerun.
Preserve CR-06 PAUSED_BY_OWNER and the historical 1k CPU
headroom warning. 2K, 5K and 10K remain unvalidated/deferred.

P0 diagnostic interrupted before trace creation, original
Owner UAT remains 10/15 with five unresolved FAILs.
Local Web Push disabled during earlier testing; that alone
does not explain core in-app notification, ACK, audio or SSE.

Preserved synthetic DB dump/list archive SHA256:
`956bf71f3e904199931b2d936a56fe1bd77aacde60a1584c895d8c6b7d0bd407`.
This is not a full restore result. D04 actual recovery remains HOLD.

Isolated HTTPS deployment, real Web Push, QR/camera, PWA
and physical iPhone validation pending. No production load
or data changes authorized.

**PRODUCTION_FREEZE / RELEASE_NO_GO.**

The feature assembly and scoped build passed on the local
candidate. Isolated HTTPS UAT has conditional authorization,
not deployment or production acceptance. All five original
Notification/Player View FAIL observations remain unresolved.
P0 diagnostic was interrupted before producing a trace.
Real Web Push NOT_TESTED; physical iPhone UNVERIFIED_DEVICE.
R04 Finance concurrency, D04 actual recovery, A0 external
equivalence/fence/drain and exact-head production CI remain open.
No production retention DELETE. EOP/IAM, PR #107 and V19
remain DEFERRED. CR-06 remains PAUSED_BY_OWNER.


## 2026-12-03 — Owner-directed capacity pause and consolidated frontend release

**CR-06: PAUSED_BY_OWNER / 2K_DEFERRED / 5K_10K_DEFERRED.** Stop further load escalation, CPU profiling and capacity experiments for now; prioritize actual user acceptance. Earlier 100/500 isolated PASS and 1,000 hard-gate PASS with CPU headroom warning (run 47044112345, 2 CPU/Hikari20) remain historical evidence only. No 2,000 run, no production capacity claim, no provider configuration or upgrade, no production load. Supersedes older next-step instructions below; resume only on explicit owner request.

**CR-14F/G/H consolidated release:** integrate PR #81 Host check-in/shared controls and responsive finance drawer (initial Compatibility 47036576430, DR 47036576327 PASS) with PR #85 duplicate advisory, masked phone suffix search and Setup roster pagination (initial combined Compatibility 47050637683, DR 47050637744 PASS). Both source histories retained; merge via one integrated PR #85 after fresh exact-head CI. No backend/schema/EOP change; Render remains unchanged. One Vercel production release for the batch, not separate production releases for each feature. Browser geometry tests in Chromium/WebKit; physical/user acceptance and production verification pending. Pagination is client-side; full roster API unchanged. Phone match is advisory four-digit suffix only. Status: **INTEGRATED / CI_PENDING / PRODUCTION_PENDING**.


## Latest 1k capacity checkpoint — CPU2

The reviewed sequence now shows:

| Configuration | p95 | p99 | Hikari pending | Result |
|---|---:|---:|---:|---|
| O(1), Hikari10, CPU1.5 | 2268 ms | 2355 ms | 55 | FAIL |
| O(1), Hikari20, CPU1.5 | 1628 ms | 1660 ms | 0 | FAIL p95 |
| O(1), Hikari20, CPU2.0 | **1428 ms** | **1465 ms** | **0** | hard gate PASS / CPU headroom warning |

The CPU2 run used 1,000 Player rows and 1,020 actual concurrent SSE streams. Backend CPU reached the configured 2-CPU ceiling, so **do not run 2k**.

Next: collect CPU profiling/root-cause evidence on the same 1k workload. Do not infer production 1k support from this isolated PASS.


## Latest CR-06 capacity evidence — Hikari20 after O(1)

Run `47042947724` confirms that Player rows and concurrent clients are distinct: 1,000 Player rows produced 1,020 actual SSE connections (1,000 Player + 20 Host).

Result: **FAIL** because p95 = 1628 ms > 1500 ms, despite 0% errors, p99 = 1660 ms and Hikari pending = 0.

This narrows the current limit:
- pool waiting was real and is removed in the experiment;
- DB engine and load generator were not saturated;
- backend CPU headroom is now the next diagnostic variable;
- no 2k stage is allowed.

If you reproduce locally, do not change multiple variables at once. The next comparable run, if needed, keeps Hikari20 and changes only `LOAD_BACKEND_CPUS=2.0`.


## Current-release local-capacity execution note — 2026-12-03

The local capacity harness now defaults to runtime release `32af4d0729c53e6c445e59f175931419bb6d8124` and its backend tree. No application runtime behavior changes in this harness slice.

The next allowed capacity experiment is **1,000 SSE again**, not 2,000. Keep backend CPU/memory, DB limits, load generator limits, fixture topology and duration unchanged; change only the isolated Hikari max pool from 10 to 20. This directly tests the remaining connection-time pool contention suggested by Hikari pending 55 after the O(1) fix.

Acceptance remains unchanged: p95 <=1500 ms, p99 <=2500 ms, error rate <=1%, all expected streams connected, and Hikari pending <=5. A PASS would still be local/sandbox evidence, not a 10k production claim.


## Current release checkpoint — CR-06D

- main/application release: `32af4d0729c53e6c445e59f175931419bb6d8124`;
- Render: `dep-dc8f83hsrm7s73cid0og` LIVE;
- Vercel frontend: unchanged; merge deployment record canceled;
- Flyway: V18;
- 100 SSE: PASS;
- 500 SSE: PASS, near latency/CPU boundary;
- 1,000 SSE: FAIL before and after O(1) admission optimization, although after evidence improved p50/p95/p99 and Hikari pending;
- 2,000 / 5,000 / 10,000: NOT RUN / BLOCKED;
- production load testing remains prohibited.



## CR-06D O(1) admission result

Status: **IMPROVEMENT_VERIFIED / 1K_FAIL**

Same-workload before → after:
- p50 **1,498 → 1,429 ms** (-4.6%);
- p95 **2,489 → 2,268 ms** (-8.9%, still above 1,500 ms);
- p99 **3,257 → 2,355 ms** (-27.7%, now below 2,500 ms);
- Hikari pending **81 → 55** (-32.1%, still above <=5);
- streams **1,020/1,020 → 1,020/1,020**;
- request errors **0% → 0%**.

The O(N²) synchronized subscription scan was a real contributor, but not the only connection-storm bottleneck. 2,000 is blocked. Do not interpret this optimization as a 1k capacity PASS.


## 2. CR-06C — Capacity sequence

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
| 5,000 | 50 | 100 | 5,000 | only after evidence review |
| 10,000 | 100 | 100 | 10,000 | final isolated target only |

Run 100 SSE first:

```bash
LOAD_RESET_ACK=RESET_SPORTS_LOAD_TEST_ONLY \
  bash scripts/load/run-local-stage.sh 500 sse 30
```

100 has been reviewed and accepted. The next explicit command is 500 SSE; do not run 1,000 automatically after it. Review:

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

The currently connected Supabase account exposes an active project whose migration history is WordSky, not Sports. Therefore Sports Supabase/provider access is still not connected/identified here. Do not infer Sports plan, backup or usage facts from the WordSky project. The operator needs to obtain locally:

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

- identify/connect the Sports Supabase project or provide its non-secret billing/usage figures; the currently visible active Supabase project is WordSky and is not valid Sports evidence;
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

## 8. Residual TURN_CALL_OVERDUE evidence

Evidence rechecked after application release `32af4d0729c53e6c445e59f175931419bb6d8124`:

- the earlier CR-14 startup interval reported `TURN_CALL_OVERDUE=2`;
- a later old-instance interval reported `turn_call_overdue=0`;
- the new production instance after PR #80 also reports `turn_call_overdue=0`;
- no production row was deleted or edited to force the metric down;
- current deployment error-log scan contains 0 errors.

Classification: the previous aggregate value 2 is **not currently reproduced**. Available aggregate evidence cannot prove whether those rows were actionable, historical, or aged out through normal lifecycle/time progression, so no implementation bug is declared.

Decision:
- do not mutate production data;
- do not open a TurnCall bug from the historical count alone;
- if overdue recurs, inspect the identifiable TurnCall read-only against Match status, ACK/ARRIVED, expiry and reminder timestamps;
- open a fix only when wrong actionable business state is reproduced.

Separate production signal: one later interval raised `HTTP_P95_LATENCY` with 28 requests, p95 6710.9 ms, 0 5xx and DB pending 0. Track it independently; it does not make the historical TurnCall count stale by itself.

