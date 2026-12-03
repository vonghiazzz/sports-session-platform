# CR-16B — PostgreSQL Release Gate Migration Proposal

**REVIEW ONLY — NOT AN EXECUTABLE MIGRATION**

- **Task:** SPORTS-EOP-PARALLEL-02 / Issue #103
- **PR:** #101
- **Baseline:** PostgreSQL schema V18; source main `d52adf6eafb76027a32e5c1238024e48305f452f`
- **Decision:** A small additive operational schema is proposed. No Flyway file has been created and no database has been changed.

## 1. Why a database object is required

The release gate must remain authoritative across backend restarts and multiple operator processes. JVM memory, browser state, Redis, SSE emitter counts and metrics cannot provide that guarantee.

The Session-start race also cannot be closed by a client-side or post-query check. A durable PostgreSQL fence must serialize the Session transition against quiesce.

Proposed objects:
- `sports_ops.release_gate_state`: singleton state row and current release lease.
- `sports_ops.release_gate_audit`: append-only release/override history.
- Two reserved PostgreSQL transaction-level advisory-lock keys:
  - `(16416, 1)`: business-write drain barrier.
  - `(16416, 2)`: Session-start admission fence.
- Trigger functions to enforce start admission and write draining.

The advisory key pair is a proposal only. Before implementation, confirm no collision with all deployed code/jobs and reserve the namespace in the architecture register.

## 2. Proposed state and audit DDL

The following is a review artifact. It is not under `backend/src/main/resources/db/migration`, must not be executed, and is not approved for production.

```sql
CREATE SCHEMA sports_ops;

CREATE TABLE sports_ops.release_gate_state (
    singleton_key SMALLINT PRIMARY KEY DEFAULT 1,
    mode VARCHAR(32) NOT NULL,
    release_id UUID,
    release_class VARCHAR(40),
    source_commit_sha CHAR(40),
    artifact_digest TEXT,
    target_services TEXT[] NOT NULL DEFAULT '{}',
    incident_id TEXT,
    requested_by TEXT,
    reason TEXT,
    active_session_count INTEGER,
    active_state_anomaly_count INTEGER,
    active_state_observed_at TIMESTAMPTZ,
    lease_owner TEXT,
    lease_expires_at TIMESTAMPTZ,
    heartbeat_at TIMESTAMPTZ,
    state_version BIGINT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT chk_release_gate_singleton
        CHECK (singleton_key = 1),
    CONSTRAINT chk_release_gate_mode
        CHECK (mode IN (
            'OPEN',
            'QUIESCE_REQUESTED',
            'DRAINING',
            'DEPLOYING',
            'VERIFYING',
            'RECOVERY_REQUIRED',
            'EMERGENCY_DEPLOYING'
        )),
    CONSTRAINT chk_release_gate_class
        CHECK (
            release_class IS NULL OR release_class IN (
                'SAFE_FRONTEND',
                'BACKWARD_COMPATIBLE_BACKEND',
                'RISKY_BACKEND',
                'EXPAND_MIGRATION',
                'CONTRACT_MIGRATION',
                'EMERGENCY_SECURITY'
            )
        ),
    CONSTRAINT chk_release_gate_sha
        CHECK (
            source_commit_sha IS NULL
            OR source_commit_sha ~ '^[0-9a-f]{40}$'
        ),
    CONSTRAINT chk_release_gate_counts
        CHECK (
            (active_session_count IS NULL OR active_session_count >= 0)
            AND
            (active_state_anomaly_count IS NULL
                OR active_state_anomaly_count >= 0)
        ),
    CONSTRAINT chk_release_gate_version
        CHECK (state_version >= 0)
);

INSERT INTO sports_ops.release_gate_state (
    singleton_key, mode, state_version
)
VALUES (1, 'OPEN', 0);

CREATE TABLE sports_ops.release_gate_audit (
    event_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    singleton_key SMALLINT NOT NULL
        REFERENCES sports_ops.release_gate_state(singleton_key),
    release_id UUID,
    event_type VARCHAR(48) NOT NULL,
    previous_mode VARCHAR(32),
    new_mode VARCHAR(32),
    release_class VARCHAR(40),
    source_commit_sha CHAR(40),
    artifact_digest TEXT,
    target_services TEXT[] NOT NULL DEFAULT '{}',
    incident_id TEXT,
    actor_ref TEXT,
    approver_one_ref TEXT,
    approver_two_ref TEXT,
    reason TEXT,
    active_session_count INTEGER,
    active_state_anomaly_count INTEGER,
    active_state_observed_at TIMESTAMPTZ,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT chk_release_gate_audit_sha
        CHECK (
            source_commit_sha IS NULL
            OR source_commit_sha ~ '^[0-9a-f]{40}$'
        ),
    CONSTRAINT chk_release_gate_audit_counts
        CHECK (
            (active_session_count IS NULL OR active_session_count >= 0)
            AND
            (active_state_anomaly_count IS NULL
                OR active_state_anomaly_count >= 0)
        ),
    CONSTRAINT chk_emergency_audit_complete
        CHECK (
            event_type <> 'EMERGENCY_OVERRIDE_APPROVED'
            OR (
                release_id IS NOT NULL
                AND release_class = 'EMERGENCY_SECURITY'
                AND source_commit_sha IS NOT NULL
                AND artifact_digest IS NOT NULL
                AND length(btrim(artifact_digest)) > 0
                AND incident_id IS NOT NULL
                AND length(btrim(incident_id)) > 0
                AND reason IS NOT NULL
                AND length(btrim(reason)) > 0
                AND active_session_count IS NOT NULL
                AND active_state_anomaly_count = 0
                AND active_state_observed_at IS NOT NULL
                AND approver_one_ref IS NOT NULL
                AND approver_two_ref IS NOT NULL
                AND approver_one_ref <> approver_two_ref
            )
        )
);

REVOKE ALL ON sports_ops.release_gate_audit FROM PUBLIC;
```

