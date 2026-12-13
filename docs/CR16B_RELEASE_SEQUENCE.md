# CR-16B — Release Sequence

**Task:** SPORTS-CR16B-DESIGN-01
**Status:** DESIGN ONLY / PM REVIEW REQUIRED
**Baseline:** `main@d52adf6eafb76027a32e5c1238024e48305f452f`

## 1. Core release rules

1. Merge approval and production deployment approval are separate decisions.
2. Every deployment targets an exact, CI-tested commit SHA and immutable artifact.
3. The deployment orchestrator classifies the release before it can enter a production environment.
4. Safe frontend releases do not restart the backend.
5. Any backend restart on the current Render single-instance topology is treated as potentially interruptive. Do not release while a Session is active.
6. Risky backend/data releases require a durable quiesce fence, authoritative active count = 0, and drained business writes.
7. Unknown active state is NO-GO.
8. No Host/Player force reload during active Session, playing Match, or unsaved form state.
9. No database rollback is inferred from a code rollback.
10. Provider setting changes and production releases require separate PM approval.

## 2. Current release-trigger problem

Verified Render configuration:
- `autoDeploy=yes`
- branch `main`
- one instance
- `healthCheckPath` empty
- maintenance mode disabled

Therefore, merging a backend commit into main currently triggers a Render deployment. A release gate that runs only after merge is too late.

Vercel production deployment records also show releases from main; exact project auto-deploy settings must be verified before implementation. The current Vercel project detail read did not expose every Git deployment setting.

**Proposed prerequisite:** PM must approve a separate provider-settings task that removes uncontrolled production auto-deploy for gated services (at minimum Render; verify Vercel Git production deployment behavior). Replace it with a controlled production deployment workflow/environment. This design task does not change either provider.

## 3. Common preflight — all release classes

1. Open a release record with:
   - release ID
   - release class
   - exact source commit SHA
   - tested artifact/build ID
   - target service(s)
   - migration classification, if any
   - owner and PM approval reference
2. Verify PR is reviewed and merged only when approved; verify exact merged commit and CI status.
3. Verify required tests and security checks for the release class.
4. Verify artifact provenance and that deployed SHA equals the approved SHA.
5. Check current provider deployment state; do not overlap a second production release.
6. Verify current app/schema compatibility and rollback target.
7. Record pre-release health and authoritative active-session count where required.
8. If any required evidence is missing, classify NO-GO.

## 4. Safe frontend-only release — Vercel

**Allowed while Sessions are active**, if the change is genuinely static frontend-only and remains compatible with the currently deployed backend.

Sequence:
1. CI validates frontend tests, lint, type-check, production build, and browser compatibility.
2. Confirm changed files do not include backend/API contract, migration, runtime config, or shared build input requiring backend deployment.
3. Review old-client/new-backend compatibility (the backend remains unchanged).
4. PM approves the frontend production release.
5. Deploy the exact frontend artifact to Vercel.
6. Verify the production alias serves the expected SHA/artifact and smoke-test Host and Player entry points.
7. Publish a non-blocking version/update notice.
8. Existing open Host/Player pages continue running their loaded bundle. Do not call `location.reload()` automatically.
9. Defer reload prompt until:
   - Session is terminal/not active,
   - no Match is PLAYING,
   - no unsaved Host/Finance form exists,
   - the user explicitly accepts the update.
10. If frontend smoke fails, roll Vercel traffic back to the previous known-good frontend deployment; backend remains untouched.

**Not safe frontend-only:** new frontend requires an endpoint/field not yet deployed, removes a field used by old clients, changes auth/capability behavior, or changes a schema-dependent contract. Reclassify as a coordinated backend release.

## 5. Backward-compatible backend release — Render

A backward-compatible backend change has additive API behavior and preserves existing clients and persisted data. This does not automatically make a single-instance restart interruption-free.

### Current topology

Render is one instance and no healthCheckPath/graceful-shutdown configuration was verified. Until zero-downtime rollout is demonstrated, apply the same active-session protection as a risky backend restart:

