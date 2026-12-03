# CR-16B — Active Session Release Gate Architecture

**Task:** SPORTS-CR16B-DESIGN-01
**Status:** DESIGN COMPLETE / PM REVIEW REQUIRED / IMPLEMENTATION NOT AUTHORIZED
**Baseline:** `main` at `d52adf6eafb76027a32e5c1238024e48305f452f`
**Scope:** Design only. No source, provider settings, production deployment, or PR #99 changes.

## 1. Executive decision

CR-16B must separate **business activity state** from **deployment state**. A deployment is not safe merely because the backend health endpoint returns UP, no browser tabs are visible, or SSE connection count is zero.

The authoritative source for active business sessions is the primary PostgreSQL database. A risky backend release must fail closed if that state cannot be read or reconciled. The gate must prevent a new Session from entering `IN_PROGRESS` in the gap between checking the count and beginning deployment.

### Proposed release policy

| Release class | Can release while sessions are active? | Required control |
|---|---|---|
| Safe frontend-only | Yes, conditionally | No API contract break; do not force reload; retain old tab state |
| Backward-compatible backend | Not on current topology | Require verified zero-downtime rollout, graceful shutdown and readiness; current Render single-instance setup does not prove this |
| Risky backend | No | Quiesce new sessions, wait for authoritative active count = 0, drain writes |
| Database migration | Depends on migration class; current startup-Flyway path requires backend release gate | Expand/contract, lock review, backup/restore evidence; destructive migration requires zero sessions and explicit approval |
| Emergency security release | May override the zero-active-session requirement only when state is known | Two-person audited override, narrow patch, no destructive migration; unknown count remains NO-GO |

**Important:** “Backward-compatible” describes API/schema compatibility, not runtime availability. The current Render service has one instance, auto-deploys commits to `main`, and has no configured health-check path. A backend restart can therefore interrupt HTTP/SSE even when the code is backward-compatible.

## 2. Audit — verified current-state facts

All facts below were checked against source/configuration on the baseline main SHA above. These are not claims that CR-16B has been implemented.

### 2.1 Session and match lifecycle

- `SessionStatus`: `PLANNED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED` — `backend/src/main/java/com/sportssession/platform/session/domain/SessionStatus.java`.
- `Session.start()` allows only `PLANNED -> IN_PROGRESS`; `complete()` allows only `IN_PROGRESS -> COMPLETED`.
- `MatchStatus`: `CREATED`, `PLAYING`, `COMPLETED`, `CANCELLED`.
- `MatchService.startMatch()` locks the Match and Session, validates Court and Participants, and writes Match/Court/Participant playing state in one transaction.
- `SessionService.completeSession()` locks the Session and rejects completion while a Match is `PLAYING`.
- **Race gap:** `SessionService.startSession()` currently loads the Session without the existing `findByIdForUpdate` lock. A release check followed by a concurrent Session start is not currently fenced.
- **Consistency gap to account for:** `SessionService.cancelSession()` uses a non-locking load and the domain permits cancellation from `IN_PROGRESS`; it does not perform the same playing-Match check as completion. The gate must detect child runtime state that conflicts with the Session status rather than trusting only the parent status.

Relevant source:
- `session/domain/Session.java`, `SessionStatus.java`
- `session/infrastructure/SessionRepository.java`, `SessionEntity.java`
- `session/application/SessionService.java`
- `match/domain/Match.java`, `MatchStatus.java`
- `match/application/MatchService.java`
- `match/infrastructure/MatchRepository.java`

### 2.2 MatchPlan and queue

- `MatchPlanStatus`: `PLANNED`, `QUEUED`, `STARTED`, `CANCELLED`.
- `match_plans` and `match_plan_participants` are persisted in PostgreSQL.
- Queued plans have a positive position; a partial unique index protects a queue position per Court.
- Starting a queued plan locks the plan, Session, Court and queue, checks that the plan is first, creates/starts the Match transactionally, marks the plan `STARTED`, and compacts the queue.
- A `QUEUED` plan is not by itself a playing Match. Its parent Session being `IN_PROGRESS` is nevertheless an active Session and must block risky backend release.

Relevant source:
- `matchplan/domain/MatchPlanStatus.java`
- `matchplan/application/MatchPlanService.java`
- `matchplan/infrastructure/MatchPlanRepository.java`
- `V5__create_match_plan_queue.sql`, `V12__add_planned_match_plan_status.sql`