### DDL notes

- Do not invent a database role name. Before implementation, map the actual Render application role, migration owner and release-orchestrator role; grant only the minimum required privileges.
- The application runtime must not be able to update/delete audit rows. The migration owner should own the audit table; application and release roles receive INSERT/SELECT only as required.
- Add a database trigger rejecting UPDATE/DELETE on the audit table; revoke TRUNCATE and all DDL privileges from runtime roles. PostgreSQL table owners/superusers can bypass ordinary privilege controls, so ownership must be held by a separate migration role.
- The emergency audit CHECK enforces required fields and two distinct approver references. A controlled transition procedure must additionally verify active-state freshness, count/anomaly values, artifact provenance and approval identity.
- Do not treat a commit SHA alone as an immutable artifact digest. Record both source commit SHA and the provider/container artifact digest or immutable deployment artifact reference.
- The gate is an internal deployment control. Do not expose an unauthenticated public endpoint or add Host IAM/tenant authorization in this task.

## 3. Authoritative active-session query

Proposed primary-writer query:

```sql
WITH child_active_sessions AS (
    SELECT m.session_id
    FROM matches m
    WHERE m.status = 'PLAYING'

    UNION

    SELECT p.session_id
    FROM session_participants p
    WHERE p.status = 'PLAYING'

    UNION

    SELECT c.session_id
    FROM session_courts c
    WHERE c.status = 'PLAYING'
),
active_sessions AS (
    SELECT s.id AS session_id
    FROM sessions s
    WHERE s.status = 'IN_PROGRESS'

    UNION

    SELECT child.session_id
    FROM child_active_sessions child
)
SELECT COUNT(DISTINCT session_id)
FROM active_sessions;
```

Separate consistency-anomaly query:

