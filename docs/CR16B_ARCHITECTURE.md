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


---

# PM-required correction set — SPORTS-CR16B design review

**Review status:** DESIGN CORRECTED / NOT IMPLEMENTED. This section supersedes any earlier abbreviated trigger, inventory, snapshot, role or deployment-control statements in this document.

## 1. Session-start admission trigger — INSERT and UPDATE

The database fence must cover both entry paths into `IN_PROGRESS`:

- `INSERT` where `NEW.status = 'IN_PROGRESS'`.
- `UPDATE` where `NEW.status = 'IN_PROGRESS'` and the old status differs (normally PLANNED → IN_PROGRESS).

The trigger must not inspect `OLD` on INSERT. It obtains the shared Session-admission transaction lock, reads the singleton gate mode, and permits the transition only in OPEN. A missing gate row or read error is UNKNOWN and rejects the transition. The trigger is attached to `BEFORE INSERT OR UPDATE OF status` on `public.sessions`.

The generic write-barrier trigger must execute first for the same Session row. Use deterministic trigger names (for example `trg_01_release_write_barrier` then `trg_02_release_session_admission`) and verify PostgreSQL's alphabetical same-kind trigger ordering in integration tests. Both triggers run in the caller's transaction and their transaction-level advisory locks are held until commit/rollback.

The database trigger is authoritative. An application pre-check is useful for UX but cannot be the only fence. Every application instance and background job that can write `sessions` must connect using a restricted role; no runtime/job role may own the table, disable triggers, set replica mode, or assume a migration/owner role.

## 2. V18 mutable-table inventory and indirect writes

The V1–V18 migration audit identifies **21 mutable business tables** plus one sequence. Every table below is in the proposed write-barrier inventory; there are no exclusions among the 21 business tables.

- `public.players`
- `public.player_sport_profiles`
- `public.venues`
- `public.courts`
- `public.sessions`
- `public.session_participants`
- `public.session_courts`
- `public.matches`
- `public.match_participants`
- `public.player_ratings`
- `public.rating_events`
- `public.match_plans`
- `public.match_plan_participants`
- `public.rating_adjustments`
- `public.session_finances`
- `public.session_finance_shuttle_items`
- `public.session_finance_participant_payments`
- `public.session_audit_events`
- `public.shuttle_catalog_presets`
- `sports_private.player_push_subscriptions`
- `sports_private.turn_calls`

Also inventory `public.players_player_code_seq` (V9). It is a sequence, not a table: runtime receives only the minimum USAGE/SELECT required for player-code generation, never UPDATE/ALTER/OWNERSHIP. A rejected INSERT may consume a sequence value before the BEFORE trigger rejects it; sequence gaps are acceptable and are not business data loss.

### Indirect trigger writes that must be covered

V15 creates `write_session_audit_event()` and AFTER triggers on Sessions, Participants, SessionCourts, Matches, MatchParticipants, MatchPlans, SessionFinance and shuttle items. These write `public.session_audit_events` inside the originating transaction.

V16 creates `write_session_finance_payment_audit_event()`; INSERT/UPDATE/DELETE on `session_finance_participant_payments` also writes `session_audit_events`.

The write-barrier must cover the source table and the audit table. Indirect audit rows commit/rollback atomically with their source mutation. Cascading deletes must also be covered, including session finance, shuttle items, payment rows, session audit rows, Player push subscriptions and Match TurnCalls. Do not assume a parent-table trigger alone protects direct DML to a child table.

The V15/V16 audit trigger functions are currently invoker-security functions. If runtime direct INSERT on `session_audit_events` is revoked, the future migration must convert those functions to narrowly scoped SECURITY DEFINER functions owned by a non-login audit role, with fixed search_path and only the required SELECT/INSERT privileges. Runtime may have SELECT for audit views, but no direct INSERT/UPDATE/DELETE/TRUNCATE.

### Explicit exclusions

- `flyway_schema_history`: migration metadata, not business state. Excluded from the generic business barrier, but writable only by the separate migration identity during an approved DEPLOYING phase.
- PostgreSQL system catalogs, `pg_catalog`, `information_schema`, statistics views and provider logs: platform metadata/observability, not application business tables.
- Proposed `sports_ops.release_gate_state` and `sports_ops.release_gate_audit`: future control-plane tables, not V18 business tables. Only release coordinator transition functions may mutate them; the runtime application/job roles receive no direct DML.
- `players_player_code_seq`: separately privilege-protected as described above, not treated as a table.