### 2.3 Finance

- Finance is persisted in `session_finances`, `session_finance_shuttle_items`, and `session_finance_participant_payments`.
- Finance closure is represented by `session_finances.closed_at`; it is separate from Session lifecycle status.
- `SessionFinanceService.save()` and `close()` lock the parent Session row before changing finance.
- A completed Session may still have an open finance ledger. It is not an active sports Session, but a concurrent finance write must drain before backend shutdown/migration. Do not require every historical finance ledger to be closed before every compatible release.
- Payment audit trigger and settlement constraints were introduced in V16; shuttle inventory snapshots in V18.

Relevant source:
- `sessionfinance/application/SessionFinanceService.java`
- `sessionfinance/infrastructure/SessionFinanceRepository.java`
- `sessionfinance/domain/SessionFinance.java`
- `V13__create_session_finance.sql`, `V16__add_session_finance_settlement.sql`, `V18__add_shuttle_inventory_snapshot.sql`

### 2.4 SSE and Web Push

- Host and Player SSE brokers keep active emitters in JVM-local concurrent maps; they are not durable event stores.
- Both brokers use 30-minute emitter timeouts and 20-second heartbeats. Host has a 200 total / 5 per Session cap; Player has a 1,000 total / 3 per participant cap.
- Host client reconnects with bounded backoff and invalidates Session queries on reconnect. Player client reconnects with bounded backoff, refetches the authoritative snapshot after reconnect, and polls the snapshot every 5 seconds while realtime is disconnected.
- SSE event IDs are in-memory sequence numbers. They are useful for duplicate suppression within the client connection lifecycle, not durable replay across backend process restarts.
- The Service Worker has no fetch handler; it is used for Player Web Push and notification clicks. It does not own Session/Queue/Finance state.
- TurnCall is persisted in `sports_private.turn_calls`; lifecycle creation is after transaction commit. The reminder scheduler and push delivery are asynchronous; Web Push TTL is 30 seconds.
- No Redis service or Redis-backed broker was found in the current application/runtime configuration. A Redis outage test is therefore a future topology simulation; current acceptance should also simulate SSE transport/process loss.

Relevant source:
- `session/realtime/HostSessionRealtimeBroker.java`
- `session/realtime/PlayerSessionRealtimeBroker.java`
- `session/realtime/HostSessionRealtimeListener.java`, `PlayerSessionRealtimeListener.java`
- `frontend/src/features/live-session/useHostSessionRealtime.ts`
- `frontend/src/features/player-session/usePlayerSessionSnapshot.ts`
- `frontend/public/sw.js`
- `notification/turncall/TurnCallLifecycleListener.java`, `TurnCallReminderScheduler.java`
- `notification/push/PlayerTurnPushDeliveryService.java`
- `V10.1__create_turn_call_runtime.sql`

### 2.5 Frontend and backend deployment

**Vercel — read-only observed state**
- Project: `sports-session-platform-web`, Vite, Node `24.x`.
- Production alias: `sports-session-platform-web.vercel.app`.
- Latest observed production deployment: `dpl_mWLXL24n791pDHb7BRWQHDr4PG6G`, READY, commit `d52adf6e...`, branch `main`.
- `frontend/vercel.json` contains Player/SPA rewrites and security headers; it does not declare an `ignoreCommand`.
- Vercel Git deployment records show production deployments from `main`. The exact project auto-deploy setting was not exposed by the read-only project detail response and must be re-verified before implementation.
- PR #99 remains OPEN / UNMERGED on this audit baseline; its classifier is not part of main and no provider setting is changed by this design.

**Render — read-only observed state**
- Service: `sports-session-platform-api`, ID `srv-dal4upm7bikc73eda3dg`.
- Repository branch: `main`; root directory: `backend/`.
- `autoDeploy=yes`, trigger `commit`.
- One instance, Free plan, Oregon; `healthCheckPath` is empty; maintenance mode disabled.
- Latest observed deploy: `dep-dc8jm74s728c7388mal0`, LIVE on `d52adf6e...`.
- Thus merging a backend commit to main currently triggers Render deployment automatically. There is no effective PM-controlled gap between merge and backend deploy in the observed Render configuration.

