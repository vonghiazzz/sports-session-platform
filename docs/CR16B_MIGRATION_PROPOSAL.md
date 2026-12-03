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
SET search_path = pg_catalog, sports_ops, public, sports_private, pg_temp
AS $function$
DECLARE
    gate_mode VARCHAR(32);
    must_check_admission BOOLEAN := FALSE;
BEGIN
    IF TG_OP = 'INSERT' THEN
        must_check_admission := NEW.status = 'IN_PROGRESS';
    ELSIF TG_OP = 'UPDATE' THEN
        must_check_admission :=
            NEW.status = 'IN_PROGRESS'
            AND OLD.status IS DISTINCT FROM NEW.status;
    END IF;

    IF must_check_admission THEN
        -- Shared lock serializes INSERT/UPDATE Session start with QUIESCE_REQUESTED.
        PERFORM pg_catalog.pg_advisory_xact_lock_shared(16416, 2);

        SELECT state.mode
          INTO gate_mode
          FROM sports_ops.release_gate_state AS state
         WHERE state.singleton_key = 1;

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

CREATE TRIGGER trg_02_release_session_admission
BEFORE INSERT OR UPDATE OF status ON public.sessions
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



---

# PM-required correction set — authoritative migration/security proposal

**This correction supersedes the earlier abbreviated trigger and inventory examples above.** In particular, the earlier UPDATE-only Session trigger is not sufficient and must not be used. The corrected function above protects both INSERT with status IN_PROGRESS and UPDATE entering IN_PROGRESS.

## 1. Complete protected-table inventory

All **21 mutable V18 business tables** must receive the generic BEFORE INSERT/UPDATE/DELETE write-barrier trigger:
1. `public.players`
2. `public.player_sport_profiles`
3. `public.venues`
4. `public.courts`
5. `public.sessions`
6. `public.session_participants`
7. `public.session_courts`
8. `public.matches`
9. `public.match_participants`
10. `public.player_ratings`
11. `public.rating_events`
12. `public.match_plans`
13. `public.match_plan_participants`
14. `public.rating_adjustments`
15. `public.session_finances`
16. `public.session_finance_shuttle_items`
17. `public.session_finance_participant_payments`
18. `public.session_audit_events`
19. `public.shuttle_catalog_presets`
20. `sports_private.player_push_subscriptions`
21. `sports_private.turn_calls`

Also protect `public.players_player_code_seq` separately: runtime USAGE/SELECT only; no UPDATE/ALTER/ownership. The complete migration version and mutation map is in `CR16B_STATE_MATRIX.md`.

V15/V16 audit trigger writes to `session_audit_events` are indirect writes in the source transaction. The barrier must cover both the source table and audit target. Cascading deletes must be tested for Finance, payment, audit, PushSubscription and TurnCall child rows.

Explicitly excluded from the business-table barrier: `flyway_schema_history` (migration-only), PostgreSQL system catalogs/views, and the Player code sequence (separate privilege model). Proposed `sports_ops.release_gate_state/audit` are control-plane objects with their own function-only privilege model. No mutable V18 business table is excluded.

## 2. Corrected Session admission trigger

Authoritative trigger behavior:

```sql
CREATE OR REPLACE FUNCTION sports_ops.guard_session_start()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, sports_ops, public, sports_private, pg_temp
AS $function$
DECLARE
    gate_mode VARCHAR(32);
    must_check_admission BOOLEAN := FALSE;
BEGIN
    IF TG_OP = 'INSERT' THEN
        must_check_admission := NEW.status = 'IN_PROGRESS';
    ELSIF TG_OP = 'UPDATE' THEN
        must_check_admission :=
            NEW.status = 'IN_PROGRESS'
            AND OLD.status IS DISTINCT FROM NEW.status;
    END IF;

    IF must_check_admission THEN
        PERFORM pg_catalog.pg_advisory_xact_lock_shared(16416, 2);

        SELECT state.mode
          INTO gate_mode
          FROM sports_ops.release_gate_state AS state
         WHERE state.singleton_key = 1;

        IF NOT FOUND OR gate_mode <> 'OPEN' THEN
            RAISE EXCEPTION USING
                ERRCODE = '55P03',
                MESSAGE = 'SPORTS_SESSION_START_BLOCKED_BY_RELEASE_GATE';
        END IF;
    END IF;

    RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_02_release_session_admission
BEFORE INSERT OR UPDATE OF status ON public.sessions
FOR EACH ROW
EXECUTE FUNCTION sports_ops.guard_session_start();
```