The exact 21-table inventory and per-table ownership/write paths are in [CR16B_STATE_MATRIX.md](./CR16B_STATE_MATRIX.md) and [CR16B_SOURCE_REQUIREMENT_MAP.md](./CR16B_SOURCE_REQUIREMENT_MAP.md).

## 3. Runtime/job role non-bypass requirements

The current repository does **not** prove a safe role split. `application.yml` enables Flyway at application startup and the Flyway configuration uses the application datasource unless a separate Flyway connection is configured. The datasource username has an environment fallback of `postgres`. The actual Render username, role attributes, memberships and grants are not visible in repository configuration and have not been verified. Treat this as a release blocker, not as proof that production runs as postgres.

Proposed role separation (names are design aliases, not verified existing roles):

| Role | Login | Purpose | Privileges |
|---|---:|---|---|
| `sports_schema_owner` | NOLOGIN | Own existing business tables/schema and migration-owned objects | Owner privileges; never used by app/job |
| `sports_migrator` | LOGIN, CI/migration job only | Flyway/DDL execution | May SET ROLE to schema owner; credentials absent from runtime app |
| `sports_app_runtime` | LOGIN | HTTP/API application | Explicit SELECT/INSERT/UPDATE/DELETE only; no ownership, TRUNCATE, DDL, CREATE, role escalation or replication privileges |
| `sports_job_runtime` | LOGIN if separately deployed | Rating/notification/background workers | Same restricted DML envelope as runtime; no elevated role membership |
| `sports_gate_owner` | NOLOGIN | Own gate tables and SECURITY DEFINER transition/guard functions | Minimum gate-state/audit and read access |
| `sports_audit_owner` | NOLOGIN | Own V15/V16 audit functions | Minimum SELECT needed by audit function and INSERT on session_audit_events |
| `sports_release_coordinator` | LOGIN, restricted operator/workflow only | Call gate transitions and request approved deploy | EXECUTE on approved transition functions only; no direct gate-table DML or business-table DDL |

Mandatory restrictions for every app/runtime/job login:
- `NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`.
- Not owner of business tables, schemas, trigger functions or gate objects.
- No membership in schema-owner, migration, gate-owner or audit-owner roles; no SET ROLE path to them.
- No CREATE on database or application schemas.
- No TRUNCATE, REFERENCES, TRIGGER, ALTER, DROP or ownership privileges.
- No ability to disable triggers or set `session_replication_role = replica`.
- No ability to run Flyway migrations or modify `flyway_schema_history`.
- Revoke PUBLIC schema/table/function defaults and grant only the explicit privileges required.

TRUNCATE is not protected by row-level DML triggers. Revoke TRUNCATE from all runtime/job roles and add statement-level BEFORE TRUNCATE rejection triggers on the 21 business tables as defense in depth. DDL/ALTER/DROP/trigger-disable are owner-level operations; prevent them by role ownership/membership separation, not by assuming a row trigger can intercept DDL. A database superuser/provider administrator can always bypass application triggers; such access must be break-glass, dual-controlled and audited outside the application role.

Trigger functions use SECURITY DEFINER only where required, owned by NOLOGIN roles, with fully schema-qualified object references and a fixed search_path such as `pg_catalog, sports_ops, public, sports_private, pg_temp` (temporary schema last). Revoke EXECUTE from PUBLIC. Grant EXECUTE on trigger functions to the migration/owner identity that creates the triggers; do not grant direct invocation to runtime. Grant EXECUTE on release transition functions only to the release coordinator. Verify privileges with `has_table_privilege`, `pg_roles`, `pg_auth_members`, `pg_trigger`, `pg_proc` and `pg_locks` in an isolated database before implementation.

Because current Flyway runs at application startup, the proposed split requires a separate migration job/credential and disabling startup Flyway in the runtime process. No provider/runtime setting is changed by this design.

## 4. One-observation active-state and anomaly result

Active count and integrity anomaly count must be returned by **one SQL statement**, executed against the PostgreSQL primary after the admission fence has committed. The statement uses one READ COMMITTED MVCC snapshot and returns:
- `known/unknown`;
- distinct active Session count (NULL when UNKNOWN);
- anomaly count;
- `statement_timestamp()`;
- database/server identity;
- `pg_is_in_recovery()`.

