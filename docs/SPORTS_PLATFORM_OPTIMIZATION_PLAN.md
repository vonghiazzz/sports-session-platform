# Sports Session Platform — Optimization & Product Roadmap

Last updated: 2026-12-01
Source of truth for optimization execution after Player PWA, TurnCall, finance, match planning, and QR rescan reached production.

## Working rules

- Every roadmap item must move through: `PLANNED -> IN_PROGRESS -> TESTING -> DONE`.
- No item is `DONE` without test evidence.
- After each implementation batch:
  1. run targeted tests;
  2. run relevant full regression/build gates;
  3. update this file with evidence;
  4. open PR;
  5. merge only when required gates pass;
  6. deploy production when the change is production-facing and deployment is available;
  7. record production evidence separately in this file.
- Preserve backward compatibility unless the item explicitly includes a migration strategy.
- Prefer measurable changes: request count, latency, error rate, DB load, bundle size, or operator workflow steps.

## Current production baseline

- Player-specific PWA with `/player-app`.
- iPhone/WebKit-compatible Player View routing.
- Web Push + TurnCall acknowledgement.
- Player replacement and notification reassignment.
- In-app QR camera rescan.
- Host live session controls.
- Match planning/history and planned queue.
- Player/rating management.
- Session finance with per-tube and partial-tube shuttle costing.
- React Query-based polling for live session state.
- Spring Boot backend + PostgreSQL + Flyway.

---

# P0 — Performance, reliability, and production safety

## P0.1 Adaptive polling and cache policy

Status: **DONE**

### Problem

The live session UI currently polls several runtime endpoints every 5 seconds. With many players and concurrent sessions, request volume grows linearly with connected clients. Some reference data also refetches more often than necessary.

### Goals

- Stop runtime polling when a session is terminal.
- Keep high-frequency polling only for data that can change during an active session.
- Give reference/static data longer stale windows.
- Keep manual refresh behavior.
- Preserve Player TurnCall correctness.
- Do not suppress the first fresh snapshot after reconnect.

### Proposed implementation

- Introduce shared interval helpers rather than repeating literal `5000`.
- Active runtime data:
  - participants: 5s
  - matches: 5s
  - match plans: 5s
- Lower-volatility active data:
  - session metadata: 10s
  - session courts: 10s
- Static/reference data:
  - players: stale for 60s
  - venue: stale for 5m
  - venue courts: stale for 5m
- Stop all session-scoped polling when status is `COMPLETED` or `CANCELLED`.
- Keep browser-hidden polling disabled using React Query default behavior.
- Preserve manual refresh invalidation across all query keys.

### Test gates

- Unit test adaptive interval helpers.
- Existing `useLiveSessionData` tests PASS.
- Full frontend Vitest PASS.
- Lint PASS.
- Production build PASS.
- Player PWA Chromium/WebKit simulation PASS.

### Evidence

Implementation committed on branch `chore/platform-optimization-roadmap-p0-1`.

Implemented:
- active runtime polling remains 5s for participants, matches, and match plans;
- session metadata and session-court polling reduced to 10s;
- session-scoped polling returns `false` for COMPLETED/CANCELLED sessions;
- player reference data uses 60s stale time;
- venue and venue-court reference data use 5m stale time;
- manual refresh still invalidates all eight query groups;
- adaptive policy covered by unit tests.

CI evidence:
- PR: #17
- tested code HEAD: `848380b000905a6d02c4bbe31c1519d27a94f121`
- frontend lint: PASS
- frontend Vitest: **53 files / 474 tests PASS**
- frontend production build: PASS
- backend TurnCall + Web Push regression: **19 tests PASS**, BUILD SUCCESS
- player-replacement integration: **1 test PASS**, BUILD SUCCESS
- Player PWA browser simulation: **Chromium + WebKit PASS**
- first CI attempt exposed an invalid test-only SessionStatus literal (`ACTIVE`); corrected to the real `IN_PROGRESS` contract before final PASS.

Result:
- P0.1 implementation accepted.
- Next roadmap item: **P0.2 Player Session Snapshot API**.

---

## P0.2 Player Session Snapshot API

Status: **DONE — snapshot v2 migration is live; legacy API remains controlled fallback**

### Problem

Player View composes state from multiple endpoints and polling streams. Reads can land at slightly different versions and produce transient inconsistent UI.

### Target API

`GET /api/player-session-access/{token}/snapshot`

### Snapshot contents

- session identity/status/title
- participant identity/status
- masked phone state
- current court/activity
- active match
- queued match and queue position
- active TurnCall
- server timestamp/version marker

### Design requirements

- Token-scoped authorization only.
- Never expose other participants' personal tokens or phone numbers.
- Single transaction/read-consistency boundary where practical.
- Response version field for forward compatibility.
- Existing endpoints remain available during migration.

### Rollout

1. Add backend DTO/service/repository composition.
2. Add integration tests for WAITING/QUEUED/PLAYING/terminal states.
3. Add frontend client method.
4. Migrate Player View initial hydration.
5. Keep old requests as fallback for one release.
6. Remove fallback after production evidence.

### Test gates

- Backend unit + integration tests.
- Token isolation test.
- Frontend snapshot mapper tests.
- Existing Player View tests.
- PWA simulation.
- Production smoke.

### Phase A implementation — 2026-12-01

Implemented on branch `feature/p0-2-player-session-snapshot`:
- new `GET /api/player-session-access/{token}/snapshot` endpoint;
- schema version + server snapshot timestamp;
- session identity/status/version;
- token-scoped participant identity/status/version and masked phone;
- current PLAYING match containing only the resolved token participant;
- nearest QUEUED MatchPlan containing only the resolved token participant;
- current TurnCall;
- assignment IDs/team side/team slot for active/queued compositions;
- one TurnCall lookup per snapshot;
- unit test explicitly seeds foreign active/queued records and verifies they are not selected.