The function is SECURITY DEFINER and must be owned by a NOLOGIN gate-guard role. Fully qualify referenced objects in the final migration. The fixed search_path keeps pg_temp last; CREATE privileges on public/sports_private are revoked from PUBLIC and runtime roles.

The generic DML barrier trigger on `public.sessions` must be named `trg_01_release_write_barrier`, so PostgreSQL's alphabetical same-kind trigger order obtains the shared write lock before the Session admission trigger obtains its shared admission lock. Verify actual firing order in a PostgreSQL integration test. Apply the generic trigger to all 21 tables.

## 3. Generic write-barrier and TRUNCATE defense

Illustrative function contract:

```sql
CREATE OR REPLACE FUNCTION sports_ops.guard_business_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, sports_ops, public, sports_private, pg_temp
AS $function$
DECLARE
    gate_mode VARCHAR(32);
BEGIN
    PERFORM pg_catalog.pg_advisory_xact_lock_shared(16416, 1);

    SELECT state.mode
      INTO gate_mode
      FROM sports_ops.release_gate_state AS state
     WHERE state.singleton_key = 1;

    IF NOT FOUND OR gate_mode NOT IN ('OPEN', 'QUIESCE_REQUESTED') THEN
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

CREATE TRIGGER trg_01_release_write_barrier
BEFORE INSERT OR UPDATE OR DELETE ON public.sessions
FOR EACH ROW
EXECUTE FUNCTION sports_ops.guard_business_write();
```

Repeat the generic trigger for all 21 tables. The sample above shows one table only; it is not the complete attachment set.

Row triggers do not protect TRUNCATE. Revoke TRUNCATE from every runtime/job role and add a statement-level BEFORE TRUNCATE trigger on every business table that always raises a stable permission error. Runtime roles must also have no table ownership, no CREATE/ALTER/DROP/CREATE TRIGGER privileges, no membership in owner/migrator roles, and no ability to set `session_replication_role=replica`. DDL separation is the primary protection; the TRUNCATE trigger is defense in depth.

## 4. Role, function-owner and EXECUTE model

Design aliases (actual production roles are unknown):
- `sports_schema_owner` — NOLOGIN; owns V18 business schemas/tables.
- `sports_migrator` — LOGIN only in isolated migration job; may SET ROLE to schema owner; never present in app process.
- `sports_app_runtime`, `sports_job_runtime` — restricted LOGIN roles, no owner membership, no DDL/TRUNCATE/trigger-disable/role escalation/superuser/replication privileges.
- `sports_gate_owner` — NOLOGIN; owns gate state/audit and gate SECURITY DEFINER functions.
- `sports_audit_owner` — NOLOGIN; owns V15/V16 audit SECURITY DEFINER functions.
- `sports_release_coordinator` — restricted LOGIN; EXECUTE on reviewed state-transition functions only.

Mandatory privilege rules:
- Runtime/job roles have only explicit SELECT/INSERT/UPDATE/DELETE grants required by application paths. `session_audit_events` is SELECT-only for runtime; no direct INSERT/UPDATE/DELETE/TRUNCATE.
- Revoke TRUNCATE on all tables in public/sports_private from runtime/job roles.
- Revoke CREATE on database and application schemas; revoke PUBLIC schema/function/table defaults.
- Runtime/job roles are NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOBYPASSRLS; no membership path to owner/migrator/gate/audit roles.
- Runtime/job roles cannot ALTER/DROP tables, disable triggers, CREATE TRIGGER, SET ROLE to owner, or set session_replication_role.
- `sports_gate_owner` is not a login. `sports_audit_owner` is not a login. Security-definer functions have fixed search_path, schema-qualified objects, no dynamic SQL unless separately reviewed, and only the minimum object privileges.
- REVOKE EXECUTE FROM PUBLIC on trigger/transition functions. Grant trigger-function EXECUTE to the migration identity that creates the trigger; do not grant direct execution to app/job roles. Grant transition-function EXECUTE only to release coordinator.
- The V15/V16 audit functions must become SECURITY DEFINER owned by `sports_audit_owner`, with only SELECT on the required Match relation and INSERT on session_audit_events. No runtime direct audit write.

Current `application.yml` enables Flyway at app startup and uses the datasource credential hierarchy; actual Render DB username/role grants are UNKNOWN. A separate migration job/credential and disabling startup Flyway in runtime are prerequisites. Do not infer that production runs as postgres from the local fallback.

