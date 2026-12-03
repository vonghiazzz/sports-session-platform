# CR-16B — Source-to-Requirement Map

- **Task:** SPORTS-EOP-PARALLEL-02 / Issue #103
- **PR:** #101 (existing PR; no duplicate)
- **Mode:** DESIGN FINALIZATION ONLY
- **Source baseline:** `main@d52adf6eafb76027a32e5c1238024e48305f452f`
- **Audit date:** 2026-12-03

## Evidence labels

- **VERIFIED** — directly inspected in current main source/configuration or provider deployment metadata.
- **GAP** — required behavior is not currently implemented or not proven by the available evidence.
- **PROPOSED** — future CR-16B design; not a current runtime guarantee.
- **TEAM C OWNED** — inspect/coordinate only; Team A must not edit those files.
- **PROVIDER VERIFIED** — read-only provider metadata or deployment record.

## 1. Requirement traceability

| Requirement | Current source / evidence | Verified current behavior | Gap / proposed control | Owner |
|---|---|---|---|---|
| R-01 Session lifecycle | `session/domain/SessionStatus.java`, `Session.java`; V2 | Session states are PLANNED, IN_PROGRESS, COMPLETED, CANCELLED. `start()` only accepts PLANNED; `complete()` only accepts IN_PROGRESS. | Active Session means parent status IN_PROGRESS, even between queue turns. | A |
| R-02 Session start serialization | `session/application/SessionService.java#startSession`; `session/infrastructure/SessionRepository.java#findByIdForUpdate`; `SessionEntity.java` | startSession currently uses non-locking `findSessionEntity()`; repository already exposes pessimistic `findByIdForUpdate`; entity has JPA `@Version`. | DB-enforced admission fence plus explicit row lock. Serialize start against QUIESCE_REQUESTED. | A |
| R-03 Session terminal consistency | `SessionService#completeSession`, `#cancelSession`; `SessionActiveMatchLookup` | Completion locks Session and blocks while a Match is PLAYING. Cancellation uses a non-locking load and does not apply the same PLAYING-Match check. | Count child PLAYING states defensively; review cancellation invariant with Team C call lifecycle before implementation. | A + C dependency |
| R-04 Match lifecycle | `match/domain/MatchStatus.java`, `Match.java`; V3 | Current statuses: CREATED, PLAYING, COMPLETED, CANCELLED. | Team C is changing call-to-court lifecycle. Team A must not edit Match/TurnCall files. Parent IN_PROGRESS Session protects call-to-court time even before official PLAYING. | C owned; A consumes |
| R-05 Match start transaction | `match/application/MatchService.java#startMatch`; `MatchRepository#findByIdForUpdate`; Session runtime lookup | Locks Match, Session, Court and Participants; validates status and writes Match/Court/Participant state in one transaction. | Gate must not interrupt in-flight transaction; generic write barrier must cover these tables. | A design / C code ownership |
| R-06 MatchPlan / queue | `matchplan/domain/MatchPlanStatus.java`; `MatchPlanService#start`; `MatchPlanRepository`; V5, V12 | Persisted PLANNED, QUEUED, STARTED, CANCELLED states; queued position is persisted and uniquely indexed per Court. Start locks plan/queue and creates the Match in the transaction. | Count parent Session, not queue length or playing Match count. Drain queue writes before shutdown. | A |
| R-07 Participant/Court runtime | `session/domain/ParticipantStatus.java`, `SessionCourtStatus.java`; V2 | Participant and Court runtime statuses are persisted and linked to Session. | A terminal/PLANNED parent with child PLAYING/reserved state is anomaly / NO-GO. Extend anomaly query for Team C's accepted call/reservation states when their schema is known. | A + C dependency |
| R-08 Finance durability | `sessionfinance/application/SessionFinanceService.java`; `SessionFinanceRepository.java`; `SessionFinance.java`; V13/V16/V18 | Finance save/close locks parent Session row; settlement and shuttle snapshots are persisted; closed_at is separate from Session status. | Drain all in-flight Finance transactions; preserve dirty UI state on retryable maintenance response. Do not require historical Finance ledgers to be closed. | A |
| R-09 Finance audit | V15/V16; Session audit and Finance payment trigger | Finance payment changes are audited in the database. | Release gate audit is separate, append-only and records operator/approver refs. Do not overwrite business audit history. | A |
| R-10 Host SSE | `session/realtime/HostSessionRealtimeBroker.java`, `HostSessionRealtimeListener.java`; `frontend/.../useHostSessionRealtime.ts` | JVM-local emitters, 30-minute timeout, 20-second heartbeat, max 200 total / 5 per Session; reconnect triggers broad query invalidation. | No durable replay; close on drain and refetch authoritative Host snapshots. Connection count is not an active-session source. | A |
| R-11 Player SSE/snapshot | `PlayerSessionRealtimeBroker.java`; `usePlayerSessionSnapshot.ts` | JVM-local emitters; 30-minute timeout, 20-second heartbeat, max 1,000 total / 3 per participant. Player reconnect refetches snapshot; 5-second polling fallback when realtime is unavailable. | Preserve snapshot recovery; do not reload the PWA or rely on emitter count. | A |
| R-12 Service Worker / PWA | `frontend/public/sw.js`; `registerServiceWorker.ts` | Service Worker handles Player Web Push and notification click; no fetch handler is installed. | No Session/Queue/Finance source of truth in Service Worker cache. Keep Player route and notification click behavior stable. | A |
| R-13 TurnCall / Web Push | `notification/turncall/TurnCallLifecycleListener.java`, `TurnCallReminderScheduler.java`; `PlayerTurnPushDeliveryService.java`; V10.1 | TurnCall records are persisted in sports_private; lifecycle creation is after commit; reminder scheduler polls; push delivery is asynchronous and TTL-bounded. | Team C owns this lifecycle now. Release gate must drain/stop workers safely and preserve persisted call state; do not edit these files. | C owned; A integration |
| R-14 Active-session authority | `sessions`, `matches`, `session_participants`, `session_courts`; V2/V3 | All candidate business state is persisted in PostgreSQL. No authoritative aggregate active-session counter exists. | Proposed query on primary writer: distinct Session IDs with IN_PROGRESS parent or child PLAYING state; UNKNOWN/anomaly => NO-GO. | A |
| R-15 Gate persistence/audit | No existing release-gate table/service found in current schema/source. | No durable release gate currently exists. | Proposed sports_ops singleton gate row and append-only audit table; see migration proposal. | A |
| R-16 Graceful shutdown/readiness | `backend/src/main/resources/application.yml`; `backend/Dockerfile`; `HealthController.java` | Actuator health/probes exposed; static `/api/health` returns UP. No server graceful-shutdown setting found in application.yml. Docker image runs one Spring Boot process. | Add graceful shutdown/readiness semantics and distinguish liveness/readiness; test on actual single-instance Render topology. | A |
| R-17 Flyway compatibility | `application.yml`; `db/migration/V1..V18`; `FlywaySchemaIntegrationTest` | Flyway runs on app startup; Hibernate ddl-auto=validate; test asserts schema through V18. PR #97 release validated 20 migration entries while schema stayed V18. | Gate startup migration separately by class; expand/contract; no production migration in this task. | A |
| R-18 Render release control | Read-only service metadata for `srv-dal4upm7bikc73eda3dg`; deploy `dep-dc8jm74s728c7388mal0` | One instance; autoDeploy=yes on main; healthCheckPath empty; maintenance disabled. Latest observed deploy LIVE on d52adf6. | Merge can trigger backend deploy today. Provider settings cannot be changed in this task; current restart requires zero active Sessions. | A / PM provider approval |
| R-19 Vercel release control | Read-only project/deployment metadata for `prj_en9a85rHS4kNjqlLo2FTU7w1UPJm` | Vite project; Node 24.x; production alias; latest observed dpl_mWL... READY on d52adf6. `frontend/vercel.json` defines rewrites/headers, not a deploy gate. | Safe frontend-only can run during active Sessions only with API compatibility and no forced reload. Exact auto-deploy settings require separate read-only verification before future implementation. | A / PM provider approval |
| R-20 Main/CI governance | GitHub branch metadata; workflow inventory | Main observed unprotected; no dedicated controlled production release workflow found in current workflow inventory. | Branch protection / required checks and release orchestration are separate PM-approved governance work. | PM |
| R-21 Emergency override | No existing emergency release gate/audit mechanism found. | No two-person override implementation exists. | Require incident ID, exact source SHA + immutable artifact digest, known active count/anomaly=0, two distinct approvers, reason/scope and append-only audit. | A / PM + Security |
| R-22 PR #99 / quota hold | PR #99 and Master Plan #102 | PR #99 implementation accepted, still OPEN/UNMERGED. | Preserve hold. Ignored Build Step does not save deployment quota and does not solve Hobby 100 deployments/day. | PM |
| R-23 CR-15E reconciliation | PR #97, run 47079291054, Vercel/Render deployment records | Exact-head CI and both provider deployments verified; no Flyway migration required. | Status PRODUCTION_VERIFIED / REAL_UAT_PENDING; retain shared URL security caveat. | A |