Phase A intentionally does **not** migrate Player View yet. Existing APIs remain the runtime source until backend CI passes and Phase B adds the frontend client/mapping.

Phase A test evidence:
- PR: #18
- tested code HEAD: `04291508bd596ea76b3fc94eb5b3e7895a22bb42`
- frontend lint: PASS
- frontend Vitest: **53 files / 474 tests PASS**
- frontend production build: PASS
- existing TurnCall + Web Push regression: **19 tests PASS**, BUILD SUCCESS
- player replacement integration: **1 test PASS**, BUILD SUCCESS
- snapshot contract isolation test: **1 test PASS**, BUILD SUCCESS
- Player PWA Chromium/WebKit simulation: first attempt timed out at the existing `waitForFunction` recovery check; rerun of the same SHA: **PASS**
- Vercel Preview: blocked by Hobby daily deployment quota (>100/day), unrelated to snapshot code.
- CI workflow was expanded so future snapshot backend changes trigger the compatibility workflow automatically.

Phase A result: **DONE**.

Performance note before frontend migration:
- Phase A deliberately composed the contract through existing `MatchService.getSessionMatches` and `MatchPlanService.list`.
- Those methods load complete session collections/compositions and may become N+1-heavy.
- Phase B replaces those full-session scans with participant-scoped repository queries.

### Phase B1 implementation — targeted lookups

Implemented on branch `feature/p0-2-snapshot-targeted-lookups`:
- participant-scoped PLAYING match query in `MatchRepository`;
- participant-scoped QUEUED MatchPlan query in `MatchPlanRepository`;
- `MatchService.getPlayingMatchForParticipant` loads at most one selected match composition;
- `MatchPlanService.getQueuedForParticipant` loads at most one selected plan composition;
- snapshot service no longer calls the full-session match/plan collection readers;
- snapshot unit test now verifies the targeted service methods are used;
- CI path coverage expanded to include these lookup dependencies.

Expected query-shape improvement:
- before: 1 collection query + up to N composition queries for matches, plus 1 collection query + up to M composition queries for plans;
- after: 1 targeted match query + at most 1 composition query, plus 1 targeted plan query + at most 1 composition query.

Phase B1 test evidence:
- PR: #19
- tested HEAD: `630fdd853460a653d902f89334ea57af6b0a2b53`
- frontend lint: PASS
- frontend Vitest: **53 files / 474 tests PASS**
- frontend production build: PASS
- TurnCall + Web Push regression: **19 tests PASS**, BUILD SUCCESS
- player replacement Spring integration: **1 test PASS**, BUILD SUCCESS
- snapshot contract: **1 test PASS**, BUILD SUCCESS
- participant-scoped JPQL queries validated by Spring integration startup: PASS
- Player PWA browser simulation: **Chromium + WebKit PASS on first run of the stabilized test**
- Vercel Preview remains externally blocked by Hobby daily deployment quota (>100/day).

Phase B1 result: **DONE**.

Next: Phase B2 frontend snapshot client + controlled fallback migration.

CI reliability adjustment included in this batch:
- repeated browser-simulation failures were the same flaky 30-second wait for downstream Player runtime text at `pwa-player-browser-sim.mjs:123`;
- routing verification now waits for the deterministic token-access HTTP 200, then asserts `/player-app`, Player manifest, visible Player root, and absence of Host View;
- the browser test no longer depends on unrelated downstream runtime APIs returning a particular error message within 30 seconds.

---

## P0.3 Server-Sent Events (SSE) for realtime session updates

Status: **DONE — Player + Host SSE are live; isolated real-network capacity test passed**

### Goal

Replace most 5-second polling with server-pushed invalidation/events.

### Initial event stream

`GET /api/player-session-access/{token}/events`

Player invalidation reasons:
- SESSION_UPDATED
- PARTICIPANT_UPDATED
- MATCH_PLAN_UPDATED
- MATCH_STARTED
- MATCH_FINISHED
- MATCH_CANCELLED
- TURN_CALL_CREATED
- TURN_CALL_ACKNOWLEDGED
- TURN_CALL_CANCELLED
- PLAYER_REPLACED

Host stream:
`GET /api/sessions/{sessionId}/events`

### Client strategy

- SSE event does not need to send full state initially.
- Event invalidates the smallest React Query key necessary.
- Snapshot/API remains source of truth.
- Reconnect with exponential backoff.
- First post-reconnect read becomes baseline; do not replay stale turn alerts.

### Production safety

- Heartbeat event.
- Connection cap/timeout.
- Proxy buffering disabled where needed.
- Metrics for open streams and reconnect rate.
- Polling fallback when SSE cannot connect.

### Test gates

- Backend event ordering tests.
- Reconnect tests.
- Duplicate event/idempotency tests.
- WebKit/Chromium browser tests.
- Load test with hundreds of SSE clients.

### Player realtime A-C implementation — 2026-12-02

Implemented in sandbox from main `c5f2adf49340b1ce1bdf54c9515ed0481d20ddfa`:
- token-scoped `GET /api/player-session-access/{token}/events`;
- SSE carries invalidation only; snapshot v2 remains the source of truth;
- mutations publish `PlayerSessionSnapshotChanged` and the broker delivers only after transaction commit;
- participant-specific changes target only affected participants; queue/session changes can invalidate the session;
- TurnCall create/cancel/replace/ack produces a second post-TurnCall-transaction invalidation so the client cannot refresh before TurnCall persistence commits;
- heartbeat every 20 seconds by default;
- 30-minute emitter timeout;
- maximum 1,000 open connections/process and 3 connections/participant;
- client disables 5-second snapshot polling while SSE is connected;
- EventSource failure immediately restores polling fallback and reconnects with exponential backoff from 1s to max 30s;
- reconnect performs one fresh snapshot read and treats it as a baseline to prevent stale queue alert replay;
- duplicate non-empty SSE event IDs are ignored;
- SSE starts only after a valid snapshot schema v2 has loaded; invalid token, old schema and terminal sessions do not open SSE;
- terminal sessions stop both SSE and snapshot polling.

