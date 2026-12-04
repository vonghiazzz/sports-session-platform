# CR-16B — Bounded Implementation Plan

- **Task:** SPORTS-EOP-PARALLEL-02 / Issue #103
- **PR:** #101
- **Mode:** DESIGN FINALIZATION ONLY — no source implementation authorized in this round
- **Baseline:** `main@d52adf6eafb76027a32e5c1238024e48305f452f`

## 1. Scope boundary

Team A owns future implementation of:
- durable release-gate state and audit;
- primary-PostgreSQL active-session count;
- Session-start fence;
- business-write drain;
- backend readiness/graceful shutdown;
- release classification and operator orchestration;
- Host/Player no-forced-reload and recovery contract, excluding Team C-owned notification files.

Team A must not edit:
- Team C Match/TurnCall/notification/Service Worker files or tests;
- Team B data-boundary/audit documents;
- EOP source;
- PM-owned `docs/01_MASTER_PLAN.md`.

Team C's call-to-court phase remains part of the parent IN_PROGRESS Session. Team A's count does not depend on Match being PLAYING. Any new Team C call/reservation tables must be included in the DB write barrier and consistency-anomaly query only after Team C submits accepted DDL; Team A must not invent its schema.

## 2. Release-class contract

| Class | Active Sessions | Write drain | Compatibility/readiness | Rollback / recovery | Approval |
|---|---|---|---|---|---|
| Safe frontend-only | Allowed if backend remains unchanged and current Session pages are not forced to reload | No backend drain | Exact frontend SHA; old bundle remains usable; no API/schema dependency break | Vercel rollback to previous READY artifact; backend untouched | PM release approval |
| Backward-compatible backend | Current Render single-instance: wait for zero. Active allowed only after separately proven multi-instance/rolling zero-downtime capability | Drain in-flight writes for current single-instance restart | Old frontend + new backend and old/new schema compatibility; readiness must be real, not static UP | Roll back compatible code; keep additive schema | PM release approval |
| Risky backend | Zero active Sessions required | Quiesce, then drain all business writes | Exact SHA, full regression, schema/API review, readiness and recovery | Code rollback only if schema/data compatible; otherwise forward recovery | PM + architecture/security review |
| Expand migration | Current startup-Flyway + one-instance path: wait for zero active Sessions. Online active release only after separate migration-job/lock proof | Drain writes for startup migration on current topology; online expand job must prove lock safety | Old/new code compatibility, additive DDL, bounded lock duration, backfill checkpoints | Keep expanded schema; code rollback must remain compatible | PM + DB reviewer |
| Contract/destructive migration | Zero active Sessions and zero writes | Full quiesce + drain | Old code removed; backup/restore tested; destructive DDL and locks reviewed | Restore/forward recovery plan; no assumed down migration | Explicit PM + DB/security approval |
| Emergency security | May bypass zero count only when count is known and anomaly-free | Still fence new Session starts and drain in-flight writes before process replacement | Exact source SHA + immutable artifact digest, incident ID, two distinct approvers; no destructive migration | Immediate post-deploy health/security checks; RECOVERY_REQUIRED on uncertainty | PM + Security / incident commander, two-person |

## 3. Work phases — test each before proceeding

### Phase 0 — Governance and deployment prerequisites (no runtime code)

Tasks:
- PM approves architecture, migration proposal, lock keys and error contract.
- Confirm repository branch protection / required status checks in a separate PM-owned governance task.
- Decide how Render main auto-deploy is gated in a separate provider-settings task.
- Verify Vercel Git production behavior read-only; do not change it here.
- Confirm DB role ownership for gate state and append-only audit.

Exit criteria:
- Explicit approval references recorded.
- No uncontrolled merge-to-production path remains for any service that requires a release gate, or the affected release class remains NO-GO.

### Phase 1 — Additive gate persistence and DB fence

Team A-owned implementation files (candidate paths):
- `backend/src/main/resources/db/migration/V19__create_release_gate_control.sql` (version only after PM approval and fresh Flyway-head check).
- `backend/src/main/java/com/sportssession/platform/releasegate/**` (new package; exact package naming subject to repository architecture conventions).
- Trigger SQL/functions in the approved migration.

Tasks:
- Add singleton gate state and append-only audit.
- Add admission advisory-lock trigger on Session PLANNED → IN_PROGRESS.
- Add generic write-barrier trigger on approved business tables.
- Map gate rejection to stable retryable API response without leaking SQL internals.
- Ensure migration does not alter existing business data.