```sql
WITH child_active_sessions AS (
    SELECT m.session_id FROM matches m WHERE m.status = 'PLAYING'
    UNION
    SELECT p.session_id FROM session_participants p WHERE p.status = 'PLAYING'
    UNION
    SELECT c.session_id FROM session_courts c WHERE c.status = 'PLAYING'
)
SELECT COUNT(DISTINCT child.session_id)
FROM child_active_sessions child
JOIN sessions s ON s.id = child.session_id
WHERE s.status <> 'IN_PROGRESS';
```

Interpretation:
- Every IN_PROGRESS Session counts, including waiting/queue periods with no PLAYING Match.
- Multiple active Matches/Courts in one Session count as one active Session.
- A child PLAYING state under PLANNED/COMPLETED/CANCELLED parent is an anomaly and NO-GO.
- Query errors, replica/stale source, malformed result, missing parent, or anomaly count > 0 return UNKNOWN / NO-GO.
- The count and anomaly query must use the primary PostgreSQL writer with a fresh committed view after the Session-start fence has committed.
- Once Team C's call-to-court schema is accepted, include any pending/reserved call state in the anomaly query for terminal parents. Do not guess Team C's future enum/table names. The parent IN_PROGRESS Session already protects the normal call-to-court period.

## 4. Proposed transaction-lock protocol

### 4.1 Session-start admission fence

Database trigger on `sessions` BEFORE UPDATE OF `status`:

1. For a PLANNED → IN_PROGRESS transition, acquire `pg_advisory_xact_lock_shared(16416, 2)`.
2. Read the singleton gate mode from `sports_ops.release_gate_state`.
3. Permit only `OPEN`.
4. Reject QUIESCE_REQUESTED or any later state with SQLSTATE `55P03` and stable error code `SPORTS_RELEASE_GATE_CLOSED`.

Gate transition OPEN → QUIESCE_REQUESTED:

1. Acquire exclusive `pg_advisory_xact_lock(16416, 2)`.
2. Update gate row to QUIESCE_REQUESTED and append audit event in the same transaction.
3. Commit the state change.
4. Read active-session count from the primary DB after the fence commit.

This closes both race orderings:
- If Session start gets the shared admission lock first, it commits before the gate obtains the exclusive lock; the subsequent count sees the Session.
- If quiesce gets the exclusive lock first, the Session-start trigger waits, then sees QUIESCE_REQUESTED and rejects the start.

An application-only check is not sufficient because an old instance or background job could bypass it.

### 4.2 Business-write drain barrier

Every business DML transaction acquires shared `pg_advisory_xact_lock_shared(16416, 1)` through database triggers before its mutation. During QUIESCE_REQUESTED the trigger allows existing Session work to continue.

When active count reaches zero and anomaly count is zero:

1. Gate coordinator acquires exclusive `pg_advisory_xact_lock(16416, 1)`.
2. The exclusive lock waits for every in-flight business transaction holding the shared lock, including Finance saves/close, Session/Participant/Court mutations, Match/MatchPlan/Queue mutations, rating and notification state changes.
3. While holding the exclusive lock, update gate mode to DRAINING and append audit event.
4. Commit; subsequent DML acquires shared lock, reads DRAINING and is rejected with retryable maintenance error.

This ensures the gate does not merely sample zero and then race an in-flight write.

### 4.3 Trigger attachment scope

Initial attachment inventory for review:
- `sessions`
- `session_participants`
- `session_courts`
- `matches`
- `match_participants`
- `match_plans`
- `match_plan_participants`
- `session_finances`
- `session_finance_shuttle_items`
- `session_finance_participant_payments`
- `player_ratings`, `rating_events`, `rating_adjustments`
- `sports_private.turn_calls`
- `sports_private.player_push_subscriptions`
- relevant session audit tables and any newly accepted Team C call/reservation tables.