## 5. One-statement primary observation and anomaly result

The count and anomaly result must be one SQL statement and one READ COMMITTED snapshot. Representative shape:

```sql
WITH server_observation AS MATERIALIZED (
    SELECT pg_catalog.pg_is_in_recovery() AS is_replica,
           pg_catalog.statement_timestamp() AS observed_at,
           pg_catalog.current_database() AS database_name,
           pg_catalog.inet_server_addr()::text AS server_address,
           pg_catalog.inet_server_port() AS server_port
),
active_session_ids AS MATERIALIZED (
    SELECT s.id AS session_id
      FROM public.sessions s
     WHERE s.status = 'IN_PROGRESS'
    UNION
    SELECT m.session_id
      FROM public.matches m
     WHERE m.status = 'PLAYING'
    UNION
    SELECT p.session_id
      FROM public.session_participants p
     WHERE p.status = 'PLAYING'
    UNION
    SELECT c.session_id
      FROM public.session_courts c
     WHERE c.status = 'PLAYING'
),
reference_anomalies AS MATERIALIZED (
    SELECT 'sessions.venue_id'::text AS source
      FROM public.sessions s
      LEFT JOIN public.venues v ON v.id = s.venue_id
     WHERE v.id IS NULL

    UNION ALL
    SELECT 'session_participants.parent_or_player'
      FROM public.session_participants p
      LEFT JOIN public.sessions s ON s.id = p.session_id
      LEFT JOIN public.players pl ON pl.id = p.player_id
     WHERE s.id IS NULL OR pl.id IS NULL

    UNION ALL
    SELECT 'session_courts.parent_or_court'
      FROM public.session_courts sc
      LEFT JOIN public.sessions s ON s.id = sc.session_id
      LEFT JOIN public.courts c ON c.id = sc.court_id
     WHERE s.id IS NULL OR c.id IS NULL OR c.venue_id <> s.venue_id

    UNION ALL
    SELECT 'matches.parent_or_session_court'
      FROM public.matches m
      LEFT JOIN public.sessions s ON s.id = m.session_id
      LEFT JOIN public.session_courts sc
        ON sc.id = m.session_court_id AND sc.session_id = m.session_id
     WHERE s.id IS NULL OR sc.id IS NULL

    UNION ALL
    SELECT 'match_participants.cross_session'
      FROM public.match_participants mp
      LEFT JOIN public.matches m ON m.id = mp.match_id
      LEFT JOIN public.session_participants sp
        ON sp.id = mp.session_participant_id
     WHERE m.id IS NULL OR sp.id IS NULL OR sp.session_id <> m.session_id

    UNION ALL
    SELECT 'match_plans.cross_session'
      FROM public.match_plans mp
      LEFT JOIN public.sessions s ON s.id = mp.session_id
      LEFT JOIN public.session_courts sc
        ON sc.id = mp.session_court_id AND sc.session_id = mp.session_id
      LEFT JOIN public.matches m
        ON m.id = mp.started_match_id AND m.session_id = mp.session_id
     WHERE s.id IS NULL OR sc.id IS NULL
        OR (mp.started_match_id IS NOT NULL AND m.id IS NULL)

    UNION ALL
    SELECT 'match_plan_participants.cross_session'
      FROM public.match_plan_participants mpp
      LEFT JOIN public.match_plans mp
        ON mp.id = mpp.match_plan_id AND mp.session_id = mpp.session_id
      LEFT JOIN public.session_participants sp
        ON sp.id = mpp.session_participant_id AND sp.session_id = mpp.session_id
     WHERE mp.id IS NULL OR sp.id IS NULL

    UNION ALL
    SELECT 'courts.venue'
      FROM public.courts c
      LEFT JOIN public.venues v ON v.id = c.venue_id
     WHERE v.id IS NULL

    UNION ALL
    SELECT 'player_sport_profiles.player'
      FROM public.player_sport_profiles psp
      LEFT JOIN public.players p ON p.id = psp.player_id
     WHERE p.id IS NULL

    UNION ALL
    SELECT 'player_ratings.player'
      FROM public.player_ratings pr
      LEFT JOIN public.players p ON p.id = pr.player_id
     WHERE p.id IS NULL

    UNION ALL
    SELECT 'session_finances.parent'
      FROM public.session_finances f
      LEFT JOIN public.sessions s ON s.id = f.session_id
     WHERE s.id IS NULL

    UNION ALL
    SELECT 'finance_shuttle_items.parent'
      FROM public.session_finance_shuttle_items i
      LEFT JOIN public.session_finances f ON f.session_id = i.session_id
     WHERE f.session_id IS NULL

    UNION ALL
    SELECT 'finance_payments.cross_session'
      FROM public.session_finance_participant_payments p
      LEFT JOIN public.session_finances f ON f.session_id = p.session_id
      LEFT JOIN public.session_participants sp
        ON sp.id = p.session_participant_id AND sp.session_id = p.session_id
     WHERE f.session_id IS NULL OR sp.id IS NULL

    UNION ALL
    SELECT 'session_audit_events.parent'
      FROM public.session_audit_events a
      LEFT JOIN public.sessions s ON s.id = a.session_id
     WHERE s.id IS NULL

    UNION ALL
    SELECT 'turn_calls.cross_session'
      FROM sports_private.turn_calls tc
      LEFT JOIN public.sessions s ON s.id = tc.session_id
      LEFT JOIN public.matches m
        ON m.id = tc.match_id AND m.session_id = tc.session_id
      LEFT JOIN public.session_participants sp
        ON sp.id = tc.session_participant_id AND sp.session_id = tc.session_id
      LEFT JOIN public.players p
        ON p.id = tc.player_id AND p.id = sp.player_id
      LEFT JOIN public.session_courts sc
        ON sc.session_id = tc.session_id
      LEFT JOIN public.courts c
        ON c.id = tc.court_id AND c.id = sc.court_id
     WHERE s.id IS NULL OR m.id IS NULL OR sp.id IS NULL OR p.id IS NULL
        OR (tc.court_id IS NOT NULL AND c.id IS NULL)

    UNION ALL
    SELECT 'push_subscription.participant'
      FROM sports_private.player_push_subscriptions ps
      LEFT JOIN public.session_participants sp
        ON sp.id = ps.session_participant_id
     WHERE sp.id IS NULL

    UNION ALL
    SELECT 'rating_event.references'
      FROM public.rating_events re
      LEFT JOIN public.player_ratings pr ON pr.id = re.player_rating_id
      LEFT JOIN public.matches m ON m.id = re.match_id
     WHERE pr.id IS NULL OR m.id IS NULL
        OR NOT EXISTS (
            SELECT 1
              FROM public.match_participants mp
              JOIN public.session_participants sp
                ON sp.id = mp.session_participant_id
             WHERE mp.match_id = re.match_id
               AND sp.player_id = pr.player_id
        )

    UNION ALL
    SELECT 'rating_adjustment.parent'
      FROM public.rating_adjustments ra
      LEFT JOIN public.player_ratings pr ON pr.id = ra.player_rating_id
     WHERE pr.id IS NULL
),
active_count AS (
    SELECT COUNT(DISTINCT session_id)::bigint AS value
      FROM active_session_ids
),
anomaly_count AS (
    SELECT COUNT(*)::bigint AS value
      FROM reference_anomalies
)
SELECT
    CASE WHEN server.is_replica OR anomaly.value > 0
         THEN 'UNKNOWN' ELSE 'KNOWN' END AS observation_status,
    CASE WHEN server.is_replica OR anomaly.value > 0
         THEN NULL ELSE active.value END AS active_session_count,
    anomaly.value AS anomaly_count,
    server.observed_at,
    server.database_name,
    server.server_address,
    server.server_port,
    server.is_replica
FROM server_observation server
CROSS JOIN active_count active
CROSS JOIN anomaly_count anomaly;
```