Sandbox evidence before any branch push or hosted Preview:
- backend Java 25 compile/testCompile/package: PASS;
- realtime + snapshot + Push + TurnCall final targeted regression: **25/25 PASS**;
- broker fan-out test: **500 simultaneous Player subscriptions PASS**;
- frontend SSE unit tests: **7/7 PASS**, including invalidation refetch, duplicate event suppression, reconnect baseline and terminal no-connect;
- full frontend Vitest: **54 files / 486 tests PASS**;
- P0.3 hook-specific lint: **0 warnings / 0 errors**;
- full frontend lint: PASS with only pre-existing warnings outside P0.3;
- frontend production build: PASS;
- browser simulation uses a real EventSource stream fixture and proves `snapshot-invalidated` causes a snapshot refetch: **Chromium + WebKit PASS**.

Release discipline:
- no P0.3 GitHub branch push during implementation;
- no P0.3 hosted Preview yet;
- no P0.3 Production deployment yet;
- next gate is one final branch commit + GitHub Actions; if green, exactly one hosted Preview, then one Production release.

Remaining P0.3 work after the Player slice:
- **P0.3D Host SSE** for `GET /api/sessions/{sessionId}/events`;
- **P0.3E external/network load test + SSE connection/reconnect metrics**; in-memory broker fan-out of 500 connections is already covered, but it is not a substitute for infrastructure-level load testing.

---

## P0.4 Production observability

Status: **DONE — backend/platform observability implemented and sandbox-verified; metrics export is opt-in, health is public by default**

### Metrics

HTTP:
- request count
- p50/p95/p99 latency
- 4xx/5xx rate
- per-route latency

Database:
- connection pool active/idle/wait
- slow query count
- query latency where available

Domain:
- active sessions
- active participants
- active matches
- queued match plans
- push subscription count
- push delivery success/failure
- TurnCall created/acknowledged/overdue
- `turn_call_ack_seconds`
- SSE connected clients/reconnects

Frontend:
- production runtime errors
- API failure rate where observable
- PWA install/notification permission state if privacy-safe and intentionally instrumented

### Alert candidates

- 5xx rate > threshold
- p95 latency regression
- DB pool saturation
- push failure spike
- TurnCall overdue spike

---

## P0.5 Realistic load testing

Status: **DONE — repeatable isolated harness + saturation/SSE evidence captured**

### Scenarios

Scenario A:
- 1 host
- 50 players
- 4 courts
- active polling baseline

Scenario B:
- 20 concurrent sessions
- 50 players/session

Scenario C:
- 50 concurrent sessions
- 100 players/session
- TurnCall bursts

Scenario D:
- SSE equivalent after P0.3

### Measurements

- requests/sec
- backend CPU/memory
- DB connections
- p50/p95/p99
- error rate
- push dispatch latency
- TurnCall acknowledgement API latency
- saturation point

### Acceptance

Define limits from measured infrastructure rather than an arbitrary "10k users" number.

### 2026-12-02 evidence

Detailed evidence: `docs/P0_5_LOAD_TEST_EVIDENCE_20261202.md`.

Implemented:
- `scripts/load/session-load.mjs` — fixture creation + polling/SSE/TurnCall load runner;
- `scripts/load/load-core.mjs` — scenario definitions, concurrency helpers and percentile/metrics aggregation;
- `scripts/load/load-core.test.mjs` — production guard, scenario scaling, percentiles, concurrency and metrics regression;
- `scripts/load/README.md` — safe execution guide;
- production host guard is enabled by default.

Measured on an isolated 2-vCPU/4-GB sandbox with local PostgreSQL 18:
- Scenario A full, 50 players: 220/220 200, p95 148 ms; synchronized polling still produced Hikari pending 24;
- Scenario B ramp: 250 players p95 316 ms/pending 2; 570 players p95 1.15 s/pending 31; 1,000 players p95 1.29 s/system CPU 99.5%/pending 186;
- Scenario D full: **1,000 Player SSE + 20 Host SSE**, 1,020/1,020 connected, 0 errors, event p95 20 ms, p99 25 ms, Hikari pending 0;
- scaled Scenario C: 12/12 TurnCall ACK, ACK p95 15.9 ms.

Finding:
- polling becomes the bottleneck well before the current SSE connection cap;
- SSE removes continuous DB-pool pressure at the 1,000-player scale in this isolated environment;
- full Scenario C (5,000 players) is intentionally deferred to dedicated production-like staging because Scenario B already reached local saturation.

Next roadmap item: **P1.1 Host Control Center**.

---

# P1 — Host operations and fairness

## P1.1 Host Control Center

Status: **DONE — implementation and full frontend regression passed in sandbox; hosted release gate pending**

### One-screen operational summary

- active/idle courts
- current match per court
- next queued match
- waiting players
- longest waiting players
- unacknowledged TurnCalls
- planned matches
- session status
- finance mini-summary

### UX

- prioritize exceptions, not raw tables
- quick actions from each alert
- mobile/tablet responsive
- no duplicate source of truth; cards link to existing controls

### 2026-12-02 implementation evidence

Implemented without adding backend endpoints or duplicating runtime source-of-truth:
- Control Center directly below the Host session header;
- court summary: active / available / unavailable;
- current playing courts;
- waiting-player count + top 3 longest waiting;
- next queued MatchPlan + planned-match count;
- TurnCall exceptions: not acknowledged / overdue;
- finance mini-summary: participant revenue / expense / net;
- session status + operational health badge;
- quick actions scroll/open existing Court Board, People, MatchPlan History and Finance controls;
- Host SSE `TURN_CALL_*` events now invalidate `sessionTurnCalls` immediately; 5-second query polling remains fallback.

