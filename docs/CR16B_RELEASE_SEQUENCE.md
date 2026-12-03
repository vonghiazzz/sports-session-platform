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
