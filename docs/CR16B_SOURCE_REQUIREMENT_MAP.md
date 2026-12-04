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


---

# PM-required correction set — verified V18 object inventory and security evidence

## 1. Complete V18 object inventory

All 20 migration files V1–V18 were read on main SHA `d52adf6eafb76027a32e5c1238024e48305f452f`. They create **21 mutable business tables** and one sequence. This corrects any earlier partial inventory.

| Schema.table | Migration evidence | Source consumers / mutation evidence | Barrier class |
|---|---|---|---|
| `public.players` | V1, V9, V11 | Player APIs/repositories; player_code sequence; nullable phone | Global master data — protect |
| `public.player_sport_profiles` | V1, V9.1 | Player profile APIs/repository | Global master data — protect |
| `public.venues` | V1 | Venue APIs/repository | Global master data — protect |
| `public.courts` | V1 | Court APIs/repository; Session Court allocation references | Global master data — protect |
| `public.sessions` | V2 | SessionService; Session lifecycle | Active-state authority + admission fence |
| `public.session_participants` | V2, V5–V8, V16 | SessionService; roster, check-in, personal access token, payment FK | Session runtime — protect |
| `public.session_courts` | V2, V5 | SessionService; Court runtime | Session runtime — protect |
| `public.matches` | V3 | MatchService; Match lifecycle/result | Session runtime — protect |
| `public.match_participants` | V3 | MatchService/repository; Match roster | Session runtime — protect |
| `public.player_ratings` | V4, V9.1 | RatingProcessingService/PlayerRatingRepository | Scheduled rating write — protect |
| `public.rating_events` | V4 | RatingProcessingService/RatingEventRepository | Scheduled rating history — protect |
| `public.match_plans` | V5, V12 | MatchPlanService/repository | Queue/MatchPlan — protect |
| `public.match_plan_participants` | V5 | MatchPlanService/repository | Queue/MatchPlan — protect |
| `public.rating_adjustments` | V9.1 | Rating recalibration history | Rating history — protect |
| `public.session_finances` | V13, V16 | SessionFinanceRepository save/close | Finance — protect |
| `public.session_finance_shuttle_items` | V13, V14, V18 | Finance save deletes/reinserts snapshot rows | Finance — protect |
| `public.session_finance_participant_payments` | V16 | Finance save deletes/reinserts absolute participant amounts | Finance — protect |
| `public.session_audit_events` | V15 | V15/V16 trigger functions insert indirectly | Audit — protect; no runtime direct DML |
| `public.shuttle_catalog_presets` | V17 | ShuttleCatalogPresetService create/update | Global Finance catalog — protect |
| `sports_private.player_push_subscriptions` | V10 | PlayerPushSubscriptionService/repository | Private push credentials — protect |
| `sports_private.turn_calls` | V10.1 | TurnCallService/repository/scheduler; Team C owns code | Private notification state — protect |

Sequence:
- `public.players_player_code_seq` from V9; runtime requires USAGE for nextval, not UPDATE/ALTER/ownership.

V15 creates eight audit triggers on Sessions, Participants, SessionCourts, Matches, MatchParticipants, MatchPlans, SessionFinance and Finance shuttle items. V16 adds an audit trigger on participant payment INSERT/UPDATE/DELETE. These trigger writes target `session_audit_events` and execute in the same source transaction.

Cascades in the migration graph include Session→Finance/audit, Finance→shuttle/payment, Participant→PushSubscription/payment, and Match→TurnCall. The barrier must cover child rows/cascade DML as well as parent rows.

Explicit non-business exclusions:
- `flyway_schema_history`: migration metadata; migrator-only, writable only during approved DEPLOYING.
- PostgreSQL system catalogs/views and `information_schema`.
- `players_player_code_seq`: sequence protected separately.
- Proposed `sports_ops.release_gate_state/audit`: control plane, not V18; coordinator transition functions only.

No mutable V18 business table is excluded from the proposed write barrier.

## 2. Finance write path — exact source facts

- `sessionfinance/api/SessionFinanceController.java`: GET, PUT save, POST `/close`.
- `sessionfinance/application/SessionFinanceService.java`: `get()` read-only; `save()` and `close()` transactional; both lock parent Session row.
- `sessionfinance/infrastructure/SessionFinanceRepository.java`: save upserts `session_finances`; deletes/reinserts shuttle snapshots; when participant payments are supplied, deletes/reinserts absolute `amount_owed`/`amount_paid`; close uses `closed_at = COALESCE(closed_at, ?)` or inserts a closed zero ledger.
- V15/V16 indirect audit triggers write `session_audit_events`.
- Payment row PK is `(session_id, session_participant_id)`; current code uses absolute values, not `amount_paid = amount_paid + delta`. Same PUT payload does not add payment twice. Audit events can be appended again on ambiguous retry; optional request idempotency key is a future API decision.
- `sessionfinance/catalog/application/ShuttleCatalogPresetService.java`: global preset create/update writes `shuttle_catalog_presets`, outside a Session aggregate but inside the global write barrier.

`GlobalExceptionHandler.java` currently has no gate-specific 503 handler. It maps pessimistic/optimistic locking conflicts to 409 and data-integrity errors to 409. Future implementation needs a stable-token 503 handler; only `SPORTS_RELEASE_GATE_CLOSED` maps to maintenance, not generic SQLSTATE 55P03.