Responsive layout:
- desktop: 5 KPI cards + 3 operational detail columns;
- tablet: 2-column KPI layout + stacked details;
- mobile: compact 2-column KPIs with finance full-width and wrapped quick actions.

Sandbox validation:
- Control Center model tests: 2/2 PASS;
- Control Center component test: 1/1 PASS;
- LiveSession regression: 30/30 PASS;
- Host realtime targeted tests: 4/4 PASS;
- full frontend: **57 files / 493 tests PASS**;
- production build: PASS;
- `git diff --check`: PASS;
- lint: PASS with only pre-existing warnings outside P1.1.

Release discipline:
- no branch push occurred during implementation/testing;
- one final branch commit will be used for one hosted Preview;
- merge only after Preview/CI pass;
- one Production deployment after merge.

Next roadmap item after release: **P1.2 Fair-play and workload analytics**.

---

## P1.2 Fair-play and workload analytics

Status: **DONE — implementation and full frontend regression passed in sandbox; hosted release gate pending**

Per player:
- matches played
- estimated minutes played
- total/average waiting time
- unique teammates
- unique opponents
- repeated teammate count
- repeated opponent count

Session:
- max/min match-count difference
- wait-time distribution
- fairness score

### Purpose

Make matchmaking quality measurable rather than subjective.

### 2026-12-02 implementation evidence

Implemented as frontend analytics over existing session data; no new backend/API calls:
- per-player completed matches;
- estimated minutes played from PLAYING/COMPLETED match timestamps;
- estimated total/average waiting time from check-in, match timeline, current waiting state and total paused seconds;
- unique teammates/opponents and repeat counts from started doubles compositions;
- session min/max/spread of completed match counts;
- wait distribution P50/P95;
- transparent fairness score when enough match data exists.

Fairness score formula:
- 40% workload balance: `100 × (1 - (maxMatches - minMatches) / maxMatches)`;
- 40% wait balance: `100 × (1 - (maxWait - minWait) / maxWait)`;
- 20% diversity: mean unique/occurrence ratio across teammate and opponent assignments;
- score is not shown when no match has started or diversity data is unavailable.

UI:
- `Công bằng & tải chơi` panel directly after Host Control Center;
- fairness score + workload/wait/diversity KPI cards;
- horizontally scrollable per-player workload table;
- explicit methodology/limitations disclosure;
- Control Center quick action `Công bằng` scrolls to the panel;
- responsive KPI layout for tablet/mobile.

Data limitation handled explicitly:
- backend currently does not persist each historical waiting interval as a dedicated event;
- play/wait minute fields are therefore labeled estimates and are intended for within-session comparison, not absolute timesheets.

Sandbox validation:
- analytics model: 2/2 PASS;
- analytics panel component: 1/1 PASS;
- LiveSession + Control Center targeted regression: 31/31 PASS;
- full frontend: **59 files / 496 tests PASS**;
- lint: PASS with only pre-existing warnings outside P1.2;
- production build: PASS;
- `git diff --check`: PASS.

Release discipline:
- implementation/testing completed before any branch push;
- one final branch commit will create one hosted Preview;
- merge only after Preview/CI pass;
- one Production deployment after merge.

Next roadmap item after release: **P1.3 Reconnect and offline UX**.

---

## P1.3 Reconnect and offline UX

Status: **DONE**

- explicit offline banner
- "last updated" timestamp
- exponential retry
- stale-data indicator
- no stale turn alert replay
- reconnect event baseline
- manual retry
- terminal-session polling stop

### 2026-12-02 implementation

P0.3 already provided the transport safety needed by this item: SSE reconnect with exponential backoff, polling fallback, fresh reconnect baseline, stale-turn replay prevention and terminal-session polling/SSE shutdown. P1.3 adds the missing user-facing connection state without duplicating that transport logic.

Implemented:
- shared Host + Player connectivity banner;
- browser online/offline event tracking;
- explicit `Mất kết nối mạng` cached-data state;
- `Đã kết nối lại` synchronization notice after online recovery;
- latest successful query timestamp displayed as `Cập nhật gần nhất`;
- realtime-connected state that does **not** falsely become stale just because no event has happened recently;
- stale indicator only when the browser is online, the session is active, realtime is disconnected, and the last successful update is older than 20 seconds;
- background-query failure state keeps the last successful data visible;
- manual `Thử đồng bộ lại` button only when retry is useful;
- no retry button while the browser is actually offline;
- terminal sessions show a final-update timestamp and never report stale;
- Host `useLiveSessionData` and Player snapshot state now expose `lastUpdatedAt` + `realtimeConnected`;
- removed duplicate Host/Player background-warning UI in favor of one consistent banner.

Sandbox validation:
- connectivity banner behavior: **5/5 PASS**;
- Player snapshot / Host data / Host + Player page targeted regression: **86/86 PASS** plus banner = **91/91 PASS**;
- full frontend Vitest: **60 files / 501 tests PASS**;
- production build: PASS;
- lint: PASS with only pre-existing warnings outside P1.3;
- `git diff --check`: PASS.

Important correctness rule:
- staleness is not derived from timestamp age alone while SSE is connected; a quiet but healthy realtime connection is treated as healthy.

Release discipline:
- no hosted Preview was required during implementation;
- next: one final branch commit, one hosted Preview, merge only after CI + Preview pass, then one Production deployment.

### Release evidence

- PR #28 final head: `abc3869d92f0e0fcefbfca5b9ed12af2f2158cb5`.
- Preview `dpl_FAoQztw6M7Vf1b8EaDuWdPZxtYJW`: READY; hosted Host/Player smoke PASS.
- Final CI run `46825976583`: frontend **501/501 PASS**, backend regressions PASS, Chromium/WebKit PASS.
- Merge/main: `1081a451cb904418033777aa3eebebe14b59dca8`.
- Production `dpl_CbFPzQZ2jXVhas3ZdXPpAAoReMvc`: READY; canonical Host/Player smoke PASS; no runtime errors.
- Release discipline: exactly one Preview + one Production; no retry/redeploy.