### 2.6 Shutdown, health and database compatibility

- `backend/src/main/resources/application.yml` enables Flyway at application startup and sets Hibernate `ddl-auto: validate`.
- Current migration head is V18; `FlywaySchemaIntegrationTest` asserts successful migrations through versions 1–18.
- The same configuration exposes Actuator health/probes, but does not declare `server.shutdown: graceful` or `spring.lifecycle.timeout-per-shutdown-phase`.
- `HealthController /api/health` returns a static `UP`; it is not a DB/migration readiness check.
- Render has no configured `healthCheckPath` in the observed service settings.
- Backend Docker image builds the JAR with `mvn -DskipTests package`; tests are therefore a separate CI gate, not part of the Docker build.
- Flyway is currently coupled to application startup rather than a separately controlled migration job.

Relevant source:
- `backend/src/main/resources/application.yml`
- `backend/Dockerfile`
- `shared/api/HealthController.java`
- `backend/src/test/java/com/sportssession/platform/support/FlywaySchemaIntegrationTest.java`
- `backend/src/main/resources/db/migration/`

### 2.7 GitHub release-control baseline

- The inspected `main` branch reports `protected=false`; required status checks are not enforced by branch protection.
- Existing workflows cover tests, browser compatibility, load/restore drills and validation. No dedicated controlled production release workflow was identified in the workflow list.
- The current Render auto-deploy-on-commit behavior is the most important release-gate gap.

## 3. Proposed architecture

### 3.1 Authoritative active-session count

Use the **primary PostgreSQL writer**, not browser tabs, SSE emitter counts, Web Push subscriptions, Redis, metrics or client presence.

Proposed count:

```sql
SELECT COUNT(DISTINCT s.id)
FROM sessions s
WHERE s.status = 'IN_PROGRESS'
   OR EXISTS (
       SELECT 1 FROM matches m
       WHERE m.session_id = s.id AND m.status = 'PLAYING'
   )
   OR EXISTS (
       SELECT 1 FROM session_participants p
       WHERE p.session_id = s.id AND p.status = 'PLAYING'
   )
   OR EXISTS (
       SELECT 1 FROM session_courts c
       WHERE c.session_id = s.id AND c.status = 'PLAYING'
   );
```

Rules:
- Count each Session once, even if several Courts/Matches are active.
- Every `IN_PROGRESS` Session counts, including queue/waiting periods when no Match is currently `PLAYING`.
- Child `PLAYING` state counts defensively even if parent Session is unexpectedly terminal/PLANNED.
- Return a separate consistency-anomaly indicator when child runtime state conflicts with parent Session state. Any anomaly is NO-GO pending reconciliation.
- Query the writer with a fresh committed view and record observation timestamp, DB identity and query result. Never silently substitute a cached/replica/metrics count.
- `UNKNOWN` is a first-class result, not zero.

### 3.2 Durable release-gate state

**Proposal, not current schema:** add one durable singleton gate record in PostgreSQL, plus append-only audit records. Example conceptual fields:

- `gate_id`, `mode`, `release_id`, `release_class`, `target_commit_sha`, `target_services`
- `lease_owner`, `lease_expires_at`, `heartbeat_at`, `version`
- `requested_at`, `requested_by`, `reason`
- last verified active count, anomaly count and observation time

Modes:
- `OPEN`: normal Session start and business writes.
- `QUIESCE_REQUESTED`: deny new Session starts; allow existing Sessions to finish normally.
- `DRAINING`: active count is zero; stop admitting new business mutations and wait for in-flight writes to finish.
- `DEPLOYING`: exact approved artifact is being deployed.
- `VERIFYING`: deployment/health/schema verification.
- `RECOVERY_REQUIRED`: outcome or health is uncertain; fail closed until an operator reconciles.
- `EMERGENCY_DEPLOYING`: audited emergency path.

The state and audit record must survive process restart. Do not store the authoritative gate in JVM memory or Redis.

### 3.3 Race-free Session-start fence

A simple “read count, then deploy” check is unsafe: a Host can start a Session after the count query returns zero.

Proposed database-level admission fence:
1. The gate transition to `QUIESCE_REQUESTED` takes an exclusive lock on the singleton gate row.
2. A Session transition `PLANNED -> IN_PROGRESS` must take a compatible shared lock on that same row and verify mode is `OPEN`.
3. The lock ordering serializes the race:
   - If Session start commits first, the gate transition waits; the subsequent authoritative count includes that Session.
   - If quiesce commits first, the Session-start transaction observes `QUIESCE_REQUESTED` and is rejected/retried.