This list must be reconciled against the complete V18 schema and Team C's accepted DDL before a migration is written. Do not attach a trigger to the gate's own state/audit tables. Trigger ordering and nested audit-trigger behavior must be covered by PostgreSQL integration tests.

### 4.4 Lock ordering and deadlock review

- Business DML: write-barrier shared lock first; Session-start admission shared lock only for PLANNED → IN_PROGRESS.
- Quiesce transition: admission exclusive lock only; it does not acquire the write-barrier lock.
- DRAINING transition: write-barrier exclusive lock only; it does not acquire the admission lock.
- State transition also locks the singleton gate row with `SELECT ... FOR UPDATE`; gate coordinator must use one consistent ordering for gate-row and advisory locks.
- Before implementation, run PostgreSQL concurrency tests under READ COMMITTED and inspect deadlock logs; confirm advisory key pair is unused by all application/jobs.

## 5. Retryable API behavior

Database trigger rejection is proposed to use SQLSTATE `55P03` and message token `SPORTS_RELEASE_GATE_CLOSED`. Application exception mapping must return a stable retryable HTTP 503 response with a bounded `Retry-After` value and no SQL internals.

Frontend requirements:
- Host/Finance form remains dirty; do not clear values or show success.
- Player/Host read endpoints remain available where provider/service health permits.
- No automatic retry loop that duplicates a mutation. Mutation retries must use existing idempotency/concurrency contracts or explicit user retry.
- No automatic page reload.

This API mapping is a source implementation requirement; it is not present in current main.

## 6. Migration rollout and rollback proposal

### Expand
- Add `sports_ops` schema, singleton gate row, audit table, functions and triggers in an additive migration.
- Deploy this migration only in a separately PM-approved bootstrap maintenance window with zero active Sessions and no in-flight writes, because old application instances do not yet honor the fence.
- Do not assume the current one-instance Render restart is zero downtime.
- Keep current V18 business schema intact; no rewrite of existing Session/Match/Finance rows.

### Compatibility
- Existing reads continue.
- New gate-aware code uses the same database state and translates gate rejection to retryable maintenance response.
- Existing code cannot bypass the database triggers.
- Team C's new call/ack tables must be included in the write barrier in the same approved migration batch or a follow-up additive migration before their feature is released.

### Rollback / forward recovery
- A code rollback must not drop the gate tables or disable triggers while the release may still be in progress.
- If gate code fails before any deployment begins, an operator may return mode to OPEN only after proving no candidate deployment started and the gate row/audit are consistent.
- If deployment outcome is unknown, set/retain RECOVERY_REQUIRED and keep writes blocked until provider SHA, schema and data state are verified.
- The schema is additive; prefer forward-fix or keep the gate installed. Dropping triggers/tables is a separate contract migration after all gate-aware code and operational workflows are retired.
- A Flyway migration that has committed is not rolled back by reverting application code. Destructive rollback requires a separately tested database restore/recovery plan.

## 7. PM decisions required before any executable migration

1. Approve the `sports_ops` schema and table names.
2. Approve advisory lock namespace/keys after full collision review.
3. Approve trigger attachment table inventory, including Team C's final call/ack schema.
4. Approve the runtime SQLSTATE-to-HTTP 503 contract.
5. Approve database role/ownership model for append-only audit.
6. Approve initial zero-active-session maintenance window.
7. Approve backup/restore evidence and the exact Flyway version only after source review.

**No migration file, SQL execution, production DB access or provider change is authorized by this proposal.**


## 8. Proposed trigger-function contract (review-only SQL)

The following functions illustrate the enforcement contract. They are not approved for execution. Exact function ownership, privileges, lock namespace and table inventory require PM/DB review.