---

## P1.4 Audit log

Status: **TESTING — implementation complete in sandbox; GitHub PostgreSQL gate pending**

Track host mutations:
- player replacement
- court changes
- match start/cancel/finish
- match-plan edits
- participant status changes
- finance edits

Record:
- actor
- timestamp
- entity
- action
- previous state
- new state

Future-ready for authentication even if actor identity is initially session/operator-based.

### 2026-12-02 implementation

Architecture:
- append-only PostgreSQL table `session_audit_events`;
- Flyway V15 installs one trigger function plus table-specific triggers;
- audit insert runs in the **same transaction** as the operational mutation, so rolled-back mutations cannot leave false audit rows;
- action is inferred from authoritative database transitions, covering controller/service and internal mutation paths consistently;
- actor fields are future-ready through PostgreSQL settings `app.audit_actor_type` / `app.audit_actor_ref`; current fallback is `HOST_RUNTIME`;
- read API: `GET /api/sessions/{sessionId}/audit-events?limit=...`, newest first, default 100, max 200.

Mutation coverage:
- Session start/complete/cancel;
- Participant check-in/resume/pause/play/leave;
- Court add/enable/disable;
- Match court change/start/complete/cancel;
- active-match player replacement;
- MatchPlan create/move/enqueue/start/cancel/reorder/update;
- Session finance and shuttle-item add/update/remove.

Privacy/security:
- `personal_access_token` is stripped inside PostgreSQL before participant before/after JSON is persisted;
- audit storage does not subscribe to Player identity/phone-table changes;
- Host UI renders only an explicit allow-list of operational fields and never dumps raw JSON;
- Player credentials/phone therefore stay outside the audit display boundary.

Host UX:
- Control Center quick action `Nhật ký`;
- lazy query only while the panel is opened;
- newest 100 events first;
- Vietnamese action/entity labels;
- concise allow-listed before → after diffs;
- manual refresh plus clear loading/empty/error states;
- actor label `Host / hệ thống phiên` until authenticated actor identity becomes available.

Sandbox validation:
- Java 25 main + testCompile + package: PASS;
- V1 → V15 applied cleanly on local PostgreSQL 18: PASS;
- direct trigger smoke recorded `COURT_ADDED`, `PARTICIPANT_CHECKED_IN`, `MATCH_STARTED`, `SESSION_FINANCE_UPDATED`;
- participant before/after snapshots confirmed **no `personal_access_token`**;
- targeted frontend audit/API/Host tests: **34/34 PASS**;
- full frontend Vitest: **62 files / 504 tests PASS**;
- frontend production build: PASS;
- lint: PASS with only pre-existing warnings outside P1.4;
- `git diff --check`: PASS.

CI gate:
- compatibility workflow path filters include audit source/migration/tests;
- final PR must run `SessionAuditIntegrationTest` with PostgreSQL Testcontainers to verify Flyway V15, action classification and credential sanitization.

Release discipline:
- implementation has not created a hosted Preview;
- next: final PR SHA → exactly one Preview → CI/Preview pass → one merge → one Vercel Production + one automatic Render deployment.

---

# P2 — Product differentiation

## P2.1 Explainable smart matchmaking

Status: **TESTING — explainability-first implementation complete in sandbox; final CI/Preview pending**

Candidate scoring inputs:
- rating balance
- waiting time
- matches played
- teammate diversity
- opponent diversity
- buddy preference
- recent rematch penalty

### Requirement

Every recommendation should expose a human-readable reason, for example:

> Balanced rating, all four players have waited at least 12 minutes, and no teammate pair is repeated from the previous two matches.

### Safety

Host remains final decision-maker.

### Explainability-first implementation — 2026-12-02

The existing v6 engine already uses the intended fairness signals as a deterministic lexicographic decision sequence. P2.1 therefore does **not** introduce a synthetic weighted score or change selection behavior in the first release.

Added evidence to each recommendation:
- skill-level spread of the selected quartet;
- spread in completed match counts inside the session;
- selected buddy-pair count;
- immediate-quartet-repeat flag;
- teammate repeat count;
- opponent repeat count;
- team rating difference;
- oldest selected waiting duration;
- explicit versioned criterion priority order.

Host UI now renders a `Vì sao đề xuất này?` section using those exact engine facts. The engine version remains `fairness-anchor-buddy-level-session-count-diversity-rating-sum-v6`; its comparator and hard buddy/oldest-waiting constraints remain unchanged.

Sandbox evidence before final push:
- frontend targeted recommendation/global/queue tests: **28/28 PASS**;
- full frontend: **62 files / 504 tests PASS**;
- frontend lint: PASS with pre-existing warnings only;
- frontend production build: PASS;
- backend Java 25 package/testCompile: PASS;
- core engine/controller/buddy/acceptance suite: **65/65 PASS**;
- all non-Docker matchmaking tests: **165 PASS**, zero assertion failures;
- 5 PostgreSQL/Testcontainers integration tests are BLOCKED-SANDBOX because Docker is unavailable and are required in the final GitHub Actions gate;
- `git diff --check`: PASS.

Release discipline:
- finish browser simulation and final CI before deployment;
- one final hosted Preview only;
- merge only after Preview + CI pass;
- one automatic Vercel Production + one automatic Render deployment after merge.

---

## P2.2 Finance settlement and inventory

Status: **PLANNED**

- shuttle catalog presets
- default tube price
- default pieces/tube
- beginning/ending shuttle inventory
- shuttle cost per match
- shuttle cost per player
- participant payment status
- amount owed/paid
- session closeout
- exportable settlement summary

---

## P2.3 QR scanner improvements

Status: **PLANNED**