This is a review query shape, not an executed query. Before implementation, validate every relation/column against the exact V18 schema and decide whether the rating-history cross-check is part of the critical gate query or a separate integrity preflight. Any query error is UNKNOWN. Team C CALLING/reservation state is not inferred from this V18 query; add it only after Team C schema acceptance. The parent IN_PROGRESS Session remains active during call-to-court.

## 6. Isolation, timeout and deadlock rules

- Coordinator transactions use READ COMMITTED. Count and anomaly CTEs are one statement/snapshot after locks are acquired.
- Do not use REPEATABLE READ for count-after-lock; snapshot may predate lock wait.
- Candidate lock keys: `(16416,2)` admission, `(16416,1)` write barrier. Repository source scan found no existing advisory-lock use in audited source/migrations; DB-wide collision review is NOT EXECUTED. Check pg_locks and all DB-connected services before reserving.
- Initial proposed `lock_timeout=5s` per acquisition, `statement_timeout=10s` for observation; write-barrier retry deadline 2 minutes; Session quiesce wait deadline 30 minutes (configurable; do not cancel business transactions).
- 55P03 lock timeout: rollback, re-read gate state/version and retry within deadline.
- 40P01 deadlock / 40001 serialization: entire transaction rolled back; retry idempotent gate transition in a new transaction at most three times with jitter; persistent failure => RECOVERY_REQUIRED.
- 57014 statement timeout, connection failure, failover or replica => UNKNOWN/NO-GO.
- Do not change PostgreSQL deadlock_timeout from runtime. Record the server value and use PostgreSQL deadlock detection.
- Only SQLSTATE 55P03 with message token SPORTS_RELEASE_GATE_CLOSED maps to HTTP 503. A lock_timeout with no token is not a maintenance response.