If the query fails, source is a replica, the primary cannot be proven, or any session-runtime orphan/cross-session reference is found, return UNKNOWN/NO-GO. Never combine a cached count from one query with anomaly count from another observation.

The integrity sweep covers the Session runtime graph: Session→Venue; Participant→Session/Player; SessionCourt→Session/Court/Venue; Match→Session/SessionCourt; MatchParticipant→Match/SessionParticipant with matching Session; MatchPlan→Session/SessionCourt/started Match with matching Session; MatchPlanParticipant→Plan/Participant with matching Session; Finance→Session; shuttle item→Finance; participant payment→Finance/Participant with matching Session; TurnCall→Session/Match/Participant/Player/Court with matching Session/Player relationships; PushSubscription→Participant; SessionAuditEvent→Session; and rating event→Match/PlayerRating/participating Player consistency where applicable.

A missing parent or inconsistent reference is an anomaly even when the row is not currently PLAYING. The gate returns UNKNOWN rather than trusting a partial graph. Team C CALLING/reservation status is not inferred from current V18 TurnCall fields; include new pending-call/reservation states in the query only after Team C's schema is accepted. The parent IN_PROGRESS Session is already active during the call-to-court phase.

## 5. Isolation, locks, timeouts and coordinator ordering

Use READ COMMITTED for coordinator transactions. Do not use REPEATABLE READ for the count-after-lock protocol because a snapshot acquired before waiting on an advisory lock can be stale. The count and anomaly CTE is one statement, so both values share the same snapshot.

Candidate advisory keys remain `(16416, 2)` for Session admission and `(16416, 1)` for the write barrier. The identified Rating advisory lock (1381258801,1) is distinct from CR16B; database-wide collision review has NOT been run. Before implementation, inspect `pg_locks` and every connected service/job in the target database, reserve the namespace and record the result. If a collision is found, choose a new reviewed pair before migration.

Proposed initial bounded settings (must be load-tested and PM-approved):
- `lock_timeout = 5s` per lock acquisition attempt.
- `statement_timeout = 10s` for the active-state observation.
- Write-drain exclusive-lock attempts retry only until a configurable overall drain deadline (initial proposal: 2 minutes); timeout aborts the release attempt and never kills an application transaction.
- Quiesce wait deadline is separately configurable (initial proposal: 30 minutes); expiration aborts before deployment and restores OPEN only after proving no deployment started.
- Keep PostgreSQL's configured deadlock_timeout; record the actual server setting rather than changing it from the application role.

SQLSTATE behavior:
- `55P03` lock timeout: rollback that coordinator transaction, re-read gate version/mode, retry within the deadline; otherwise NO-GO.
- `40P01` deadlock and `40001` serialization failure: PostgreSQL aborts the transaction; retry the idempotent gate transition in a new READ COMMITTED transaction at most three times with bounded jitter. If still failing, RECOVERY_REQUIRED and no deploy.
- `57014` statement timeout, connection failure or failover: observation is UNKNOWN; no deploy.
- Business trigger rejection uses a stable message token `SPORTS_RELEASE_GATE_CLOSED` with SQLSTATE `55P03`; map only that token to HTTP 503. Do not map every lock timeout to maintenance.

Exact coordinator sequence:
1. Verify external deployment control is closed (Render auto-deploy off; manual deploy authority restricted), PM approval, release class, exact source SHA and immutable artifact digest.
2. In a short READ COMMITTED transaction, take admission lock exclusive `(16416,2)`, lock gate row FOR UPDATE, require OPEN, write QUIESCE_REQUESTED + audit, commit.
3. Poll the one-statement primary observation. Count > 0 means WAIT; UNKNOWN/anomaly means NO-GO.
4. When poll shows zero, start a new READ COMMITTED transaction, take write-barrier lock exclusive `(16416,1)`. This waits for all in-flight business DML (including Finance and indirect audit writes).
5. While holding the exclusive write barrier, execute the same one-statement active-count/anomaly observation again. If count > 0 or UNKNOWN/anomaly, rollback/release the barrier and return to WAIT/NO-GO. If zero/anomaly=0, lock gate row FOR UPDATE, require QUIESCE_REQUESTED, update DRAINING + audit, commit. New writes then acquire the shared barrier and are rejected because mode is DRAINING.
6. Transition to DEPLOYING with exact SHA/digest and audit; readiness false; close/drain HTTP and SSE.
7. Trigger provider deployment only through the restricted release coordinator. Verify provider-reported deployed SHA/artifact digest equals the approved values.
8. Verify schema, readiness, health, queue/match/finance integrity and connection recovery. Transition VERIFYING then OPEN only after all checks pass. Unknown provider outcome or mismatch => RECOVERY_REQUIRED; never auto-open.