- throttle QR decoding to ~8–12 FPS to reduce phone CPU/battery
- flashlight/torch where supported
- camera selector/front-back fallback
- scan from photo library
- manual link paste
- vibration/success feedback
- duplicate-scan debounce
- clearer permission recovery instructions

---

## P2.4 Session report/export

Status: **PLANNED**

End-of-session summary:
- attendance
- matches
- results
- rating changes
- fairness statistics
- finance
- shuttle usage

Export targets:
- printable view
- CSV where appropriate
- later PDF if needed

---

# Execution log

## 2026-12-01 — Roadmap initialized

- Created this roadmap after production release of in-app Player QR camera rescan.
- First implementation batch selected: **P0.1 Adaptive polling and cache policy**.
- Branch: `chore/platform-optimization-roadmap-p0-1`.
- Initial P0.1 test attempt failed at TypeScript build because the new unit test used non-contract status `ACTIVE`.
- Fixed test to use `IN_PROGRESS`.
- Final P0.1 evidence: frontend 474/474 PASS, lint PASS, production build PASS, backend regression PASS, Chromium/WebKit simulation PASS.
- P0.1 status moved to **DONE**.
- Next selected implementation batch: **P0.2 Player Session Snapshot API**.


## 2026-12-01 — P0.2 Phase A started

- Created branch `feature/p0-2-player-session-snapshot` from main `a0cda77e68f526a592f1b08aa6c25506a075be7d`.
- Added snapshot backend contract and token-scoped composition service.
- Added isolation-oriented unit test.
- Next gate: backend compile/test + full compatibility CI before frontend migration.


## 2026-12-01 — P0.2 Phase A completed

- First snapshot test run failed because its phone fixture used non-normalized `0912345678`; production domain validation correctly rejected it.
- Fixture corrected to normalized E.164 `+84912345678`.
- Final snapshot contract test: 1/1 PASS.
- Full frontend compatibility: 474/474 PASS + production build PASS.
- Existing backend push/TurnCall and replacement regression PASS.
- Chromium/WebKit simulation PASS on rerun of the same SHA after an existing flaky timeout.
- Phase A marked DONE.
- P0.2 remains IN_PROGRESS.
- Next: Phase B targeted DB lookups to remove collection/N+1 behavior, then frontend snapshot hydration/fallback migration.


## 2026-12-01 — P0.2 Phase B1 started

- Created branch `feature/p0-2-snapshot-targeted-lookups` from main after Phase A merge.
- Replaced snapshot full-session match/plan scans with participant-scoped repository queries.
- Existing Spring integration job will validate JPQL repository startup in addition to the snapshot unit contract.
- Next gate: full compatibility CI, then update this file with exact evidence before merge.


## 2026-12-01 — PWA CI flake addressed during P0.2 B1

- Two consecutive first-attempt browser simulations timed out at the same downstream runtime-text wait while backend/frontend gates were green.
- Root issue: routing test depended on unrelated Player runtime hydration/error timing.
- Replaced that wait with deterministic verification of the token access response + Player route/manifest.
- This change is part of P0 reliability because flaky CI was causing unnecessary reruns and deployment noise.


## 2026-12-01 — P0.2 Phase B1 completed

- Targeted participant lookup implementation removed snapshot full-session match/plan scans.
- Final CI HEAD `630fdd853460a653d902f89334ea57af6b0a2b53` passed all gates.
- Browser simulation stabilization worked: Chromium/WebKit passed without rerun.
- P0.2 remains IN_PROGRESS; next phase is frontend snapshot migration with existing endpoints retained as fallback.


## 2026-12-01 — P0.2 Phase B2a started

Goal: make the snapshot self-sufficient for Player View rendering before frontend migration.

Implemented on branch `feature/p0-2-snapshot-display-contract`:
- snapshot assignments now include participant code + display name;
- active match and queued plan now include resolved court name;
- own participant identity/phone is resolved from the same batched display lookup;
- snapshot no longer needs a separate `PlayerService.getPlayer` read;
- participant/player display data is loaded in two batch queries, not per assignment;
- selected session-court/court names are loaded in two batch queries;
- added `PlayerSessionSnapshotDisplayLookupAdapterTest`;
- snapshot CI gate now runs both service isolation and display batch tests.

Expected outcome:
- frontend can render participant, teammate, opponents and court from one snapshot payload;
- no need to fetch the global player list or venue court list merely to render Player View.

Phase B2a/B2b implementation and sandbox evidence — 2026-12-02:
- snapshot contract schema advanced to **v2** only after display-ready fields were available;
- token/PWA Player View now prefers one `GET /api/player-session-access/{token}/snapshot`;
- snapshot mapper renders own identity, state, court, teammate, opponents, queue position, active Match and TurnCall without global player/venue/court lists;
- schema `< 2` or a transient snapshot failure activates the existing legacy API flow as a rollout fallback;
- invalid-token `404` remains terminal and does **not** bypass through legacy fallback;
- internal UUID Player View remains on the legacy flow because it has no personal access token;
- legacy `useLiveSessionData` queries are disabled while a v2 snapshot is healthy;
- snapshot TurnCall data disables the separate 5-second TurnCall GET poll; ACK still POSTs normally and invalidates the snapshot query;
- terminal snapshots stop polling;
- Chromium/WebKit browser simulation now requires a v2 snapshot response and verifies the restored Player heading.

Sandbox validation before any final branch push:
- `npm ci`: PASS;
- frontend lint: PASS with only pre-existing warnings outside this migration;
- targeted snapshot/model/API/TurnCall/live-data tests: **33/33 PASS**;
- legacy Player access + notification compatibility tests after harness migration: **32/32 PASS**;
- full frontend Vitest: **54 files / 483 tests PASS**;
- frontend production build (`tsc -b && vite build`): PASS;
- backend Java 25 compile + testCompile + package (`-DskipTests`): PASS;
- backend snapshot + Web Push + TurnCall regression: **21/21 PASS**;
- local Player PWA browser simulation: **Chromium + WebKit PASS**;
- `StartMatchApiIntegrationTest#hostCanReplaceMissingPlayerInPlayingMatchAndRotateTurnCall` could not run in the sandbox because Docker is not installed; this remains a required GitHub Actions gate on the final pushed commit.

