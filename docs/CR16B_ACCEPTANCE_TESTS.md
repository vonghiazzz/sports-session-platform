# CR-16B — Acceptance Test Matrix

**Task:** SPORTS-CR16B-DESIGN-01
**Status:** DESIGN ONLY / PM REVIEW REQUIRED / NOT EXECUTED
**Baseline:** `main@d52adf6eafb76027a32e5c1238024e48305f452f`

These are proposed acceptance criteria for a future implementation. No CR-16B runtime code or tests have been added in this design task.

## 1. Release-gate core scenarios

| ID | Scenario | Setup / action | Expected result |
|---|---|---|---|
| CR16B-AT-001 | No active Session | Primary DB has zero IN_PROGRESS Sessions and no child PLAYING Match/Participant/Court state. Request risky release. | Gate verifies count = 0, no anomalies, enters DRAINING, waits for writes, then permits exact approved SHA. |
| CR16B-AT-002 | One active Session | One Session is IN_PROGRESS with no current PLAYING Match (players are waiting between queue turns). | Count = 1. Risky backend deploy is NO-GO. Existing Session continues normally; no forced Session completion or reload. |
| CR16B-AT-003 | Multiple active Sessions | Several Sessions are IN_PROGRESS; one may have multiple Courts/Matches PLAYING. | Count distinct Session IDs, not Match/Court count. Release waits until all Sessions are terminal and no child PLAYING anomalies remain. |
| CR16B-AT-004 | Session starts at the gate-check boundary | Race a Host `PLANNED -> IN_PROGRESS` transaction against transition to QUIESCE_REQUESTED. Run both orderings repeatedly under PostgreSQL concurrency. | Exactly one safe outcome: (a) start commits before fence, gate sees count >= 1; or (b) fence commits first, start is rejected/retryable. Never observe count 0 and then allow the start before deployment. |
| CR16B-AT-005 | Session ends while gate is waiting | Start with one active Session, enter QUIESCE_REQUESTED, complete the last Match and Session while the gate polls. | Gate observes committed terminal state, re-reads count = 0, checks child consistency, then enters DRAINING. No stale cached count. |
| CR16B-AT-006 | Session remains active past timeout | Gate waits but one Session does not finish before the configured deadline. | Deployment aborts. No backend deploy begins. Gate returns to OPEN only after verifying deployment did not start and admission can safely reopen. |
| CR16B-AT-007 | Active count cannot be read | Simulate DB timeout, permission failure, primary DB unavailable, malformed result, or inconsistent child state. | Count = UNKNOWN / NO-GO. No fallback to SSE/tab/metrics/Redis/replica count. No deployment. Recovery is explicit and audited. |
| CR16B-AT-008 | Emergency release with known active state | Known count > 0, no state anomaly, exact security patch, incident ticket and two approvals. | Emergency path can proceed with explicit risk acceptance and audit. It does not force reload, does not bundle destructive migration, and performs immediate post-deploy checks. |
| CR16B-AT-009 | Emergency release with unknown active state | Active-count query unavailable or inconsistent. | NO-GO even with emergency request. Record denied override attempt. |

## 2. Queue, Match and Finance preservation

| ID | Scenario | Setup / action | Expected result |
|---|---|---|---|
| CR16B-AT-010 | Queue and Match state survive backend restart | Persist QUEUED MatchPlans and completed/playing Match history in an isolated test DB. Execute approved restart sequence. | Queue positions, plan status, Match IDs, participants, court state and results remain identical; no reconstruction from client state. |
| CR16B-AT-011 | Match starts during QUIESCE_REQUESTED | An already-IN_PROGRESS Session has a queued MatchPlan at position 1. Start it while gate waits for active Sessions to finish. | Existing Session may continue; Match starts transactionally. Gate remains blocked while Session is active. New Session starts remain fenced. |
| CR16B-AT-012 | Finance save in flight | Hold a SessionFinance save transaction while gate enters DRAINING. | Gate waits for commit/rollback. It does not stop the DB transaction mid-write or report deployment ready early. |
| CR16B-AT-013 | Finance request fails during maintenance | Host submits Finance PUT while gate is DRAINING. | API returns retryable maintenance response; UI keeps the form dirty and does not show success/clear values. After OPEN, Host can refetch/retry and reconcile with persisted ledger. |
| CR16B-AT-014 | Finance remains open after Session completion | Session is COMPLETED but finance `closed_at IS NULL`. | It is not counted as an active sports Session solely because finance is open. A finance write already in flight must still drain. Persisted ledger remains readable/writable after release. |
| CR16B-AT-015 | Parent/child state inconsistency | Session status is terminal/PLANNED but Match, Court or Participant remains PLAYING. | Count includes the parent Session defensively and reports anomaly. No normal risky release until reconciled. |