Tests before next phase:
- Flyway clean install and upgrade from V18 on disposable PostgreSQL matching supported major.
- Existing V1–V18 migration path unchanged.
- Audit update/delete/truncate privilege tests.
- Trigger allows OPEN, rejects new start in QUIESCE_REQUESTED, rejects writes in DRAINING/DEPLOYING/VERIFYING/RECOVERY_REQUIRED.
- Test Team C table attachment only after Team C DDL is accepted.

### Phase 2 — Active-state reader and anomaly detector

Candidate source:
- New `releasegate/application/ActiveSessionStateReader`.
- Read-only repository/query under `releasegate/infrastructure`.

Tasks:
- Query primary DB writer only.
- Count distinct Session IDs with parent IN_PROGRESS or child PLAYING state.
- Return count, anomaly count, observedAt, source identity and schema version.
- UNKNOWN on connection/query/permission/timeout/staleness/invalid result.
- Include Team C pending-call/reservation anomaly states after accepted schema contract.

Tests before next phase:
- zero, one, multiple Sessions;
- multiple Matches/Courts in one Session count once;
- Session between queue turns counts active;
- parent/child inconsistency returns NO-GO;
- DB failure/stale source returns UNKNOWN, never zero;
- query plan/index performance review on representative synthetic volume.

### Phase 3 — Race-free Session-start fence

Team A-owned source:
- `session/application/SessionService.java#startSession`.
- `session/infrastructure/SessionRepository.java#findByIdForUpdate`.
- approved DB trigger from Phase 1.

Tasks:
- Use explicit Session row lock in service for predictable serialization.
- Keep DB trigger as authoritative protection for old/mixed-version application instances.
- Quiesce transition obtains exclusive admission lock and commits mode before reading active count.
- Preserve existing Session operations during QUIESCE_REQUESTED.
- Review cancellation/terminal-state consistency with Team C call lifecycle; do not edit Team C files.

Concurrency tests before next phase:
1. Start transaction gets admission shared lock first: gate waits; start commits; gate then sees active count > 0.
2. Gate gets admission exclusive lock first: commits QUIESCE_REQUESTED; start waits then rejects.
3. Repeat with concurrent Session starts and multiple DB connections.
4. Verify no interleaving can produce count=0 followed by a committed Session start.
5. Verify duplicate/retry start remains idempotent/conflict-safe.

### Phase 4 — Business-write drain and Finance protection

Tasks:
- Attach generic DB write barrier to the complete approved business-table inventory.
- Gate enters DRAINING only after active count = 0 and anomaly count = 0.
- Exclusive write-barrier lock waits for in-flight transactions.
- Subsequent writes receive retryable 503; reads remain available when service health permits.
- Finance form retains dirty values and never shows success before server commit.
- Queue, MatchPlan, Match, Participants, Courts, Finance and rating history remain database authoritative.

Tests before next phase:
- Hold Finance save transaction; DRAINING must wait.
- Hold Finance close transaction; DRAINING must wait.
- Race MatchPlan queue mutation against DRAINING.
- Race Session/Participant/Court update against DRAINING.
- Writes after DRAINING are rejected without partial commit.
- Retry after OPEN does not duplicate Finance/payment/queue mutations.

### Phase 5 — Graceful shutdown and client continuity

Team A-owned source candidates:
- `backend/src/main/resources/application.yml`.
- Readiness/health configuration and shutdown lifecycle components.
- Host/Player UI update notice components outside Team C ownership.

Tasks:
- Separate liveness from readiness.
- Configure bounded Spring graceful shutdown.
- Stop accepting new HTTP work after DRAINING; finish in-flight requests.
- Publish optional SSE draining event, close emitters deliberately.
- Host reconnect invalidates/refetches Session, Participants, Courts, Matches, MatchPlans and TurnCalls.
- Player reconnect refetches snapshot; retain existing 5-second polling fallback.
- No force reload while Session/Match active or form dirty.
- Preserve Service Worker Player route and notification click behavior; Team C-owned file remains untouched.

Tests before next phase:
- SIGTERM with in-flight read and write requests.
- SSE connection loss/reconnect for Host and Player.
- Snapshot recovery after process restart.
- Web Push/TurnCall worker interruption; no expired/acknowledged/cancelled duplicate delivery.
- Dirty Finance form survives 503/reconnect.
- Frontend release while old tabs stay open; no automatic reload.

### Phase 6 — Release orchestrator and provider boundary