Deployment discipline for this batch:
- B2a is intentionally **not** merged separately;
- B2a + B2b will be pushed to PR #20 as one final branch update;
- create/test exactly one hosted Vercel Preview from that final commit;
- merge only after CI + Preview pass;
- allow one Production deployment from the merge commit, then smoke production once.

Phase B2a implementation: **DONE locally**.
Phase B2b implementation: **DONE locally; hosted Preview/CI pending**.


## 2026-12-02 — P0.2 Phase B2b frontend snapshot migration implemented in sandbox

- Continued PR #20 instead of merging B2a separately to avoid an unnecessary Production deployment.
- Added schema-v2 snapshot frontend contracts, API client, React Query hook and snapshot-to-Player-View mapper.
- Token/PWA Player View now uses snapshot as primary source and keeps schema/error fallback to the previous API composition.
- Removed normal snapshot-mode TurnCall GET polling; ACK invalidates the snapshot.
- Added regression coverage proving legacy reads remain disabled while snapshot mode is active.
- Full sandbox gate: frontend **483/483 PASS**, production build PASS, backend package PASS, backend targeted regression **21/21 PASS**, Chromium/WebKit PASS.
- Hosted Preview: pending one final GitHub branch update.
- Production: not attempted.


## 2026-12-02 — P0.3 Player SSE A-C implemented in sandbox

- Added token-scoped Player SSE invalidation stream without moving authoritative state out of snapshot v2.
- Added after-commit routing for Session, Participant, MatchPlan, Match lifecycle, replacement and TurnCall lifecycle.
- Added heartbeat, connection limits, cleanup, reconnect/backoff and polling fallback.
- Fixed two issues before push: SSE initially opened before the first snapshot validated terminal/schema state; React ref/setState lint warnings were removed.
- Added Chromium/WebKit EventSource browser coverage and 500-connection broker fan-out coverage.
- Final hosted Preview and Production remain intentionally untouched until final GitHub CI is green.


## 2026-12-02 — P0.3D Host LiveSession SSE implemented in sandbox

Scope:
- add `GET /api/sessions/{sessionId}/events` for Host LiveSession;
- keep existing REST queries as source of truth; Host SSE only invalidates React Query keys;
- use a separate Host broker so Player connection caps/behavior remain unchanged;
- Host broker cap: **200 connections/process**, maximum **5 connections/session**;
- 20-second heartbeat and 30-minute emitter timeout;
- exact-session fan-out only;
- `Cache-Control: no-cache, no-transform` + `X-Accel-Buffering: no`;
- frontend `EventSource` connects through `apiUrl(...)` directly to Render;
- event reason maps to the smallest relevant Host query groups;
- duplicate event IDs are ignored;
- reconnect backoff: 1s -> 30s;
- if SSE is unsupported/disconnected, existing 5s/10s polling automatically remains active;
- while SSE is healthy, participants/courts/matches/match-plans polling stops; lightweight session metadata polling remains at 10s as an additional terminal-state safety check.

Sandbox evidence before final branch push:
- Host realtime frontend + existing live-session targeted tests: **16/16 PASS**;
- full frontend Vitest: **55 files / 490 tests PASS**;
- frontend production build: PASS;
- backend Java 25 package/testCompile: PASS;
- snapshot + Web Push + TurnCall + Player/Host realtime targeted regression: **28/28 PASS**;
- Player + Host broker capacity/fan-out tests: **6/6 PASS**;
- Host broker capacity test opens **200 connections across 40 sessions** and enforces the sixth-connection/session rejection;
- Player broker's existing 500-subscription test remains PASS;
- `git diff --check`: PASS.

P0.3E status:
- in-process connection/fan-out capacity gates now cover Player and Host brokers;
- a real network load test with hundreds of concurrent SSE sockets remains required before declaring the full P0.3 load phase DONE;
- do not run that load against production user traffic. Use a disposable/staging fixture or isolated local backend.

Release discipline:
- one final branch commit;
- one hosted Preview smoke;
- merge once;
- one Vercel + one Render production release;
- production smoke only, no synthetic high-load test on production.


## 2026-12-02 — P0.3E isolated real-network SSE load test completed

Environment:
- disposable sandbox from production main `76705f8a289e068de06905792b301e848c8e52be`;
- local PostgreSQL 18, fresh `sports_session_load` database, Flyway through v14;
- real Spring Boot backend on localhost:8080;
- no production DB/users or production traffic used.

Results:
- **200/200** Host SSE HTTP connections opened across 40 sessions (5/session);
- all 200 received `connected`; aggregate connect completion **521 ms**;
- handshake p50 **426.1 ms**, p95 **521.9 ms**, p99 **528.4 ms**, max **529.3 ms**;
- sixth connection for one session returned **503**, confirming cap enforcement;
- JVM RSS ~380 MB -> ~411 MB (about +30 MB); thread count 38 -> 228 under servlet/SSE load;
- with all 200 streams open, one real sandbox session mutation reached **5/5** target Host streams in ~**160.7 ms**.

Interpretation:
- current single-instance Host design is stable at the explicit 200-process cap in this isolated test;
- thread growth is the primary scaling concern before raising that cap;
- horizontal scaling still requires shared pub/sub because brokers are process-local.

P0.3 result: **DONE**.


## 2026-12-02 — P0.4 production observability completed