## 2. CR-15E exact evidence

- PR #97: https://github.com/vonghiazzz/sports-session-platform/pull/97
- Exact PR head: `589f607800b52af2d2093d2fae6b6381233d6ff7`.
- Exact-head workflow [47079291054](https://github.com/vonghiazzz/sports-session-platform/actions/runs/47079291054): SUCCESS. Jobs: `frontend-unit`, `backend-push`, `player-pwa-browser-simulation` — all SUCCESS.
- Merge SHA: `d52adf6eafb76027a32e5c1238024e48305f452f`.
- Vercel production: `dpl_mWLXL24n791pDHb7BRWQHDr4PG6G`, READY, alias `sports-session-platform-web.vercel.app`, source SHA d52adf6.
- Render production: `dep-dc8jm74s728c7388mal0`, LIVE, source SHA d52adf6; build/startup successful.
- Flyway validated 20 migration entries; schema remained at V18; no migration required.
- Render startup/error scan reported clean.
- External generic HTTP smoke was unavailable from the runner due DNS/network restrictions; this limitation remains explicit.

**CR-15E status: PRODUCTION_VERIFIED / REAL_UAT_PENDING.**

Security: the shared management URL is trusted-operator-only, not a credential. Host IAM / tenant authorization is not implemented. Do not expose the URL publicly.

## 3. Cross-team ownership

- Team A may design and later own release-gate implementation in Session lifecycle, gate service, DB gate migration, readiness/shutdown and release orchestration.
- Team C owns Match/MatchPlan integration where its call-to-court lifecycle changes Match state, Court/Participant reservation, TurnCall, scheduler, push delivery, Host ACK UI and Service Worker. Team A must not edit those files.
- Team B is read-only for Sports data-boundary audit. Team A must not edit Team B audit files.
- Team C's pending call-to-court phase occurs inside an existing IN_PROGRESS Session; it does not create another Session or redefine active-session counting. Gate integration must include any newly accepted Team C tables in the generic write barrier/anomaly check after its schema contract is approved.
- `docs/01_MASTER_PLAN.md` is PM-owned. Team A reports in Issue #103 and Team A-owned documents; it does not edit the shared root Master Plan.

## 4. Related design documents

- [Architecture](./CR16B_ARCHITECTURE.md)
- [State matrix](./CR16B_STATE_MATRIX.md)
- [Release sequence](./CR16B_RELEASE_SEQUENCE.md)
- [Acceptance tests](./CR16B_ACCEPTANCE_TESTS.md)
- [Implementation plan](./CR16B_IMPLEMENTATION_PLAN.md)
- [Migration proposal — review only](./CR16B_MIGRATION_PROPOSAL.md)