## 7. Runtime, migration and function privilege plan

Current role state is UNKNOWN. Proposed role aliases:
- `sports_schema_owner` NOLOGIN owns business tables/schema.
- `sports_migrator` LOGIN only in separate migration job, may SET ROLE to schema owner.
- `sports_app_runtime` and `sports_job_runtime` restricted DML roles.
- `sports_gate_owner` NOLOGIN owns gate state/audit and gate functions.
- `sports_audit_owner` NOLOGIN owns V15/V16 SECURITY DEFINER audit functions.
- `sports_release_coordinator` LOGIN gets EXECUTE on transition functions only.

Runtime/job roles must be NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOBYPASSRLS; no owner/migrator/gate role membership; no CREATE/ALTER/DROP/TRUNCATE/trigger-disable/replication-role/SET ROLE capability. Revoke TRUNCATE and CREATE on public/sports_private; add BEFORE TRUNCATE statement triggers for defense in depth. Runtime may SELECT session_audit_events but cannot directly mutate it.

SECURITY DEFINER functions:
- owner is NOLOGIN and not superuser;
- fixed search_path `pg_catalog, sports_ops, public, sports_private, pg_temp`, pg_temp last;
- fully schema-qualified objects, no untrusted dynamic SQL;
- REVOKE EXECUTE FROM PUBLIC;
- trigger-function EXECUTE granted to the migration identity that creates the trigger, not runtime/job roles;
- gate transition function EXECUTE granted only to release coordinator;
- V15/V16 audit functions owned by sports_audit_owner with only required SELECT/INSERT privileges.

Separate Flyway migration job/credential is mandatory. Disable `spring.flyway.enabled` in runtime once the isolated migration job exists. Current application.yml startup Flyway and shared datasource credential do not satisfy this separation.

## 8. Finance 503/idempotency design

Verified current source:
- GET /api/sessions/{sessionId}/finance is read-only.
- PUT /api/sessions/{sessionId}/finance is transactional save; parent Session FOR UPDATE; aggregate upsert; shuttle rows delete/reinsert; optional participant payment rows delete/reinsert using absolute amounts.
- POST /api/sessions/{sessionId}/finance/close is transactional; parent Session FOR UPDATE; `closed_at=COALESCE(closed_at, now)` or insert closed zero ledger.
- V15/V16 triggers write session_audit_events in the same transaction.
- Shuttle Catalog create/update separately writes shuttle_catalog_presets.

No current payment code uses an additive increment. Same PUT payload sets the same absolute amount; the composite payment PK prevents duplicate rows. Same close is idempotent. Audit rows may repeat if a committed request's response is lost; optional idempotency key is a future API contract, not a current fact.

After DRAINING:
- any mutation raises stable token SPORTS_RELEASE_GATE_CLOSED and the transaction rolls back completely;
- map that token to HTTP 503 and `Retry-After: 5` (initial proposal);
- do not map generic lock timeout 55P03 to 503;
- frontend keeps Finance form dirty, retains values, no false success and no automatic replay;
- after retry delay, refetch ledger and require explicit retry.

Current GlobalExceptionHandler lacks this 503 mapping; implementation is future work.

## 9. Render bypass closure — required before backend release

Current Render metadata confirms autoDeploy=yes on main, one instance and empty healthCheckPath. The app gate cannot stop provider deployment before app code starts.