4. Prefer a database-enforced trigger/constraint or equivalent DB transaction barrier so an old application instance cannot bypass the fence. An application-only check is insufficient during mixed-version rollout.
5. The initial “gate-aware backend + fence” bootstrap release itself must use a planned maintenance window/zero-active-session release, because the currently deployed version does not yet enforce this fence.

Do not block Match start/finish for Sessions already in progress during `QUIESCE_REQUESTED`; they must be allowed to finish. Only after the active count reaches zero should the gate enter `DRAINING`.

### 3.4 Business-write drain

After active count reaches zero:
- Transition to `DRAINING` using the same database barrier.
- New mutations receive an explicit retryable response; never return success for a write that was not committed.
- Wait for in-flight Match, Queue, Session and Finance transactions to commit/rollback.
- Preserve the Finance form's unsaved client state when the API is temporarily unavailable; do not clear the dirty form or show success until the server confirms persistence.
- Existing persisted Queue, Match, Session and Finance rows are not copied to local state or reconstructed from SSE.

A shared DB row/advisory lock held for the lifetime of each business-write transaction is the proposed coordination primitive. The gate obtains the exclusive lock to establish a drain boundary; exact implementation and lock ordering require a dedicated concurrency review.

### 3.5 Graceful shutdown and connection recovery

Before stopping the backend:
- Mark readiness false while keeping liveness separate.
- Stop admitting new business writes after the gate enters `DRAINING`.
- Publish a `server-draining` SSE event if possible, then close emitters deliberately; do not wait 30 minutes for normal emitter timeout.
- Allow ordinary in-flight HTTP transactions to finish within a bounded grace period.
- Stop schedulers/workers after claimed work reaches a safe checkpoint. Persisted TurnCalls remain the recovery source; expired/acknowledged/cancelled calls must not be re-delivered.
- On reconnect, Host refetches the complete Session/Participants/Courts/Matches/MatchPlans/TurnCalls snapshot; Player refetches the authoritative snapshot. Polling fallback remains active when SSE is unavailable.
- Never require a browser tab or SSE connection to count an active Session.
- Never force reload a Host or Player view while Session is active, a Match is PLAYING, or a form has unsaved changes.

The current Player hook already has a 5-second snapshot polling fallback and refreshes on SSE reconnect. Host reconnect triggers broad query invalidation. CR-16D may strengthen bounded polling and explicit server-draining UX; CR-16B must not regress current recovery behavior.

### 3.6 Migration and compatibility boundary

- Current Flyway head is V18 and migrations run on application startup.
- Use expand/contract:
  1. Additive expand migration (new nullable columns/tables/indexes) that old and new code can both tolerate.
  2. Deploy code that reads/writes both compatible shapes.
  3. Backfill separately with bounded batches and observable progress.
  4. Only after old code is no longer deployed and rollback window expires, perform destructive contract migration in a separately approved release.
- Review table locks, index build strategy, migration duration, rollback and restore before each migration.
- Flyway versioned migrations are not assumed reversible. A code rollback does not reverse a committed schema migration.
- For destructive/contract migration: zero active Sessions, zero in-flight writes, verified backup, tested restore path, explicit PM approval and post-migration integrity checks.
- Do not bundle an unreviewed destructive migration with a normal feature deployment.

### 3.7 Emergency override

Emergency override may bypass the **zero-active-session** requirement only when:
- The active-session state is known and the count/anomaly result is recorded.
- A documented incident/security ticket and exact commit SHA exist.
- PM and Security approvers explicitly accept the operational interruption risk (two-person approval).
- The patch is narrowly scoped and tested; no destructive migration or irreversible data rewrite is bundled.
- The audit record captures actor/approver references, reason, incident ID, active count, timestamp, target services, SHA, expiry and outcome.

**Unknown active-session state remains NO-GO**, including for emergency releases. Emergency override is not permission to guess that the count is zero or bypass data-integrity, artifact provenance and health checks.

## 4. Release classification and decision owner

See `CR16B_STATE_MATRIX.md` and `CR16B_RELEASE_SEQUENCE.md`.