1. Complete common preflight.
2. PM approves the backend deployment.
3. Enter `QUIESCE_REQUESTED`; block new Session starts, allow current Sessions to finish.
4. Wait for authoritative active-session count = 0.
5. Enter `DRAINING`; reject new mutations and drain in-flight writes.
6. Send SSE drain notice, close SSE connections, and let Host/Player reconnect to authoritative snapshots.
7. Set readiness false; stop accepting new HTTP requests; finish in-flight HTTP work within a bounded grace period.
8. Deploy exact Render artifact.
9. Verify startup, Flyway state, DB connectivity/readiness, `/api/health`, and representative Host/Player/Finance reads.
10. Reopen writes and Session starts only after all checks pass.
11. Run post-release smoke and compare active-session count to the expected zero baseline.
12. Record deployed SHA, Render deployment ID, health evidence and gate transition audit.

### Future zero-downtime option

A backward-compatible backend may be released with active Sessions only after a separate capacity/platform task proves:
- multiple healthy instances or equivalent zero-downtime replacement,
- readiness-based routing,
- graceful termination and bounded request drain,
- old/new instance database compatibility,
- SSE reconnect/snapshot recovery,
- no shared in-memory state required for correctness.

No such guarantee is currently verified. Do not assume it.

## 6. Risky backend release

Examples: lifecycle changes, queue/match semantics, write transaction changes, authorization enforcement, non-additive API behavior, concurrency/locking changes, notification delivery changes, runtime changes that can alter persisted state.

Sequence:
1. Complete common preflight and explicit risk review.
2. Verify a rollback target and data compatibility.
3. Enter `QUIESCE_REQUESTED` using the durable gate fence.
4. Reject new `PLANNED -> IN_PROGRESS` transitions atomically.
5. Existing IN_PROGRESS Sessions continue normal operations. Hosts may finish Matches, queue transitions and Session closeout.
6. Poll authoritative count from the primary database. Count every Session in progress, even if no Match is currently playing.
7. If count becomes zero, re-read and validate child Match/Participant/Court states. Any anomaly -> NO-GO.
8. If timeout occurs, abort deployment, return gate to OPEN only after proving no deployment started, and restore Session-start admission.
9. Enter `DRAINING`; establish a database write barrier and wait for current business writes (including Finance save/close) to commit or roll back.
10. Send SSE drain notice and close emitters; clients reconnect/refetch. Do not rely on SSE event replay.
11. Deploy exact backend artifact; apply only approved compatible migration.
12. Verify readiness, schema version, endpoint smoke, queue/match integrity, Finance reads/writes and notification scheduler health.
13. Reopen writes and Session starts.
14. Record all gate transitions and release evidence.

## 7. Database migration release

Classify migration before release:

| Migration class | Examples | Sequence |
|---|---|---|
| Expand / additive | New table, nullable column, compatible index | Prove old/new code compatibility; review lock duration; deploy as a controlled backend/schema release |
| Backfill | Populate new columns from existing rows | Bounded batches, checkpoints, retry/idempotency, observable progress; no long transaction |
| Contract / destructive | Drop/rename columns, tighten constraints, remove legacy representation | Separate later release; old code removed; zero active Sessions and writes; verified backup/restore; PM approval |
| Unknown / mixed | Migration intent or lock behavior unclear | NO-GO until classified |

Current Flyway runs on application startup, so even an additive migration is coupled to a backend restart today. On the current one-instance service, use the backend release gate. A future separate migration job is a design option, not current capability.

Required before any schema change:
- Migration SQL review and exact Flyway version.
- PostgreSQL lock/statement duration assessment.
- Pre-migration backup evidence and restore drill appropriate to risk.
- Expand/contract compatibility proof.
- Post-migration row-count/constraint/integrity checks.
- Rollback statement: code rollback may be possible while schema remains expanded; destructive schema rollback requires a separately tested restore/recovery plan.

Do not automatically run a down migration or restore production data as a generic rollback.

## 8. Emergency security release

Purpose: rapidly mitigate an active security incident where waiting for all Sessions to finish creates unacceptable exposure.

Required:
1. Incident/ticket ID and exact patch SHA.
2. CI/security tests and artifact provenance.
3. Active-session count must be **known** and anomaly-free. Unknown remains NO-GO.
4. Two-person approval (PM + Security or designated incident commander + Security).
5. Explicit reason why waiting for zero active Sessions is less safe than deploying now.
6. Confirm no destructive DB migration or irreversible data rewrite is included. If unavoidable, use a separate incident recovery plan.
7. Record known active Session count, active Match count, approvers, timestamps, target services, deployment ID and risk acceptance.
8. Notify operators and affected users without forcing reload.
9. Deploy narrow patch, verify health and security mitigation immediately.
10. Reconcile sessions, Matches, queue, finance and notifications after release.
11. Close override with outcome and post-incident review.