```sql
CREATE OR REPLACE FUNCTION sports_ops.guard_business_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, sports_ops
AS $function$
DECLARE
    gate_mode VARCHAR(32);
BEGIN
    -- Shared transaction lock is held until the business transaction ends.
    PERFORM pg_advisory_xact_lock_shared(16416, 1);

    SELECT mode
      INTO gate_mode
      FROM sports_ops.release_gate_state
     WHERE singleton_key = 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION USING
            ERRCODE = '55000',
            MESSAGE = 'SPORTS_RELEASE_GATE_UNKNOWN';
    END IF;

    IF gate_mode NOT IN ('OPEN', 'QUIESCE_REQUESTED') THEN
        RAISE EXCEPTION USING
            ERRCODE = '55P03',
            MESSAGE = 'SPORTS_RELEASE_GATE_CLOSED';
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION sports_ops.guard_session_start()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, sports_ops
AS $function$
DECLARE
    gate_mode VARCHAR(32);
BEGIN
    IF OLD.status = 'PLANNED' AND NEW.status = 'IN_PROGRESS' THEN
        -- Shared lock serializes Session start with QUIESCE_REQUESTED.
        PERFORM pg_advisory_xact_lock_shared(16416, 2);

        SELECT mode
          INTO gate_mode
          FROM sports_ops.release_gate_state
         WHERE singleton_key = 1;

        IF NOT FOUND OR gate_mode <> 'OPEN' THEN
            RAISE EXCEPTION USING
                ERRCODE = '55P03',
                MESSAGE = 'SPORTS_SESSION_START_BLOCKED_BY_RELEASE_GATE';
        END IF;
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION sports_ops.reject_release_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, sports_ops
AS $function$
BEGIN
    RAISE EXCEPTION USING
        ERRCODE = '42501',
        MESSAGE = 'SPORTS_RELEASE_AUDIT_IS_APPEND_ONLY';
END;
$function$;

CREATE TRIGGER trg_release_gate_02_session_start
BEFORE UPDATE OF status ON public.sessions
FOR EACH ROW
EXECUTE FUNCTION sports_ops.guard_session_start();

CREATE TRIGGER trg_release_gate_audit_no_update_delete
BEFORE UPDATE OR DELETE ON sports_ops.release_gate_audit
FOR EACH ROW
EXECUTE FUNCTION sports_ops.reject_release_audit_mutation();
```

Generic write-barrier triggers are attached to each approved business table, for example:

```sql
CREATE TRIGGER trg_release_gate_01_write_barrier
BEFORE INSERT OR UPDATE OR DELETE ON public.sessions
FOR EACH ROW
EXECUTE FUNCTION sports_ops.guard_business_write();
```

Repeat the generic trigger for the reviewed inventory in section 4.3, including accepted Team C call/ack tables after their DDL is approved. Do not attach it to `sports_ops.release_gate_state` or `sports_ops.release_gate_audit`. For a Session row update that matches both triggers, keep the generic trigger name prefixed `01_` and the Session-start trigger prefixed `02_`; PostgreSQL fires same-kind triggers alphabetically, preserving write-barrier-before-admission lock order.

Audit indexes proposed:
- `(release_id, event_id DESC)` for release history.
- `(occurred_at DESC)` for recent operator audit.
- The audit table must be owned by a migration/operations role, not the application role. Runtime roles must not receive UPDATE, DELETE, TRUNCATE or DDL privileges.

## 9. Required implementation details not encoded by DDL alone

- Gate transition service must lock the singleton state row with `SELECT ... FOR UPDATE`, validate legal state transitions, increment `state_version`, and append the audit event in the same transaction.
- QUIESCE_REQUESTED uses the admission exclusive advisory lock `(16416, 2)`; DRAINING uses the write-barrier exclusive advisory lock `(16416, 1)`. Do not acquire both exclusive locks in one transaction unless a reviewed global lock order is specified.
- DRAINING transition must wait for the write-barrier exclusive lock before changing the mode. A lease timeout must never automatically reset mode to OPEN.
- Emergency override procedure must verify two distinct approvers, incident ID, reason, exact source SHA, immutable artifact digest, fresh active count and anomaly count zero. A SQL CHECK is necessary but not sufficient to establish approver identity.
- Application exception mapping must translate the stable trigger error token to HTTP 503 with bounded Retry-After. Do not expose SQL text, lock IDs or internal table names to clients.
- Team C may introduce additional call/ack persistence. Its accepted tables must receive the generic write-barrier trigger and its active reservation states must participate in anomaly detection. Team A does not edit Team C source or invent its DDL.
- Before deployment, test trigger ordering, nested audit triggers, transaction rollback, deadlock behavior, role privileges and lock timeout on disposable PostgreSQL matching the supported production major.