## 3. SSE, Web Push and connection recovery

| ID | Scenario | Setup / action | Expected result |
|---|---|---|---|
| CR16B-AT-016 | SSE broker/process disconnect | Terminate broker/process or sever SSE connection during an active Session in an isolated environment. | Host reconnects and refetches Session, Participants, Courts, Matches, MatchPlans and TurnCalls. Player reconnects and fetches authoritative snapshot; 5-second polling remains fallback while disconnected. |
| CR16B-AT-017 | Redis/SSE outage simulation | Current topology has no Redis-backed broker; simulate transport/broker loss now. If Redis is introduced later, simulate Redis loss separately. | DB remains source of truth. Queue/Match/Finance state is unchanged. No gate decision depends on Redis availability or emitter count. Redis restoration does not duplicate mutations. |
| CR16B-AT-018 | Web Push delivery interrupted by shutdown | Persist an eligible TurnCall, interrupt worker delivery, restart backend, and inspect persisted due/expiry/ack/cancel state. | Only still-valid/deliverable TurnCalls are eligible after restart. Expired, acknowledged or cancelled calls are not re-sent. Match start transaction is not rolled back by push failure. |
| CR16B-AT-019 | Graceful SSE drain | Gate enters DRAINING and server begins shutdown. | Server emits drain notice where possible, closes emitters within bounded time, readiness goes false, and clients reconnect/refetch. No wait for the normal 30-minute emitter timeout. |
| CR16B-AT-020 | No forced reload during active play | Host and Player pages remain open with Match PLAYING and/or unsaved form state while a frontend update is deployed. | Existing page is not automatically reloaded. A notice may be shown. Unsaved form state is preserved. Reload is deferred until Session is terminal and user accepts. |

## 4. Deployment, migration and recovery

| ID | Scenario | Setup / action | Expected result |
|---|---|---|---|
| CR16B-AT-021 | Safe frontend-only release | Change only static frontend assets with verified compatibility against current backend. | Vercel release can proceed while Sessions are active. No Render deployment. Existing open tabs are not forced to reload. |
| CR16B-AT-022 | Backward-compatible backend on current Render topology | Release additive API code while Render is still one instance. | Active Sessions > 0 => NO-GO under current topology. Active Sessions = 0 => proceed only with gate, drain and readiness checks. |
| CR16B-AT-023 | Backward-compatible backend with future zero-downtime proof | Use a separately approved multi-instance/rolling test environment with readiness, graceful shutdown and SSE recovery. | Release with active Sessions only if all zero-downtime acceptance checks pass; otherwise NO-GO. |
| CR16B-AT-024 | Expand migration | Add nullable column/table/index with old/new code compatibility and bounded lock duration. | Migration runs only through approved release sequence; old code remains functional; integrity and performance checks pass. |
| CR16B-AT-025 | Contract/destructive migration | Attempt column drop/rename or destructive constraint migration while old code or active Session exists. | NO-GO. Require zero active Sessions, no in-flight writes, verified backup/restore and separate PM approval. |
| CR16B-AT-026 | Migration fails after partial deployment | Simulate Flyway failure/startup failure in isolated environment. | Gate remains closed / RECOVERY_REQUIRED. No blind code rollback that assumes schema reverted. Use migration-specific recovery plan and verify schema history. |
| CR16B-AT-027 | Backend readiness fails after deploy | Deploy candidate in isolated environment with DB/readiness failure. | Do not reopen writes or Session starts. Keep gate closed, collect logs, rollback compatible code or enter recovery. |
| CR16B-AT-028 | Deployment outcome is unknown | Orchestrator loses provider response after triggering deploy. | Gate enters RECOVERY_REQUIRED. Do not auto-reopen or trigger a second deployment until exact deployed SHA/provider state is verified. |
| CR16B-AT-029 | Unapproved commit reaches main | Simulate a main commit without approved release record/required checks. | Controlled production deployment does not run. This test is blocked until provider auto-deploy is separately gated and main protection/release workflow is approved. |
| CR16B-AT-030 | Emergency override audit | Complete an emergency release with two approvals and known active count. | Append-only audit record contains incident ID, exact SHA, target, reason, count/time, approvers, override scope and outcome. Missing approval or missing fields rejects override. |