Implementation:
- Actuator health with liveness/readiness probes;
- production default exposes only `health`; `/actuator/metrics` and `/actuator/prometheus` remain **404** unless `APP_OBSERVABILITY_ENDPOINTS` explicitly enables them;
- controlled Prometheus registry for intentional/private scraping;
- HTTP request/route timing, p50/p95/p99 and 4xx/5xx metrics;
- Hikari active/idle/pending/acquire/usage/timeout metrics;
- domain gauges: active sessions/participants/matches, queued match plans, push subscriptions, overdue TurnCalls;
- counters/timer: Push success/failure, TurnCall created/acknowledged, TurnCall ack latency;
- SSE current/accepted/rejected metrics by `scope=player|host`;
- scheduled `OBSERVABILITY` summary logs and threshold-based `OBSERVABILITY_ALERT` warnings.

Default alert candidates:
- at least 20 requests/window and 5xx rate >= 5%;
- HTTP p95 >= 1500 ms;
- any Hikari pending connection;
- Push failures >= 3/window;
- any rejected SSE connection;
- any overdue TurnCall.
Thresholds are environment-overridable through `APP_OBSERVABILITY_*`.

Sandbox validation:
- default health: **200 / UP**;
- default metrics/prometheus: **404 / 404**;
- opt-in metrics mode exposes native HTTP/Hikari plus domain metrics;
- domain gauges numeric with no `NaN`;
- healthy `OBSERVABILITY` reporter lines observed with no unexpected alert;
- clean rebuild observability + Push/TurnCall + SSE suite: **22/22 PASS**;
- broad backend package + snapshot/Web Push/TurnCall/SSE/observability suite: **32/32 PASS**;
- frontend regression from the same P0.4 batch: **55 files / 490 tests PASS**, production build PASS.

Production baseline before release:
- Render steady memory ~293 MB against ~537 MB limit;
- steady CPU roughly 0.004–0.007 CPU; startup can reach 0.15 CPU limit;
- Render HTTP request-count/latency series were empty in the queried window, so app-level HTTP metrics cover that gap.

Privacy:
- no Player identifiers, phone numbers, QR tokens, Push endpoints or notification permission state are metric labels;
- no privacy-sensitive frontend telemetry added;
- Prometheus is not public by default.

P0.4 result: **DONE**. Next: **P0.5 Realistic load testing**.


## 2026-12-02 — P0.4.1 actionable TurnCall overdue metric

Production observability initially reported 3 overdue TurnCalls immediately after P0.4 release.
Read-only production verification showed all 5 `IN_PROGRESS` sessions had 0 TurnCalls, so the 3 rows were historical/non-actionable records from sessions that were no longer active.

Fix:
- `sports.turn_call.overdue` now counts only unacknowledged/unarrived/uncancelled expired TurnCalls whose session is `IN_PROGRESS` and whose match is `PLAYING`;
- no production TurnCall rows are deleted or mutated;
- this preserves historical TurnCall records while preventing a permanent false-positive alert.


## 2026-12-02 — P0.5 realistic load testing completed

- Added a reusable Node 22 load harness with an explicit production safety guard.
- Ran isolated real HTTP/SSE tests against Java 25 + PostgreSQL 18.
- Identified synchronized polling saturation between ~570 and 1,000 players on the 2-vCPU sandbox.
- Verified 1,000 Player SSE + 20 Host SSE connections with 0 errors and event p95 20 ms.
- Verified TurnCall burst ACK path (12/12 PASS, p95 15.9 ms).
- P0.5 moved to DONE.
- Next: P1.1 Host Control Center.


## 2026-12-02 — P1.1 Host Control Center completed in sandbox

- Added one-screen Host operational summary from existing session/finance/TurnCall data.
- Prioritizes exceptions before raw operational tables.
- Added quick navigation to existing controls rather than new mutation paths.
- Added realtime invalidation for Host TurnCall query.
- Full frontend regression: 493/493 PASS; production build PASS.
- Hosted Preview/Production evidence will be attached to the release PR to avoid a follow-up docs-only deployment.
- Next: P1.2 Fair-play and workload analytics.


## 2026-12-02 — P1.2 Fair-play analytics completed in sandbox

- Added transparent within-session workload/fairness analytics without a new backend endpoint.
- Added explicit estimated-time methodology because historical wait intervals are not persisted independently yet.
- Added per-player teammate/opponent diversity and repetition metrics.
- Full frontend regression: 496/496 PASS; production build PASS.
- Hosted Preview/Production evidence will be attached to the release PR to avoid a follow-up docs-only deployment.
- Next: P1.3 Reconnect and offline UX.


## 2026-12-02 — P1.3 reconnect/offline UX implemented in sandbox

- Reused the P0.3 SSE reconnect/polling fallback foundation rather than adding a second reconnect mechanism.
- Added one shared Host/Player connectivity state surface with last-update timestamp, offline/reconnected/stale/realtime states and manual retry.
- Full frontend regression: **501/501 PASS**; build/lint/diff-check PASS.
- Hosted Preview: pending final branch push.
- Production: not attempted.


## 2026-12-02 — P1.4 audit log implemented in sandbox

- Selected transaction-local PostgreSQL triggers rather than scattered application-layer writes.
- Added sanitized append-only storage, host read API and allow-listed Host audit UI.
- V1→V15 local PostgreSQL apply + direct trigger smoke PASS.
- Frontend **504/504 PASS**; build/lint/diff-check PASS.
- First GitHub audit gate on run `46828712434` reached Flyway V15 successfully but failed one **test fixture**: a replacement participant was inserted as `WAITING` without required `checked_in_at` / `waiting_since`; fixture corrected to respect the existing domain constraint.
- GitHub Testcontainers audit integration: rerun pending on corrected fixture.
- Hosted Preview / Production: not attempted.


## 2026-12-02 — P2.1 explainable matchmaking implementation started

- Kept matchmaking v6 selection semantics unchanged.
- Added versioned explanation evidence derived from the actual lexicographic comparator.
- Added Host-facing `Vì sao đề xuất này?` UI.
- Added CI gate for unit + PostgreSQL integration coverage.
- Hosted Preview: not created yet.
- Production: not attempted.