## 10. Proposed gate transition transaction examples

These examples specify the lock boundary; they are review-only and not executable deployment instructions until PM approves the schema, lock keys and role model.

### OPEN → QUIESCE_REQUESTED

```sql
BEGIN;

-- Exclusive admission fence. Waits for any in-flight Session start to finish.
SELECT pg_advisory_xact_lock(16416, 2);

SELECT mode
FROM sports_ops.release_gate_state
WHERE singleton_key = 1
FOR UPDATE;

-- The gate service must verify the previous mode is OPEN and validate release metadata.
UPDATE sports_ops.release_gate_state
SET mode = 'QUIESCE_REQUESTED',
    release_id = :release_id,
    release_class = :release_class,
    source_commit_sha = :source_commit_sha,
    artifact_digest = :artifact_digest,
    target_services = :target_services,
    requested_by = :actor_ref,
    reason = :reason,
    state_version = state_version + 1,
    updated_at = clock_timestamp()
WHERE singleton_key = 1
  AND mode = 'OPEN';

-- Require exactly one updated row; append corresponding audit event atomically.
COMMIT;
```

After commit, run the fresh primary-writer active-count and anomaly queries. A count of zero is not accepted before this fence commits.

### QUIESCE_REQUESTED → DRAINING

```sql
BEGIN;

-- Exclusive write barrier waits for every in-flight business transaction.
SELECT pg_advisory_xact_lock(16416, 1);

SELECT mode
FROM sports_ops.release_gate_state
WHERE singleton_key = 1
FOR UPDATE;

-- The gate service rechecks count=0 and anomaly_count=0 immediately before this transition.
UPDATE sports_ops.release_gate_state
SET mode = 'DRAINING',
    active_session_count = 0,
    active_state_anomaly_count = 0,
    active_state_observed_at = :fresh_observed_at,
    state_version = state_version + 1,
    updated_at = clock_timestamp()
WHERE singleton_key = 1
  AND mode = 'QUIESCE_REQUESTED';

-- Require exactly one updated row; append audit event atomically.
COMMIT;
```

The exclusive transaction lock waits for all in-flight write-barrier shared locks. After DRAINING commits, subsequent DML is rejected by `guard_business_write()`.

For emergency security, the same write barrier is required, but the zero-count condition is replaced only by the separately verified known-count/anomaly-free/two-approver emergency policy. The emergency transition is audited as `EMERGENCY_DEPLOYING`; it does not skip the write drain.

### Reopen after successful verification

Only after provider reports the expected deployment SHA/digest, readiness and schema checks pass, and post-deploy integrity/smoke evidence is recorded:

```sql
BEGIN;

SELECT mode
FROM sports_ops.release_gate_state
WHERE singleton_key = 1
FOR UPDATE;

UPDATE sports_ops.release_gate_state
SET mode = 'OPEN',
    lease_owner = NULL,
    lease_expires_at = NULL,
    heartbeat_at = NULL,
    state_version = state_version + 1,
    updated_at = clock_timestamp()
WHERE singleton_key = 1
  AND mode = 'VERIFYING';

-- Require exactly one updated row; append release-completed audit event.
COMMIT;
```

If deployment state or provider response is uncertain, do not run this transition. Keep the gate in `RECOVERY_REQUIRED`.