## 5. Test layers and evidence required

### Unit tests
- Release-classifier decision table.
- Gate state transition validation.
- Unknown count always returns NO-GO.
- Emergency override policy and required audit fields.
- Session-start fence mode handling.

### PostgreSQL integration/concurrency tests
- Session-start vs QUIESCE_REQUESTED lock ordering.
- Distinct active-session count and child-state anomaly detection.
- Finance transaction drain.
- Match/MatchPlan transaction continuity.
- Gate lease expiry and RECOVERY_REQUIRED behavior.
- Flyway expand migration compatibility with old/new schema consumers.

### Component/browser tests
- Host SSE reconnect and full query invalidation.
- Player SSE reconnect and snapshot polling fallback.
- Dirty Finance form retained on retryable 503/maintenance response.
- No auto reload while Session/Match active.
- Update prompt deferred until safe user action.

### Isolated deployment tests
- Render process restart with active HTTP requests and SSE connections.
- Readiness and graceful termination behavior.
- Vercel frontend-only deployment while old pages remain open.
- Backend candidate SHA and deployed SHA verification.
- Failure and rollback/recovery.

### Production evidence policy
- Do not run failure injection or emergency override tests in production.
- Do not use production Sessions/Finance records as test fixtures.
- One approved deployment per release candidate.
- Post-deploy checks are read-only unless a separate production UAT plan authorizes writes.

## 6. Release gate acceptance criteria

CR-16B implementation cannot be marked PASS until:

1. The primary-DB active count is authoritative and returns UNKNOWN on any read/integrity failure.
2. Session-start race is closed by a DB-enforced or equivalent transactionally serialized fence.
3. Existing active Sessions can finish while new Session starts are blocked.
4. Risky release cannot begin until active count = 0 and consistency anomalies = 0.
5. In-flight business writes, including Finance, drain before backend shutdown.
6. SSE loss does not lose business state; clients recover from authoritative snapshots.
7. No automatic Host/Player reload interrupts active work or discards unsaved state.
8. Graceful shutdown/readiness is proven on the actual Render deployment topology.
9. Flyway compatibility, backup/restore and migration recovery are evidenced.
10. Emergency override is two-person, scoped and auditable; unknown active state remains NO-GO.
11. Production deployment trigger is actually gated; merge alone cannot trigger an unapproved backend release.
12. Exact-head CI and isolated deployment evidence pass.

**This matrix is a proposed test contract. No test was executed or runtime behavior changed in this design task.**


---

# Revision 2 finalization — additional acceptance tests

The original scenarios remain required. The following additional cases close the Revision 2 requirements and are **proposed / NOT EXECUTED** in this design-only round.