Emergency release follows the same admission fence and write barrier. It may bypass the zero active-count condition only with known anomaly-free state and two distinct approvals; after the write barrier is acquired, new business mutations are rejected while the active Sessions remain persisted at their last committed state. Unknown state cannot be overridden.

## 6. Finance write-drain contract

Verified current endpoints:
- `GET /api/sessions/{sessionId}/finance` — read only.
- `PUT /api/sessions/{sessionId}/finance` — `SessionFinanceService.save()`.
- `POST /api/sessions/{sessionId}/finance/close` — `SessionFinanceService.close()`.

Verified write path:
- Both save and close are transactional and lock the parent Session row.
- Save upserts the aggregate `session_finances` row, deletes/reinserts shuttle snapshots, and when participantPayments is supplied deletes/reinserts absolute `amount_owed`/`amount_paid` values.
- Participant payment rows have primary key `(session_id, session_participant_id)`; the write path sets absolute amounts and does not increment `amount_paid`. Repeating the same PUT cannot add the same payment twice.
- Close updates `closed_at = COALESCE(closed_at, ?)`; repeating close is state-idempotent.
- V15/V16 triggers append indirect `session_audit_events` rows. The generic barrier must cover all direct Finance tables and those trigger writes in the same transaction.
- Shuttle Catalog create/update is a separate global write path to `shuttle_catalog_presets`; include it in the barrier inventory.

During QUIESCE_REQUESTED, existing Session Finance saves/close may finish while active Sessions drain. DRAINING obtains the exclusive write barrier and waits for every Finance transaction. After DRAINING, return HTTP 503 with stable code `SPORTS_RELEASE_GATE_CLOSED` and bounded `Retry-After` (initial proposal: 5 seconds). Trigger failure rolls back the entire transaction; do not return partial success.

The current `GlobalExceptionHandler` has no release-gate 503 mapping; current lock/conflict handlers map pessimistic/optimistic locking to 409. A future implementation must add a dedicated token-aware 503 handler and must not map generic `55P03` lock timeouts to maintenance.

Frontend: keep Finance form dirty, retain entered values, do not clear rows or show success, do not auto-submit/retry. After Retry-After or operator notice, refetch current ledger before explicit retry. Same PUT payload is absolute/replacement semantics; close is COALESCE-idempotent. If the client needs duplicate audit-event suppression across an ambiguous response, add a request idempotency key in a separately reviewed API contract; do not convert payments to additive increments.

## 7. Render auto-deploy bypass — hard release blocker

Current verified service metadata: Render backend is one instance, branch main, `autoDeploy=yes`, healthCheckPath empty. The application release gate cannot prevent Render from starting a deployment before the new application is running.

Required external operational control (not performed here):
1. PM separately approves changing Render Auto-Deploy to Manual/Off (`autoDeploy=false` / provider's equivalent).
2. Restrict manual deploy permission and Render deploy API token ownership to the release coordinator/authorized release operators; ordinary PR merge and routine application runtime credentials must not be able to trigger a production deploy.
3. Release coordinator verifies no deploy is already in progress, engages the database gate, then triggers a deployment pinned to the approved commit/artifact.
4. Verify Render's resulting deployment metadata reports the exact approved SHA/digest before reopening the gate.
5. If the provider cannot pin/verify the artifact, backend release remains NO-GO.

Until this external bypass is closed and verified, **all backend production releases are NO-GO**, even if the database gate implementation later passes. No Render setting, token or service was changed by this design task.

**No source implementation, executable Flyway migration, production DB access, provider setting, merge or deployment is included.**

## Round 3 SQL authority

[Migration Proposal](CR16B_MIGRATION_PROPOSAL.md) and its sole [disposable SQL contract](CR16B_POC/gate.sql) supersede earlier illustrative SQL, row-only locking and isolation descriptions. Runtime writers must acquire W at transaction entry before domain locks; statement and row triggers are backstops. READ COMMITTED applies to writers and coordinator. Ten POC groups are prepared, not executed; existing 98 acceptance IDs are unchanged. No production gate or provider change is authorized.