The deployment orchestrator must classify the artifact before merge/deploy. A PR merge is not a release approval. For the current Render service, auto-deploy on main must be disabled or otherwise gated in a later PM-approved infrastructure change; this design does not change it.

## 5. Non-goals and ownership

- No IAM replacement, Host identity, tenant ownership, Player identity, phone uniqueness or security-boundary changes.
- No public release-management endpoint or unauthenticated admin dashboard.
- No CR-16H dashboard implementation.
- No provider settings changes in this design task.
- No Redis dependency is proposed as a source of truth.
- Team A owns product/runtime behavior and release safety design. Any authenticated multi-tenant release-management UI/authorization contract is referred to Team B.

## 6. Open decisions for PM

1. Approve the proposed PostgreSQL gate row + DB-enforced Session-start fence.
2. Approve the two-person emergency override policy and confirm approver roles.
3. Approve the one-time bootstrap maintenance window to introduce gate-aware backend/fence.
4. Decide whether Render auto-deploy should be disabled and replaced by an explicit release workflow (separate settings approval required).
5. Decide whether the gate state/audit tables are in the Sports schema or a separate operational schema.
6. Approve current-topology rule: no backend restart during active Sessions until zero-downtime deployment is demonstrated.

**No implementation is authorized by this document.**


---

# Revision 2 finalization — SPORTS-EOP-PARALLEL-02

**Canonical task:** Issue #103 / Master Plan #102 Revision 2. This section supersedes any earlier abbreviated classification or migration wording in this document.

## A. CR-15E release reconciliation

**Status: PRODUCTION_VERIFIED / REAL_UAT_PENDING.**