Tasks:
- Build an internal release command/workflow that reads gate state and verifies exact commit/artifact SHA.
- Classify changed artifacts and required checks before deployment.
- Prevent merge-only auto-deploy from bypassing gate; provider setting changes require separate PM approval.
- Verify provider deployment IDs and deployed SHA before reopening gate.
- Keep emergency override as a separate audited command path, not a public endpoint.

Tests before next phase:
- Each of six release classes.
- Wrong SHA/artifact digest rejected.
- Unknown provider outcome -> RECOVERY_REQUIRED.
- No second deployment while one release is active.
- Emergency override requires incident, known count, anomaly=0, two distinct approvers and append-only audit.
- Emergency with UNKNOWN count rejected.

### Phase 7 — Full regression and rollout readiness

- Full frontend/backend regression.
- Flyway integration from clean database and V18 snapshot.
- Concurrency tests.
- Browser tests for Host/Player/Finance.
- Isolated Render restart test matching one-instance topology.
- Vercel frontend-only active-session test.
- Backup/restore and migration recovery drill.
- Exact-head GitHub Actions.
- One approved Preview only if necessary; no Production until PM separately approves.

## 4. Rollback / recovery by implementation phase

| Phase | Failure | Recovery |
|---|---|---|
| Gate migration | Migration fails before commit | Do not deploy code; inspect Flyway history and transaction state; correct forward in isolated DB |
| Gate migration committed | New code fails | Keep additive gate tables/triggers; rollback compatible code only if it understands retry response or keep maintenance closed; never drop trigger blindly |
| Count reader | DB unavailable / inconsistent | UNKNOWN / NO-GO; no deployment |
| Quiesce fence | Race test fails | Do not proceed; keep release workflow disabled; restore OPEN only after proving no deploy started |
| Write barrier | Transaction fails/drain timeout | Abort before deployment; keep data; inspect locks and audit |
| Graceful shutdown | Process fails readiness | Keep gate closed; inspect runtime; restore compatible previous artifact or RECOVERY_REQUIRED |
| Orchestrator | Provider response ambiguous | RECOVERY_REQUIRED; verify provider's actual deployed SHA before any reopen |
| Contract migration | Integrity check fails | Use migration-specific restore/forward recovery; no generic down migration |

## 5. Dependencies and blockers

| Dependency | Effect | Handling |
|---|---|---|
| PM approval of migration proposal | Required before any executable Flyway migration | Block Phase 1 |
| Team C call/ack schema | Needed to attach barrier and anomaly checks to newly introduced tables/states | Team A continues independent design; add integration only after accepted DDL; do not edit Team C files |
| Team B data-boundary audit | No required dependency for gate design | Do not wait; do not edit Team B docs |
| Render provider setting change | Needed before merge cannot auto-trigger backend deploy | Separate PM-authorized provider task; until then backend production release is NO-GO |
| Vercel auto-deploy verification | Needed for exact frontend release path | Read-only check first; no settings change in this workstream |
| DB runtime role names | Needed for audit privileges and trigger ownership | Verify from authorized configuration; do not guess or log secrets |
| Main branch protection | Currently observed disabled | Separate PM governance approval |

## 6. Implementation stop conditions

Stop and report PM blocker if:
- Team C schema conflicts with the proposed gate trigger attachment or lock ordering.
- Team C requires Match/TurnCall source changes from Team A.
- Team B-owned audit files appear in the required diff.
- Gate cannot distinguish active count from UNKNOWN.
- Any release path can deploy before gate approval.
- Current Render topology cannot demonstrate readiness or bounded shutdown.
- A migration requires destructive DDL or production backfill.
- Emergency actor/approver identity cannot be independently verified.

**No phase in this document is authorized for source implementation by the current DESIGN FINALIZATION assignment.**


---

# PM-required correction set — implementation prerequisites and bounded phases

This section supersedes earlier abbreviated role/table/trigger steps. The current assignment remains DESIGN ONLY; no phase below is authorized for source implementation yet.

## 1. Phase 0 must close two external bypasses before implementation can be released

### 0A — Render deployment trigger
- Separate PM-approved provider task must set Render Auto-Deploy to Manual/Off.
- Restrict manual deploy and deploy API credentials to release coordinator/authorized operators.
- Verify an ordinary merge to main cannot trigger a production deployment.
- Verify release coordinator can trigger only an approved exact SHA/artifact and confirm provider-reported SHA.
- Until verified, all backend production release is NO-GO.