Separate PM-approved operational change must:
1. set Render Auto-Deploy to Manual/Off (`autoDeploy=no` or provider equivalent);
2. restrict dashboard/manual deploy and deploy API credentials to release coordinator/authorized operators;
3. keep runtime/job credentials unable to deploy;
4. require gate engagement before triggering exact approved artifact;
5. verify provider-reported deployed SHA/digest before reopening.

Until closed and verified, backend production release remains NO-GO. No Render setting was changed.

## 10. Coordinator transition transaction ordering

### OPEN → QUIESCE_REQUESTED

```sql
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '10s';
SELECT pg_catalog.pg_advisory_xact_lock(16416, 2);
SELECT mode FROM sports_ops.release_gate_state
 WHERE singleton_key = 1 FOR UPDATE;
-- Require OPEN, validate release ID/class/SHA/digest/approval.
UPDATE sports_ops.release_gate_state
   SET mode = 'QUIESCE_REQUESTED',
       state_version = state_version + 1,
       updated_at = clock_timestamp()
 WHERE singleton_key = 1 AND mode = 'OPEN';
-- Require exactly one row; append audit in this transaction.
COMMIT;
```

After commit, poll the one-statement primary observation. Do not read count before the fence commits.

### QUIESCE_REQUESTED → DRAINING

```sql
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '10s';
SELECT pg_catalog.pg_advisory_xact_lock(16416, 1);
-- Execute the one-statement active-count + anomaly observation now.
-- Require primary, KNOWN, active_session_count = 0, anomaly_count = 0.
SELECT mode FROM sports_ops.release_gate_state
 WHERE singleton_key = 1 FOR UPDATE;
UPDATE sports_ops.release_gate_state
   SET mode = 'DRAINING',
       active_session_count = 0,
       active_state_anomaly_count = 0,
       active_state_observed_at = :observed_at,
       state_version = state_version + 1,
       updated_at = clock_timestamp()
 WHERE singleton_key = 1 AND mode = 'QUIESCE_REQUESTED';
-- Require exactly one row; append audit in this transaction.
COMMIT;
```

The exclusive write lock waits for every in-flight business transaction. New DML blocks until commit, then obtains the shared lock, sees DRAINING and is rejected. If the final observation is >0/UNKNOWN/anomalous, ROLLBACK, release lock and remain QUIESCE_REQUESTED/NO-GO.

### Emergency known-active transition

Emergency still takes the admission fence and write-barrier exclusive lock. It may proceed with a known count >0 and anomaly=0 only after two distinct approvers, incident, exact SHA/digest and audit are recorded. After exclusive barrier acquisition, mode becomes EMERGENCY_DEPLOYING and new business writes are rejected; active Sessions remain persisted at last committed state. Unknown state remains NO-GO.



## 11. Explicit TRUNCATE and role privilege DDL examples

The primary defense is role separation and privilege revocation. The statement trigger is defense in depth because TRUNCATE does not fire row-level INSERT/UPDATE/DELETE triggers.

```sql
CREATE OR REPLACE FUNCTION sports_ops.reject_business_truncate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, sports_ops, public, sports_private, pg_temp
AS $function$
BEGIN
    RAISE EXCEPTION USING
        ERRCODE = '42501',
        MESSAGE = 'SPORTS_RELEASE_GATE_TRUNCATE_FORBIDDEN';
END;
$function$;

-- Repeat for every one of the 21 protected V18 business tables.
CREATE TRIGGER trg_00_release_no_truncate
BEFORE TRUNCATE ON public.sessions
FOR EACH STATEMENT
EXECUTE FUNCTION sports_ops.reject_business_truncate();

-- Role/privilege examples; actual role names must be mapped, not assumed.
REVOKE CREATE ON SCHEMA public, sports_private FROM PUBLIC;
REVOKE CREATE ON SCHEMA public, sports_private
    FROM sports_app_runtime, sports_job_runtime;

REVOKE TRUNCATE, TRIGGER, REFERENCES
    ON ALL TABLES IN SCHEMA public, sports_private
    FROM sports_app_runtime, sports_job_runtime;

REVOKE ALL ON public.session_audit_events
    FROM sports_app_runtime, sports_job_runtime;
GRANT SELECT ON public.session_audit_events
    TO sports_app_runtime, sports_job_runtime;

REVOKE ALL ON FUNCTION sports_ops.guard_business_write() FROM PUBLIC;
REVOKE ALL ON FUNCTION sports_ops.guard_session_start() FROM PUBLIC;
REVOKE ALL ON FUNCTION sports_ops.reject_business_truncate() FROM PUBLIC;

-- EXECUTE for trigger creation belongs to the migration/owner identity,
-- not to application runtime or background-job roles.
GRANT EXECUTE ON FUNCTION sports_ops.guard_business_write()
    TO sports_migrator;
GRANT EXECUTE ON FUNCTION sports_ops.guard_session_start()
    TO sports_migrator;
GRANT EXECUTE ON FUNCTION sports_ops.reject_business_truncate()
    TO sports_migrator;

ALTER ROLE sports_app_runtime
    NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
ALTER ROLE sports_job_runtime
    NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
```