- PR #97 merged from exact head `589f607800b52af2d2093d2fae6b6381233d6ff7` to merge SHA `d52adf6eafb76027a32e5c1238024e48305f452f`.
- Exact-head workflow [47079291054](https://github.com/vonghiazzz/sports-session-platform/actions/runs/47079291054) completed SUCCESS. Jobs `frontend-unit`, `backend-push`, and `player-pwa-browser-simulation` all succeeded.
- Vercel production deployment `dpl_mWLXL24n791pDHb7BRWQHDr4PG6G` is READY, source SHA d52adf6, with alias `sports-session-platform-web.vercel.app`.
- Render production deployment `dep-dc8jm74s728c7388mal0` is LIVE on d52adf6. Build and startup succeeded; Flyway validated 20 migration entries, schema stayed at V18, and no migration was required. Render startup/error scan reported clean.
- Generic external HTTP smoke was unavailable from the runner due DNS/network restrictions. This remains a limitation; provider-native deployment, startup, alias, CI and runtime-error evidence are verified.

Security caveat: the shared Session management URL is for trusted operators only. It is not a credential and does not implement Host IAM, tenant authorization, per-Host permission or audit attribution. Do not share it publicly.

PR #99 remains OPEN / UNMERGED under the quota/deployment hold. Vercel Ignored Build Step cancellation does not save deployment quota or solve the Hobby 100 deployments/day limit. Do not merge PR #99 or change provider settings in this task. CR-16A audit in PR #95 is not repeated.

## B. Final release classes — normative policy

| Class | GO | WAIT | NO-GO |
|---|---|---|---|
| Safe frontend-only | Active Sessions may continue when backend/API/schema is unchanged, old tabs remain functional, no forced reload occurs, and exact frontend CI/artifact checks pass. | Wait for PM release approval or compatibility evidence. | Any hidden backend/schema dependency, forced reload, dirty-form loss, or unknown artifact provenance. |
| Backward-compatible backend | On a future proven multi-instance/rolling topology, active Sessions may continue only after readiness, graceful termination, shared durable state and old/new compatibility are demonstrated. | On current Render one-instance topology, wait for active count = 0, then drain writes. | Unknown active count, unverified readiness, unbounded shutdown or incompatible old frontend/schema. |
| Risky backend | GO only after quiesce fence, count = 0, anomalies = 0, write drain, exact-head tests and recovery plan. | While existing Sessions finish in QUIESCE_REQUESTED. | Count > 0, UNKNOWN, anomaly, incomplete drain or unverified rollback/forward recovery. |
| Expand migration | Additive DDL may be online only with a separately proven migration job, lock budget and old/new code compatibility. | Current startup-Flyway + one-instance Render path waits for zero active Sessions and write drain. | Unknown lock behavior, incompatible old code, missing backup/recovery evidence or migration bundled without approval. |
| Contract/destructive migration | Only after old code is retired, active count = 0, no writes, verified backup/restore, exact integrity checks and explicit PM/DB approval. | Separate later release after expand/backfill window. | Any active Session, unknown state, old code dependency, missing restore proof or unreviewed destructive DDL. |
| Emergency security | May bypass zero-count requirement only with known count, anomaly=0, two distinct approvals, incident ID, exact source SHA + immutable artifact digest, scoped patch and append-only audit. Still fences new starts and drains in-flight writes. | Await second approval or fresh active-state observation. | UNKNOWN/stale/inconsistent state, missing artifact provenance, missing incident/approvers, or destructive migration in the emergency bundle. |

Backward compatibility is an API/schema property; it does not prove zero-downtime process replacement. Current Render has one instance, auto-deploys main commits, and has no configured healthCheckPath. Treat any backend restart as interruptive until a separately approved topology test proves otherwise.

## C. Race-free quiesce and write-drain contract

The previous high-level proposal is refined to two independent transaction barriers. Proposed advisory keys are `(16416, 2)` for Session-start admission and `(16416, 1)` for business-write drain; these values require collision review before implementation.

1. Every PLANNED → IN_PROGRESS transition acquires the admission key shared lock and checks the durable gate mode is OPEN. A DB trigger enforces this so an old application instance cannot bypass it.
2. OPEN → QUIESCE_REQUESTED acquires the admission key exclusive lock, updates the gate row and appends audit in one transaction. If a Session start held the shared lock first, it commits before quiesce and is included in the subsequent count. If quiesce holds the exclusive lock first, the later Session start waits and is rejected after it sees QUIESCE_REQUESTED.
3. While QUIESCE_REQUESTED, existing IN_PROGRESS Sessions may finish normally. Their Match/Queue/Finance writes remain allowed.
4. When the primary DB reports active count 0 and anomaly count 0, DRAINING acquires the write-barrier exclusive lock. DB triggers on business tables hold the shared write-barrier lock for each mutation transaction. The exclusive lock waits for in-flight Finance, Session, Match, Queue, rating and notification writes to commit/rollback.
5. While holding the exclusive write barrier, gate updates mode to DRAINING and appends audit. After commit, later writes obtain shared lock, see DRAINING and receive retryable maintenance rejection. Reads remain available when service health permits.

Lock order and trigger attachment must be integration-tested on PostgreSQL. The complete proposed DDL and table inventory are in [CR16B_MIGRATION_PROPOSAL.md](./CR16B_MIGRATION_PROPOSAL.md). It is review-only, not an executable migration.

## D. Team C call-to-court compatibility

The call-to-court phase is part of the existing parent Session and does not create another Session. The parent Session remains IN_PROGRESS while waiting for per-player acknowledgement; therefore it remains counted as active even though Match has not yet officially entered PLAYING. Team A does not edit Match, TurnCall, scheduler, Player notification, Host ACK UI or Service Worker files. After Team C's schema contract is accepted, Team A's consistency query and generic write-barrier trigger inventory must include any new pending-call/reservation tables and states.

## E. Source map and bounded implementation

- [Source-to-requirement map](./CR16B_SOURCE_REQUIREMENT_MAP.md) traces lifecycle, Match/MatchPlan, Queue, Finance, SSE/PWA, TurnCall, Flyway, Render, Vercel and exact PR #97 evidence to source/configuration.
- [Bounded implementation plan](./CR16B_IMPLEMENTATION_PLAN.md) defines seven independently tested phases, stop conditions, ownership and rollback/recovery.
- [Migration proposal](./CR16B_MIGRATION_PROPOSAL.md) contains proposed state/audit DDL, active-count SQL and lock protocol. It is not a Flyway migration and is not authorized for execution.

## F. Governance boundary

Master Plan #102 is canonical. The repository root `docs/01_MASTER_PLAN.md` is PM-owned and is intentionally not modified by Team A. Team A reports status in Issue #103 and these Team A-owned documents. No Team B audit files or Team C Match/TurnCall/notification files are changed by this PR.

**No source implementation, executable migration, provider setting, merge or deployment is included.**