### 0B — Database identity/privilege separation
Current `application.yml` enables startup Flyway and uses the same datasource credential hierarchy. Actual Render DB role is unknown. Before any executable migration:
- Establish a NOLOGIN schema/table owner.
- Establish a separate migration login used only by a migration job; do not place its credential in the runtime application process.
- Disable startup Flyway in runtime after the migration job is operational.
- App runtime and every background-job role are restricted DML roles; no owner/migrator/gate-owner membership.
- Gate and audit function owners are NOLOGIN; release coordinator has EXECUTE only on controlled transition functions.
- Capture role attributes, memberships, table owners, schema privileges, sequence grants and enabled triggers from a disposable PostgreSQL environment and later from an approved non-production environment.

Exit tests:
- Runtime/job roles cannot TRUNCATE, CREATE, ALTER, DROP, disable triggers, set session_replication_role, SET ROLE to owner, or modify flyway_schema_history.
- Runtime cannot directly mutate session_audit_events.
- Trigger-bound DML works without granting runtime direct EXECUTE on SECURITY DEFINER trigger functions.
- Migration job can upgrade from V18 using its isolated credential.

## 2. Phase 1 — Complete inventory and additive database proposal

The migration inventory contains 21 mutable V18 business tables plus `players_player_code_seq`. Attach the generic write barrier to all 21, including:
- all 19 public tables;
- `sports_private.player_push_subscriptions`;
- `sports_private.turn_calls`;
- `public.session_audit_events`, including V15/V16 indirect trigger writes.

The complete list and migration versions are in `CR16B_STATE_MATRIX.md`. There are no business-table exclusions. Flyway metadata, system catalogs and the sequence are separately controlled as described there.

Trigger package must include:
- Generic BEFORE INSERT/UPDATE/DELETE row trigger on every business table.
- BEFORE TRUNCATE statement trigger on every business table as defense in depth.
- Session admission trigger on `public.sessions` for INSERT with status IN_PROGRESS and UPDATE entering IN_PROGRESS.
- Deterministic trigger naming/order so the generic barrier runs before the Session admission trigger.
- V15/V16 audit functions converted to SECURITY DEFINER only after review of owner, fixed search_path, schema qualification and minimal privileges.

No Team C Match/TurnCall/notification source files may be changed. The current V18 TurnCall table is in the write barrier; Team C's future CALLING/reservation state is added to the active-state integrity query only after its schema is accepted.

## 3. Phase 2 — One-statement active-state observation

Candidate Team A-owned source:
- `releasegate/application/ActiveSessionStateReader`.
- `releasegate/infrastructure/ActiveSessionStateRepository`.

One SQL statement must return:
- active count (COUNT DISTINCT Session IDs);
- session-runtime anomaly count;
- primary/replica indicator;
- database/server identity;
- statement timestamp.

Use READ COMMITTED. The statement checks Session/Participant/Court/Match/MatchPlan/Finance/TurnCall/Push/Audit reference integrity and cross-Session relationships. Any missing parent or mismatch => UNKNOWN and active count NULL. Do not split count and anomaly queries.

Tests before proceeding:
- zero/one/multiple active Session;
- two playing Courts in one Session count once;
- parent IN_PROGRESS between queue turns counts;
- missing parent/cross-session mismatch => UNKNOWN;
- replica, failover, timeout or malformed query => UNKNOWN;
- same-statement snapshot evidence.

## 4. Phase 3 — Session admission fence and transaction lock protocol

Candidate Team A-owned source:
- `session/application/SessionService.java#startSession`.
- `session/infrastructure/SessionRepository.java`.
- new gate guard SQL functions/triggers from approved migration.

Admission trigger must protect:
1. INSERT with status IN_PROGRESS;
2. UPDATE where status enters IN_PROGRESS.

Both require admission shared transaction lock `(16416,2)` and gate mode OPEN. Runtime/job roles cannot bypass it.

Lock protocol:
- Generic business DML obtains shared write lock `(16416,1)` first.
- Session start then obtains shared admission lock `(16416,2)`.
- OPEN→QUIESCE_REQUESTED obtains exclusive admission lock only, writes state/audit, commits.
- After active Sessions finish, DRAINING obtains exclusive write lock only, rechecks active count/anomalies in one fresh statement while holding it, updates state/audit and commits.
- Never hold both exclusive locks in one transaction.
- Candidate advisory keys require a database-wide collision check; repository source scan alone is not enough.