This is illustrative review-only SQL. Before use:
- Verify the roles exist and map them to actual Render/CI identities.
- Remove any existing role memberships that permit SET ROLE to owners/migrator.
- Revoke table ownership from runtime/job roles.
- Revoke sequence UPDATE/ALTER; grant only required USAGE/SELECT on `players_player_code_seq`.
- Revoke runtime access to `flyway_schema_history`; migration identity only.
- Verify no runtime/job role has database CREATE, schema CREATE, TRUNCATE, TRIGGER, REFERENCES, table ownership, CREATEROLE, REPLICATION, SUPERUSER or permission to set `session_replication_role`.
- Revoke PUBLIC EXECUTE on V15/V16 audit functions and transfer ownership to a NOLOGIN audit role. Grant that owner only SELECT on the Match lookup relation and INSERT on session_audit_events. Keep runtime direct DML on session_audit_events revoked.
- Trigger functions are bound to table triggers; runtime DML invokes the bound trigger but must not receive direct EXECUTE permission. The role that creates the trigger needs EXECUTE at CREATE TRIGGER time.
- A separate migration job must use the migrator credential. Current app-startup Flyway configuration is not a compliant role split.

## 12. Complete FK anomaly coverage

The one-statement observation in section 5 must additionally check all remaining V1–V18 foreign-key parents that can affect the Session graph:
- `player_sport_profiles.player_id → players.id`;
- `courts.venue_id → venues.id`;
- `player_ratings.player_id → players.id`;
- `rating_adjustments.player_rating_id → player_ratings.id`;
- `rating_events.player_rating_id → player_ratings.id` and `match_id → matches.id`;
- `session_finance_shuttle_items.session_id → session_finances.session_id`;
- `session_finance_participant_payments` must match both Finance session and Participant session;
- `sports_private.player_push_subscriptions.session_participant_id → session_participants.id`;
- every TurnCall FK and its cross-Session/player/court consistency;
- all Match/MatchPlan composite relationships.

Although PostgreSQL FKs should prevent these orphans in normal operation, the gate must fail closed if constraints were disabled, data was imported incorrectly, or a privileged operator created inconsistent state. A single anomaly anywhere in the audited Session dependency graph returns UNKNOWN; do not publish a partial count as zero.



## 13. Gate audit TRUNCATE and transition-function boundary

The earlier append-only row trigger covers UPDATE/DELETE but not TRUNCATE. The future migration must also add a statement-level TRUNCATE rejection trigger and revoke TRUNCATE from all application, job and coordinator roles:

```sql
CREATE TRIGGER trg_release_gate_audit_no_truncate
BEFORE TRUNCATE ON sports_ops.release_gate_audit
FOR EACH STATEMENT
EXECUTE FUNCTION sports_ops.reject_release_audit_mutation();

REVOKE TRUNCATE ON sports_ops.release_gate_audit
    FROM PUBLIC, sports_app_runtime, sports_job_runtime,
         sports_release_coordinator;
```

Gate state is not directly writable by the release coordinator. The coordinator receives EXECUTE only on narrowly scoped SECURITY DEFINER transition functions owned by `sports_gate_owner` NOLOGIN. Those functions:
- lock the singleton row FOR UPDATE;
- validate legal previous→next mode and release_id/state_version;
- validate required SHA/digest/incident/approver fields;
- append the matching audit event in the same transaction;
- increment state_version;
- return the committed gate version/mode.

Revoke direct INSERT/UPDATE/DELETE/TRUNCATE on gate state and audit from app runtime, job runtime and release coordinator. The coordinator must not be a member of the gate-owner role. The audit owner/transition function is the only normal append path; audit UPDATE/DELETE/TRUNCATE remains denied. Migration ownership is the only schema-maintenance path and must be held outside runtime.