Emergency override bypasses the zero-active-session condition only. It does not bypass unknown state, artifact verification, integrity checks or post-deploy health verification.

## 9. Failure and recovery sequence

| Failure point | Required action |
|---|---|
| Gate state cannot be persisted | NO-GO; do not deploy |
| Active count query fails | NO-GO; preserve/restore admission only after verifying no deployment began |
| Session-start fence cannot be confirmed | NO-GO |
| Active Session does not finish before timeout | Abort release; reopen starts only after confirmed abort |
| Write drain times out | Abort before deploy; retain data; investigate long transaction |
| SSE disconnects | Continue only if business state remains DB-authoritative; reconnect/refetch clients |
| Backend fails readiness | Keep gate closed; inspect logs/schema; rollback compatible code or enter RECOVERY_REQUIRED |
| Flyway migration partially/fully applied | Do not assume code rollback reverses schema; use migration-specific recovery plan |
| Deployment outcome unknown | RECOVERY_REQUIRED; do not automatically reopen writes or start admission |
| Finance save receives transient failure | Keep client form dirty; retry/refetch and reconcile; never display false success |

## 10. Current release-class decision

Until provider settings and graceful rollout are separately approved and verified:

- Safe frontend-only: may deploy with active Sessions if compatibility and no-reload requirements pass.
- Any Render backend restart: wait for zero active Sessions.
- Risky backend: quiesce + zero active count + write drain.
- Startup Flyway migration: follow backend gate and migration class.
- Emergency security: audited two-person exception only when active state is known.

**This document defines a future sequence. It does not authorize any provider-setting change or production deployment.**


---

# Revision 2 finalization — six-class release policy

This section is normative for SPORTS-EOP-PARALLEL-02 and supersedes any earlier combined database-migration category.

## 1. Safe frontend-only release

GO with active Sessions only when all are true:
- Artifact is static frontend-only; backend source/API/schema/runtime config are unchanged.
- Existing frontend bundles remain compatible with the current backend.
- No forced reload or service-worker behavior can discard active work.
- Host/Player tabs continue to use their already-loaded bundle; update notice is non-blocking.
- Finance dirty form state is retained; no false save success.
- Exact SHA, frontend tests/build/browser checks and PM release approval are recorded.

Do not automatically reload Host/Player. Offer a user-controlled update only after Session is terminal, no Match is playing, and no unsaved form exists. If any backend or schema dependency changes, reclassify.

## 2. Backward-compatible backend release

Backward-compatible means old clients and existing schema remain supported; it does not mean the process restart is interruption-free.

**Current Render topology:** one instance, autoDeploy on main, no configured healthCheckPath and no verified graceful-shutdown settings. Therefore wait for zero active Sessions, quiesce, drain writes and verify readiness before reopening.

**Future active-session rollout:** allowed only after a separate environment proves multiple healthy instances/rolling replacement, readiness-based routing, bounded graceful termination, old/new schema compatibility, shared durable state, SSE reconnect/snapshot recovery and no correctness dependency on JVM memory. No such proof currently exists.

## 3. Risky backend release

Examples include lifecycle/state changes, Match/Queue/Finance transaction semantics, locking, authorization, non-additive API changes, job scheduling/delivery behavior and data mutation.

Sequence:
1. PM approves exact source SHA and release class.
2. Enter QUIESCE_REQUESTED under the Session-start admission fence.
3. Reject all new PLANNED → IN_PROGRESS transitions.
4. Allow current IN_PROGRESS Sessions to finish normally; Match/Queue/Finance remain available during this phase.
5. Read active count and anomaly count from primary PostgreSQL after fence commit.
6. If count > 0, continue waiting; if timeout, abort before deploy. If UNKNOWN or anomaly > 0, NO-GO.
7. At count=0/anomaly=0, acquire exclusive business-write barrier. Wait for Finance, Match, Queue, Session and related writes to commit/rollback.
8. Commit DRAINING; all subsequent mutations receive retryable maintenance response.
9. Close SSE emitters gracefully; clients reconnect/refetch snapshots. No forced reload.
10. Deploy exact approved backend artifact; run startup/schema/readiness/health checks.
11. Reopen only after provider SHA, schema, smoke and gate audit are verified.

## 4. Database expand migration