Isolation/timeouts:
- READ COMMITTED for every coordinator transaction.
- Initial proposed lock_timeout 5s; active-state statement_timeout 10s.
- Write-drain retries until configured deadline; never kill in-flight transactions.
- 55P03 lock timeout: rollback/re-read/retry bounded.
- 40P01 deadlock and 40001 serialization failure: whole transaction rollback; at most three idempotent retries with jitter; persistent failure => RECOVERY_REQUIRED.
- 57014, connection failure or replica => UNKNOWN/NO-GO.
- Only the stable token SPORTS_RELEASE_GATE_CLOSED maps to HTTP 503.

Concurrency tests:
- Session start lock wins; gate waits and counts new Session.
- Quiesce lock wins; INSERT/UPDATE waits then rejects.
- Race many app/job connections against the fence.
- Verify no Session can commit after accepted zero.

## 5. Phase 4 — Full write barrier and Finance protection

Protect every mutable V18 business table, not only Session-scoped tables. Include scheduled Rating writes, Team C-owned TurnCall/Push writes, Shuttle Catalog and indirect audit rows.

Finance source paths:
- GET /api/sessions/{id}/finance — read-only.
- PUT /api/sessions/{id}/finance — save.
- POST /api/sessions/{id}/finance/close — close.
- Shuttle Catalog create/update — separate global write.

Save is a transactional aggregate replacement:
- session_finances upsert;
- shuttle snapshot delete/reinsert;
- optional participant payment delete/reinsert with absolute amounts;
- V15/V16 audit inserts.
Close is transactional and uses COALESCE(closed_at), so repeated close is idempotent.

Implementation must:
- map gate token to HTTP 503 + Retry-After;
- ensure all source/indirect DML rolls back as one transaction;
- keep Finance form dirty and preserve values on 503;
- no automatic POST/PUT replay;
- explicit retry after refetch; same absolute PUT must not increment amount_paid;
- optionally add an idempotency key only if PM accepts the API contract for duplicate audit-event suppression.

Tests:
- hold Finance save/close and verify DRAINING waits;
- Finance 503 is all-or-nothing;
- repeated PUT does not double payment;
- repeated close is idempotent;
- V15/V16 audit writes share the barrier;
- catalog, rating and TurnCall worker DML are blocked after DRAINING.

## 6. Phase 5 — Graceful shutdown and client continuity

Keep existing Host/Player snapshot recovery:
- Host reconnect invalidates/refetches Session, roster, Courts, Matches, MatchPlans and TurnCalls.
- Player reconnect refetches authoritative snapshot; 5-second polling fallback remains.
- No force reload while active Session/Match or dirty Finance form.
- Close SSE emitters deliberately; do not wait 30-minute emitter timeout.
- Graceful shutdown/readiness must be tested against current one-instance Render topology.
- No Team C Service Worker/notification source changes in Team A scope.

## 7. Phase 6 — Release coordinator and external provider gate

No application release workflow can be considered safe while Render auto-deploy remains enabled.

The release coordinator:
1. verifies provider Auto-Deploy is Off and deploy authority restricted;
2. verifies exact source SHA + immutable artifact digest and PM approval;
3. engages QUIESCE_REQUESTED;
4. waits for zero/known active state as required;
5. drains all writes;
6. marks DEPLOYING;
7. invokes provider deployment;
8. verifies exact deployed SHA/digest;
9. checks readiness/schema/business integrity;
10. opens gate only after successful verification.

Any unknown provider response => RECOVERY_REQUIRED. Never auto-open on lease expiry.

## 8. Updated implementation stop conditions

Stop and report PM blocker if:
- actual Render DB role cannot be separated from migration ownership;
- any app/job role is owner/superuser or can disable/skip triggers;
- Render autoDeploy cannot be closed/restricted;
- any of the 21 mutable tables lacks a barrier or indirect trigger write path is not covered;
- Session INSERT IN_PROGRESS is not guarded;
- count and anomaly are not one primary snapshot;
- any missing parent/mismatched session reference is treated as zero;
- Finance 503 path can partially commit, double-apply payment, or clear dirty form;
- advisory lock namespace collision cannot be ruled out;
- Team C schema requires editing Team C-owned files.

**Current state remains DESIGN ONLY. No implementation or migration is authorized by this correction set.**

## Round 3 SQL authority

[Migration Proposal](CR16B_MIGRATION_PROPOSAL.md) and its sole [disposable SQL contract](CR16B_POC/gate.sql) supersede earlier illustrative SQL, row-only locking and isolation descriptions. Runtime writers must acquire W at transaction entry before domain locks; statement and row triggers are backstops. READ COMMITTED applies to writers and coordinator. Ten POC groups are prepared, not executed; existing 98 acceptance IDs are unchanged. No production gate or provider change is authorized.