## 3. Runtime and migration role evidence

Verified:
- `backend/src/main/resources/application.yml` sets `spring.flyway.enabled: true`.
- Datasource username is `SPRING_DATASOURCE_USERNAME / DATABASE_USERNAME` with local fallback `postgres`.
- No separate Flyway URL/user/password is configured in the checked application.yml.
- V10 revokes all on `sports_private` from PUBLIC, but migrations do not define a complete runtime/migrator/gate-owner role model.
- V15/V16 trigger functions are created without SECURITY DEFINER; default is invoker security.
- Rating reconciliation scheduler is enabled by default and polls every 5 seconds.
- TurnCall reminder scheduler is enabled when Web Push is enabled and polls on its configured interval; Team C owns its code.

Unknown:
- Actual Render datasource username, role attributes, memberships, grants, table owners and trigger state were not accessible from source/provider metadata. Do not infer the production role from the local fallback value.
- Whether other external services/jobs connect to the same database and use advisory-lock keys has not been verified.
- No production DB role/grant query was run.

Required:
- Separate runtime/job roles from a separate migration job credential and NOLOGIN schema owner.
- No runtime/job superuser, owner, migration membership, TRUNCATE, DDL, trigger-disable, role-switch or replication-role bypass.
- Gate/audit SECURITY DEFINER owners are NOLOGIN, fixed search_path, minimal privileges; PUBLIC EXECUTE revoked.
- Runtime direct INSERT/UPDATE/DELETE/TRUNCATE on `session_audit_events` denied; V15/V16 audit functions use narrowly scoped SECURITY DEFINER owner.

## 4. Render deployment bypass evidence

Provider metadata verified:
- Render service `srv-dal4upm7bikc73eda3dg`.
- Branch `main`.
- `autoDeploy=yes`.
- One instance.
- `healthCheckPath` empty.

Required operational control:
- PM-approved Render Auto-Deploy Off/Manual.
- Restrict manual deploy and deploy API credentials to release coordinator/authorized operators.
- Verify no deployment is in progress before engaging gate.
- Engage database gate first, then trigger exact approved artifact and verify deployed SHA/digest.
- Until auto-deploy bypass is closed, backend production release is NO-GO. This design did not change settings.

## 5. Atomic active-state observation and transaction contract

- Use one READ COMMITTED SQL statement after admission-fence commit; active count, anomaly count, observed timestamp, primary indicator and DB identity share one snapshot.
- Count distinct parent Session IDs from IN_PROGRESS Sessions UNION child PLAYING Match/Participant/Court.
- Missing parent or cross-Session references in the Session runtime graph => UNKNOWN/NO-GO.
- `pg_is_in_recovery() = true`, source uncertainty, timeout or query failure => UNKNOWN/NO-GO.
- Team C CALLING/reservation state is included only after its schema is accepted.
- Proposed admission key `(16416,2)`; write-barrier key `(16416,1)`. The identified source lock in PostgreSqlRatingContextLock.java uses (1381258801,1), distinct from CR16B. Database-wide collision review is not executed.
- READ COMMITTED; initial proposed `lock_timeout=5s`, active observation `statement_timeout=10s`; 55P03 lock timeout retries bounded, 40P01/40001 abort and retry idempotent gate transitions at most three times, 57014/connection failure => UNKNOWN.
- Exact coordinator order is in Architecture and Release Sequence; review-only SQL is in Migration Proposal.

## 6. Current vs proposed status

| Item | Status |
|---|---|
| 21-table V18 inventory and V15/V16 trigger audit | VERIFIED SOURCE |
| Finance PUT/close semantics | VERIFIED SOURCE |
| Render autoDeploy=yes / single instance | VERIFIED PROVIDER |
| Actual Render DB roles/grants/memberships | UNKNOWN / BLOCKER |
| Render auto-deploy disabled and deploy authority restricted | NOT DONE / PM provider approval required |
| INSERT + UPDATE Session admission trigger | PROPOSED / NOT IMPLEMENTED |
| All-table DML barrier and TRUNCATE/DDL restrictions | PROPOSED / NOT IMPLEMENTED |
| One-statement primary count/anomaly query | PROPOSED / NOT EXECUTED |
| Finance 503/UI preservation | PROPOSED / NOT IMPLEMENTED |
| PostgreSQL concurrency/role tests | PROPOSED / NOT EXECUTED |


## Round 3 dependency evidence (read-only)

Team C draft PR #107 head d731f3cac9975743d67a0528dfee3b1cb760dc06, PM review Issue #105 comment 7397669896: changes requested. Match remains CREATED during CALLING; parent IN_PROGRESS already counts. Draft test-only V19 proposes sports_private.match_call_reservations, match_call_reservation_participants, turn_call_notification_generations, turn_call_notification_attempts, turn_call_acknowledgements. Do not install or count these until accepted. SessionService completeSession adds hasCallingMatch and cancelSession emits SessionCancelled; shared-file overlap must be coordinated with PM before implementation. AFTER_COMMIT acknowledgement/PLAYING crash window and terminal ACK predicate gaps are Team C blockers, not fixed by this PoC. No Team C files edited. Existing Rating lock key differs from CR16B; other database clients/production roles/provider control remain unverified.