- Additive tables/nullable columns/indexes only; old/new code must coexist.
- Review table locks, index build, FK validation, statement timeout, backfill batch size and write amplification.
- Current Flyway-on-startup + one-instance Render means migration is coupled to backend restart: use zero-active-session gate and write drain.
- A future separate online migration job may run with active Sessions only after it proves lock safety, compatibility, independent lifecycle and recovery.
- Keep old columns/data until all old application instances and rollback windows are retired.

## 5. Database contract/destructive migration

Examples: drop/rename columns, tighten constraints incompatible with old code, delete legacy data, or remove old representations.

Requires:
- zero active Sessions and zero in-flight writes;
- old code/instances fully retired;
- verified backup and restore drill appropriate to risk;
- exact data/integrity checks and migration duration/lock review;
- explicit PM + DB reviewer approval;
- separate release from expand/backfill;
- documented forward recovery. Do not assume a Flyway down migration or code rollback reverses committed DDL.

Any unknown migration class is NO-GO.

## 6. Emergency security release

May bypass only the zero-active-session condition, and only when active state is known and anomaly-free.

Required sequence:
1. Incident ID, reason, exact source SHA and immutable artifact digest.
2. Fresh primary-DB count and anomaly result recorded; UNKNOWN/stale state is NO-GO.
3. Two distinct approvals (PM plus Security/designated incident commander); record both approver refs.
4. Enter QUIESCE_REQUESTED to fence new Session starts.
5. Acquire write barrier and drain in-flight writes, including Finance; persist active Session/Match/Queue state.
6. Record EMERGENCY_DEPLOYING and append audit before deploying.
7. Deploy the narrow artifact; no destructive migration in the bundle.
8. Verify provider SHA, readiness, DB/schema integrity, Session/Match/Queue/Finance and notification behavior.
9. Reopen writes only after successful verification; otherwise RECOVERY_REQUIRED.
10. Reconcile affected active Sessions and complete post-incident review.

The emergency path may interrupt live gameplay/connectivity, but it must not bypass data integrity, exact artifact provenance, write drain, two-person approval or audit. Unknown state can never be overridden.

## 7. Canonical topology facts and holds

- Render currently auto-deploys commits to main; one instance; healthCheckPath empty. No provider setting change is part of this task. Until a separate PM-approved setting/release-control task exists, merge can trigger backend deployment and therefore remains a release hazard.
- Vercel project is Vite/Node 24.x; production deployment on d52adf6 is READY. Exact auto-deploy settings require read-only verification before future release automation; do not modify settings here.
- PR #99 remains OPEN/UNMERGED. Ignored Build Step cancellation does not save deployment quota and does not solve the Hobby 100 deployments/day limit.
- PR #95 CR-16A audit is historical evidence and is not repeated.
- CR-15E is PRODUCTION_VERIFIED / REAL_UAT_PENDING. Shared management URL is trusted-operator-only, not Host IAM authorization.

Related detailed artifacts: [source map](./CR16B_SOURCE_REQUIREMENT_MAP.md), [bounded implementation plan](./CR16B_IMPLEMENTATION_PLAN.md), [review-only migration proposal](./CR16B_MIGRATION_PROPOSAL.md).


---

# PM-required correction set — operational bypass, transaction ordering and finance drain

This section is authoritative where earlier release steps did not specify the external provider gate or the exact database lock sequence.

## 1. Render auto-deploy is an external precondition

Verified current Render backend state:
- Auto Deploy: enabled (`autoDeploy=yes`) on branch `main`.
- One instance.
- Health check path empty.
- Current deployment is single-instance and no zero-downtime restart guarantee has been proven.

The application gate cannot protect the service if Render starts deployment before the new application code is running. A merge to main can therefore bypass the application gate.