| ID | Scenario | Action | Expected result |
|---|---|---|---|
| CR16B-AT-031 | Session-start wins race | Session start obtains admission shared lock before quiesce obtains exclusive lock. | Gate waits for start transaction; count after quiesce commit is 1; risky release waits. |
| CR16B-AT-032 | Quiesce wins race | Gate obtains admission exclusive lock and commits QUIESCE_REQUESTED before Session start. | Session start waits then fails with stable retryable gate response; no new IN_PROGRESS Session commits. |
| CR16B-AT-033 | Multiple concurrent Session starts | Race several starts against one quiesce transition on separate PostgreSQL connections. | Every start is ordered before fence and counted, or after fence and rejected. No start falls between count and deploy. |
| CR16B-AT-034 | DRAINING waits for Finance write | Finance PUT/close holds transaction and shared write-barrier lock while gate requests exclusive barrier. | Gate cannot commit DRAINING until Finance transaction commits/rolls back; no partial settlement. |
| CR16B-AT-035 | DRAINING rejects new Finance mutation | After DRAINING commits, issue Finance PUT/close. | Stable HTTP 503 + bounded Retry-After; no row changes; Host form remains dirty and does not show success. |
| CR16B-AT-036 | DRAINING drains Queue/MatchPlan mutation | Hold queue reorder/start mutation, then request exclusive write barrier. | Gate waits for transaction; subsequent mutations are rejected until OPEN. Queue order remains consistent. |
| CR16B-AT-037 | Team C pending acknowledgement | Session is IN_PROGRESS; Match is in call-to-court pending phase and only 2/4 players acknowledged. | Active Session count remains 1 even though Match is not PLAYING; no risky release. Team A does not depend on Team C enum names. |
| CR16B-AT-038 | Team C pending call under terminal parent | After Team C schema is accepted, create a synthetic inconsistent terminal Session with pending/reserved call state. | Anomaly query returns NO-GO; pending call is not silently treated as inactive. |
| CR16B-AT-039 | Safe frontend while active | Deploy frontend-only compatible artifact while Session/Match active and Host/Player tabs remain open. | Backend untouched; no automatic reload; existing bundle continues; update prompt remains non-blocking. |
| CR16B-AT-040 | Current Render backend restart | Active count > 0 on single-instance Render topology. | NO-GO/WAIT. No assertion of zero downtime from backward compatibility alone. |
| CR16B-AT-041 | Expand migration lock budget | Apply additive candidate migration to disposable PostgreSQL with representative concurrent reads/writes. | Lock duration and blocking are within PM-approved budget; old and new code paths both pass. Otherwise NO-GO. |
| CR16B-AT-042 | Contract migration while old code exists | Attempt destructive DDL while old app version remains deployable. | NO-GO regardless of active count; require old-code retirement and restore proof. |
| CR16B-AT-043 | Emergency known active count | Known active count > 0, anomaly=0, exact source SHA/digest, incident and two distinct approvals. | Override may proceed only after new starts are fenced and in-flight writes drain; active count is recorded in append-only audit. |
| CR16B-AT-044 | Emergency stale/unknown count | Count query fails or observation exceeds PM-approved freshness window. | Override rejected; no deployment. |
| CR16B-AT-045 | Emergency approval identity | Same approver supplied twice, missing approver, incident, digest or reason. | Override rejected; denial attempt is auditable. |
| CR16B-AT-046 | Artifact mismatch | Provider deployment reports SHA/digest different from approved release record. | Gate remains closed / RECOVERY_REQUIRED; do not reopen or trigger second deploy. |
| CR16B-AT-047 | Append-only audit | Attempt UPDATE/DELETE/TRUNCATE from application/runtime role. | Mutation denied; audit rows remain immutable. |
| CR16B-AT-048 | Gate lease expires during deploy | Kill/restart release orchestrator after deployment begins. | Gate does not auto-open; lease expiry moves to RECOVERY_REQUIRED pending provider SHA and health reconciliation. |

## 2. Required evidence per release class

| Class | Minimum test evidence before PM can approve release |
|---|---|
| Safe frontend | Exact frontend SHA, compatibility tests, browser tests, no-force-reload test with active Session, dirty Finance form preservation, production artifact verification. |
| Backward-compatible backend | Old frontend/new backend contract, old/new schema compatibility, current Render restart/drain test or future rolling proof, readiness and graceful shutdown. |
| Risky backend | Both Session-start lock orderings, active count/anomaly fail-closed, write drain, full business regression, exact SHA and recovery drill. |
| Expand migration | Disposable PostgreSQL upgrade from V18, lock-duration evidence, old/new code compatibility, bounded backfill/retry and restore plan. |
| Contract/destructive migration | Old code retired, zero active/writes, backup and restore drill, data integrity proof, PM/DB approval. |
| Emergency security | Incident record, exact source SHA + artifact digest, fresh known count/anomaly=0, two distinct approvers, append-only audit, immediate post-deploy verification. |

## 3. Test execution boundary

- This PR is documentation-only. No CR-16B runtime code, database migration or application test was run/changed by this task.
- These scenarios are test contracts for future PM-authorized implementation.
- Do not run failure injection, emergency override or production DB tests in production.
- Team C's call-to-court acceptance tests remain Team C-owned; Team A tests only that parent IN_PROGRESS Session and accepted child reservations are included in release-gate state.
- Exact-head documentation validation and PR diff inspection are required before handover.