**Exact required operational control — separate PM-approved provider task, not performed here:**
1. Set Render Auto-Deploy to Manual/Off (`autoDeploy=false` or the provider's equivalent).
2. Restrict manual deploy and deploy-API authority to the release coordinator/explicit release operators. Routine app runtime credentials, background-job credentials and ordinary contributors must not be able to initiate production deploys.
3. Remove/rotate any broadly shared deploy token and store the release-only credential in the controlled release workflow, not the application runtime.
4. Require the release coordinator to verify no deploy is in progress, engage the DB gate, and only then trigger a deployment pinned to the approved commit/artifact.
5. Verify Render's deployment metadata reports the exact approved SHA/artifact digest.
6. If the provider path cannot pin or verify the artifact, remain NO-GO.

Until steps 1–5 are separately approved and verified, **backend production release is NO-GO**, even after the application gate is implemented. Do not change Render settings in this PR.

## 2. Database role and DDL bypass control

The current `application.yml` enables Flyway at application startup and does not configure separate Flyway credentials. It falls back to the same datasource username, with `postgres` as the local default. The actual Render DB role and its grants/memberships are not visible; do not claim runtime role separation.

Before implementation/release:
- Run Flyway from a separate migration job/credential; disable startup Flyway in the application runtime.
- Business tables are owned by a NOLOGIN schema owner; runtime/job logins are never owners or members of owner/migration/gate roles.
- App/job roles have only required DML privileges; no TRUNCATE, CREATE, ALTER, DROP, TRIGGER, REFERENCES, ownership, SUPERUSER, CREATEROLE, REPLICATION, BYPASSRLS or role escalation.
- Revoke PUBLIC schema/table/function defaults and deny CREATE on public/sports_private.
- Add BEFORE TRUNCATE statement triggers as defense in depth; row triggers alone do not intercept TRUNCATE.
- Protect `session_audit_events` against direct runtime writes. V15/V16 audit trigger functions become narrowly scoped SECURITY DEFINER functions with NOLOGIN owner, fixed search_path and minimal SELECT/INSERT.
- Check all runtime and job roles, role memberships, table owners, sequence privileges, trigger enabled state and `session_replication_role` capability in the isolated DB before accepting the gate.

A database superuser/provider administrator remains a break-glass boundary and must be controlled/audited outside the app.

## 3. Exact transaction ordering

All gate coordinator transactions use READ COMMITTED. Do not use REPEATABLE READ for the count-after-lock sequence. Initial proposed bounded settings (subject to load testing):
- `lock_timeout = 5s` per lock attempt.
- `statement_timeout = 10s` for active-state observation.
- Write-barrier drain deadline: initial proposal 2 minutes, configurable.
- Session quiesce wait: initial proposal 30 minutes, configurable; never kill a Session or DB transaction to meet the deadline.

### Phase A — admission fence

1. Verify provider auto-deploy bypass is closed and release metadata/PM approval is present.
2. Start a short READ COMMITTED transaction.
3. Set local lock/statement timeout.
4. Acquire admission advisory lock exclusive `(16416, 2)`.
5. Lock singleton gate row FOR UPDATE; require mode OPEN and no conflicting release.
6. Set QUIESCE_REQUESTED, persist release ID/class/SHA/artifact digest/targets/reason/requester, append audit event in the same transaction.
7. Commit. Only now is the zero-count observation valid.

### Phase B — wait and one-statement observation

- Poll the primary PostgreSQL writer.
- One SQL statement must return active distinct Session count, session-runtime anomaly count, `pg_is_in_recovery()`, observed timestamp and DB identity from one statement snapshot.
- Count > 0: WAIT; current Sessions continue normally.
- Any missing parent, cross-session mismatch, malformed result, timeout, replica or unknown source: UNKNOWN/NO-GO.
- Do not combine two independent queries or use cached/replica/metrics/SSE/tab counts.

### Phase C — atomic write drain and final observation

1. Start a new READ COMMITTED transaction.
2. Acquire write-barrier advisory lock exclusive `(16416, 1)`. This waits for all in-flight business writes holding the shared lock, including Finance and V15/V16 audit trigger writes.
3. While holding the exclusive lock, run the same one-statement active-count/anomaly observation again. This is the final zero proof.
4. If count > 0 or anomaly/UNKNOWN, rollback to release the exclusive lock, remain QUIESCE_REQUESTED and return to WAIT/NO-GO. Do not set DRAINING.
5. If count=0 and anomaly=0, lock gate row FOR UPDATE, require QUIESCE_REQUESTED, update DRAINING and append audit event in the same transaction.
6. Commit. New DML obtains the shared lock, observes DRAINING and is rejected. No write can slip between final count and DRAINING commit.

The advisory keys are proposed only. The identified Rating advisory lock (1381258801,1) is distinct from CR16B, but database-wide collision review has not been run. Inspect `pg_locks` and all connected services/jobs before reserving keys; choose a different reviewed pair if collision exists.

### Phase D — deploy and verify

1. Mark readiness false and drain HTTP requests within bounded graceful-shutdown time.
2. Send SSE draining notice if possible; close emitters. Host/Player reconnect to authoritative snapshots; Player polling fallback remains.
3. Transition gate to DEPLOYING with exact SHA/digest and append audit.
4. Trigger the provider only through restricted release coordinator.
5. Verify provider-reported commit/artifact SHA exactly matches approved values.
6. Verify DB schema, readiness, health, representative Session/Queue/Match/Finance reads and integrity.
7. Transition VERIFYING then OPEN only after successful verification.
8. Any mismatch, unknown provider response or failed health => RECOVERY_REQUIRED. Never auto-open.

### Lock failure and deadlock policy

- Lock timeout SQLSTATE 55P03: rollback current coordinator transaction; re-read state/version; bounded retry until deadline. If deadline reached, abort before deployment.
- Deadlock 40P01 or serialization failure 40001: PostgreSQL aborts the entire transaction. Retry the idempotent gate transition in a new transaction at most three times with bounded jitter. If still failing, NO-GO / RECOVERY_REQUIRED.
- Statement timeout 57014, DB connection failure or failover: active state UNKNOWN; no deployment.
- Only a gate rejection with stable message token `SPORTS_RELEASE_GATE_CLOSED` maps to HTTP 503. Do not map generic 55P03 lock timeout to maintenance.

## 4. Finance save/close exact handling

Verified current API contract:
- `GET /api/sessions/{sessionId}/finance`: read only.
- `PUT /api/sessions/{sessionId}/finance`: transactional save.
- `POST /api/sessions/{sessionId}/finance/close`: transactional close.

Save path:
- locks the parent Session;
- upserts aggregate `session_finances`;
- deletes/reinserts `session_finance_shuttle_items`;
- when participantPayments is provided, deletes/reinserts rows keyed by `(session_id, session_participant_id)` using absolute `amount_owed`/`amount_paid`;
- V15/V16 triggers append audit rows to `session_audit_events`.

Close path:
- locks the parent Session;
- updates `closed_at = COALESCE(closed_at, now)` or inserts a closed zero ledger;
- V15 audit trigger writes in the same transaction.

Therefore, repeating the same PUT does not increment payment amounts; it replaces them with the same absolute values, and the composite PK prevents duplicate payment rows. Repeating close is state-idempotent. Audit events may be appended again on an ambiguous retry; if exact audit de-duplication is required, a request idempotency key is a separately reviewed API addition.

After DRAINING:
- database trigger rejects the first mutation and rolls back the complete Finance transaction;
- API returns HTTP 503, stable code `SPORTS_RELEASE_GATE_CLOSED`, `Retry-After: 5` (initial proposed value);
- Host form remains dirty, retains every field/row, and does not show save/close success;
- no automatic POST/PUT replay; show maintenance state and let Host refetch/retry explicitly after gate OPEN;
- if response outcome was ambiguous, refetch the Finance ledger before retrying.

The current GlobalExceptionHandler has no gate-specific 503 handler; current pessimistic/optimistic lock conflicts are mapped to 409. This must be added in a later implementation task. No current runtime behavior is claimed.

## 5. Emergency path after corrections

Emergency security release:
- requires incident ID, reason, exact source SHA + immutable artifact digest, fresh known count/anomaly result, and two distinct approvers;
- fences new Session starts through QUIESCE_REQUESTED;
- acquires the exclusive write barrier and waits for in-flight writes, including Finance and audit triggers;
- records EMERGENCY_DEPLOYING before provider deploy;
- may proceed with active count > 0 only because the incident approval accepts that active gameplay mutations will be temporarily rejected after DRAINING/EMERGENCY_DEPLOYING;
- does not bypass unknown state, missing parents, artifact mismatch, write drain, approval or audit;
- no destructive migration may be bundled.

Active Session state remains persisted at its last committed point; Host/Player reconnect and refetch after recovery. No forced reload is used.


## Round 3 SQL authority

[Migration Proposal](CR16B_MIGRATION_PROPOSAL.md) and its sole [disposable SQL contract](CR16B_POC/gate.sql) supersede earlier illustrative SQL, row-only locking and isolation descriptions. Runtime writers must acquire W at transaction entry before domain locks; statement and row triggers are backstops. READ COMMITTED applies to writers and coordinator. Ten POC groups are prepared, not executed; existing 98 acceptance IDs are unchanged. No production gate or provider change is authorized.
