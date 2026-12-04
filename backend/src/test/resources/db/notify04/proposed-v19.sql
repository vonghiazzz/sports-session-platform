-- TEST-ONLY DDL proposal. This file is outside Flyway locations and is never auto-applied.
-- PM approval is required before translating this into a versioned Flyway migration.

-- Cutover must occur while writers are fenced. Reject any active pre-start
-- calls rather than misclassifying them as legacy and losing their reminders.
DO $notify04_cutover$
BEGIN
    IF EXISTS (
        SELECT 1 FROM sports_private.turn_calls tc
        JOIN public.matches m ON m.id=tc.match_id
        WHERE m.status='CREATED' AND tc.cancelled_at IS NULL
    ) THEN
        RAISE EXCEPTION 'NOTIFY04 cutover blocked: active CALLING TurnCalls';
    END IF;
END;
$notify04_cutover$;

ALTER TABLE public.matches
    ADD CONSTRAINT uk_matches_call_reservation_identity
    UNIQUE (id, session_id, session_court_id);

ALTER TABLE sports_private.turn_calls
    ADD CONSTRAINT uk_turn_calls_ack_identity
    UNIQUE (id, match_id, session_id, session_participant_id);

UPDATE sports_private.turn_calls
SET acknowledged_at = arrived_at
WHERE arrived_at IS NOT NULL
  AND acknowledged_at IS NULL;

ALTER TABLE sports_private.turn_calls
    ADD CONSTRAINT chk_turn_calls_arrived_acknowledged
    CHECK (arrived_at IS NULL OR acknowledged_at IS NOT NULL);

CREATE TABLE sports_private.turn_call_notification_generations (
    turn_call_id UUID NOT NULL,
    generation INTEGER NOT NULL,
    reason VARCHAR(24) NOT NULL,
    actor_type VARCHAR(16) NOT NULL,
    actor_ref UUID,
    idempotency_key UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT pk_turn_call_notification_generations
        PRIMARY KEY (turn_call_id, generation),
    CONSTRAINT fk_turn_call_notification_generations_call
        FOREIGN KEY (turn_call_id)
        REFERENCES sports_private.turn_calls (id)
        ON DELETE RESTRICT,
    CONSTRAINT uk_turn_call_notification_generation_idempotency
        UNIQUE (turn_call_id, idempotency_key),
    CONSTRAINT chk_turn_call_notification_generation_number
        CHECK (generation = 1),
    CONSTRAINT chk_turn_call_notification_generation_reason
        CHECK (reason IN ('INITIAL_CALL', 'LEGACY_CUTOVER')),
    CONSTRAINT chk_turn_call_notification_generation_actor
        CHECK (actor_type = 'SYSTEM' AND actor_ref IS NULL)
);

CREATE TABLE sports_private.turn_call_notification_attempts (
    turn_call_id UUID NOT NULL,
    generation INTEGER NOT NULL,
    attempt_number SMALLINT NOT NULL,
    scheduled_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    claim_token UUID,
    claimed_at TIMESTAMPTZ,
    claim_expires_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    failed_at TIMESTAMPTZ,
    failure_code VARCHAR(64),
    CONSTRAINT pk_turn_call_notification_attempts
        PRIMARY KEY (turn_call_id, generation, attempt_number),
    CONSTRAINT fk_turn_call_notification_attempts_generation
        FOREIGN KEY (turn_call_id, generation)
        REFERENCES sports_private.turn_call_notification_generations
            (turn_call_id, generation)
        ON DELETE RESTRICT,
    CONSTRAINT chk_turn_call_notification_attempt_number
        CHECK (attempt_number BETWEEN 1 AND 3),
    CONSTRAINT chk_turn_call_notification_attempt_status
        CHECK (status IN ('PENDING', 'CLAIMED', 'DELIVERED', 'FAILED', 'SUPPRESSED', 'LEGACY')),
    CONSTRAINT chk_turn_call_notification_attempt_claim
        CHECK (
            (status = 'PENDING'
                AND claim_token IS NULL AND claimed_at IS NULL
                AND claim_expires_at IS NULL AND delivered_at IS NULL AND failed_at IS NULL)
            OR
            (status = 'CLAIMED'
                AND claim_token IS NOT NULL AND claimed_at IS NOT NULL
                AND claim_expires_at IS NOT NULL AND claim_expires_at > claimed_at AND delivered_at IS NULL AND failed_at IS NULL)
            OR
            (status = 'DELIVERED'
                AND claim_token IS NOT NULL AND claimed_at IS NOT NULL
                AND claim_expires_at IS NOT NULL AND claim_expires_at > claimed_at
                AND delivered_at IS NOT NULL AND delivered_at >= claimed_at AND failed_at IS NULL)
            OR
            (status = 'FAILED'
                AND claim_token IS NOT NULL AND claimed_at IS NOT NULL
                AND claim_expires_at IS NOT NULL AND claim_expires_at > claimed_at
                AND failed_at IS NOT NULL AND failed_at >= claimed_at AND delivered_at IS NULL)
            OR
            (status IN ('SUPPRESSED', 'LEGACY')
                AND delivered_at IS NULL AND failed_at IS NULL)
        )
);

CREATE INDEX idx_turn_call_notification_attempts_due
    ON sports_private.turn_call_notification_attempts
        (scheduled_at, turn_call_id, generation, attempt_number)
    WHERE status = 'PENDING';

CREATE INDEX idx_turn_call_notification_attempts_claim_lease
    ON sports_private.turn_call_notification_attempts
        (claim_expires_at, turn_call_id, generation, attempt_number)
    WHERE status = 'CLAIMED';

CREATE TABLE sports_private.turn_call_acknowledgements (
    id UUID PRIMARY KEY,
    turn_call_id UUID NOT NULL,
    match_id UUID NOT NULL,
    session_id UUID NOT NULL,
    session_participant_id UUID NOT NULL,
    actor_type VARCHAR(16) NOT NULL,
    actor_ref UUID NOT NULL,
    action VARCHAR(16) NOT NULL,
    idempotency_key UUID NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT fk_turn_call_acknowledgements_call_scope
        FOREIGN KEY (turn_call_id, match_id, session_id, session_participant_id)
        REFERENCES sports_private.turn_calls
            (id, match_id, session_id, session_participant_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_turn_call_acknowledgements_player_actor
        FOREIGN KEY (actor_ref, session_id)
        REFERENCES public.session_participants (id, session_id)
        ON DELETE RESTRICT,
    CONSTRAINT uk_turn_call_acknowledgements_idempotency
        UNIQUE (turn_call_id, idempotency_key),
    CONSTRAINT chk_turn_call_acknowledgements_player_actor
        CHECK (
            actor_type = 'PLAYER'
            AND actor_ref = session_participant_id
        ),
    CONSTRAINT chk_turn_call_acknowledgements_action
        CHECK (action IN ('ACKNOWLEDGED', 'ARRIVED'))
);

CREATE INDEX idx_turn_call_acknowledgements_match_time
    ON sports_private.turn_call_acknowledgements (match_id, occurred_at, id);

CREATE OR REPLACE FUNCTION sports_private.reject_turn_call_acknowledgement_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'turn_call_acknowledgements is append-only';
END;
$$;

CREATE TRIGGER trg_turn_call_acknowledgements_append_only
BEFORE UPDATE OR DELETE ON sports_private.turn_call_acknowledgements
FOR EACH ROW
EXECUTE FUNCTION sports_private.reject_turn_call_acknowledgement_mutation();

-- Different tuples from the existing V5 (id, session_id) keys.
ALTER TABLE public.session_courts
    ADD CONSTRAINT uk_session_courts_physical_scope UNIQUE (id, session_id, court_id);
ALTER TABLE public.session_participants
    ADD CONSTRAINT uk_session_participants_physical_scope UNIQUE (id, session_id, player_id);

CREATE TABLE sports_private.match_call_reservations (
    match_id UUID PRIMARY KEY,
    session_id UUID NOT NULL,
    session_court_id UUID NOT NULL,
    court_id UUID NOT NULL,
    reserved_at TIMESTAMPTZ NOT NULL,
    released_at TIMESTAMPTZ,
    release_reason VARCHAR(16),
    CONSTRAINT uk_match_call_reservations_match_session
        UNIQUE (match_id, session_id),
    CONSTRAINT fk_match_call_reservations_match
        FOREIGN KEY (match_id, session_id, session_court_id)
        REFERENCES public.matches (id, session_id, session_court_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_match_call_reservations_session_court
        FOREIGN KEY (session_court_id, session_id, court_id)
        REFERENCES public.session_courts (id, session_id, court_id)
        ON DELETE RESTRICT,
    CONSTRAINT chk_match_call_reservations_release
        CHECK (
            (released_at IS NULL AND release_reason IS NULL)
            OR
            (released_at IS NOT NULL AND release_reason IS NOT NULL
                AND released_at >= reserved_at
                AND release_reason IN ('STARTED', 'CANCELLED', 'COMPLETED'))
        )
);

CREATE UNIQUE INDEX uk_match_call_reservations_active_court
    ON sports_private.match_call_reservations (court_id)
    WHERE released_at IS NULL;

CREATE TABLE sports_private.match_call_reservation_participants (
    reservation_id UUID PRIMARY KEY,
    match_id UUID NOT NULL,
    session_id UUID NOT NULL,
    session_participant_id UUID NOT NULL,
    player_id UUID NOT NULL,
    reserved_at TIMESTAMPTZ NOT NULL,
    released_at TIMESTAMPTZ,
    release_reason VARCHAR(16),
    CONSTRAINT fk_match_call_reservation_participants_parent
        FOREIGN KEY (match_id, session_id)
        REFERENCES sports_private.match_call_reservations (match_id, session_id)
        ON DELETE RESTRICT,
    -- Retain historical reservations independently of mutable MatchParticipant rows.
    CONSTRAINT fk_match_call_reservation_participants_session_member
        FOREIGN KEY (session_participant_id, session_id, player_id)
        REFERENCES public.session_participants (id, session_id, player_id)
        ON DELETE RESTRICT,
    CONSTRAINT chk_match_call_reservation_participants_release
        CHECK (
            (released_at IS NULL AND release_reason IS NULL)
            OR
            (released_at IS NOT NULL AND release_reason IS NOT NULL
                AND released_at >= reserved_at
                AND release_reason IN ('REPLACED', 'STARTED', 'CANCELLED', 'COMPLETED'))
        )
);

CREATE UNIQUE INDEX uk_match_call_reservations_active_participant
    ON sports_private.match_call_reservation_participants (player_id)
    WHERE released_at IS NULL;

-- Permit new call identities on re-entry without erasing history.
ALTER TABLE sports_private.turn_calls DROP CONSTRAINT uk_turn_calls_match_participant;
CREATE UNIQUE INDEX uk_turn_calls_active_match_participant
    ON sports_private.turn_calls (match_id, session_participant_id)
    WHERE cancelled_at IS NULL;

CREATE TRIGGER trg_turn_call_acknowledgements_no_truncate
BEFORE TRUNCATE ON sports_private.turn_call_acknowledgements
FOR EACH STATEMENT
EXECUTE FUNCTION sports_private.reject_turn_call_acknowledgement_mutation();
REVOKE UPDATE, DELETE, TRUNCATE ON sports_private.turn_call_acknowledgements FROM PUBLIC;

-- Deferred invariant; all future runtime writers must lock the parent.
CREATE FUNCTION sports_private.check_call_reservation_membership()
RETURNS TRIGGER LANGUAGE plpgsql AS $notify04$
DECLARE
    target UUID;
    is_active BOOLEAN;
    active_count INTEGER;
    parent_released_at TIMESTAMPTZ;
    parent_reason VARCHAR(16);
BEGIN
    IF TG_OP = 'DELETE' THEN target := OLD.match_id;
    ELSE target := NEW.match_id;
    END IF;
    SELECT released_at IS NULL, released_at, release_reason
      INTO is_active, parent_released_at, parent_reason
      FROM sports_private.match_call_reservations WHERE match_id = target;
    IF NOT FOUND THEN RETURN NULL; END IF;
    SELECT count(*) INTO active_count
      FROM sports_private.match_call_reservation_participants
      WHERE match_id = target AND released_at IS NULL;
    IF is_active THEN
        IF active_count <> 4 OR
            (SELECT count(*) FROM public.match_participants WHERE match_id = target) <> 4 OR
            EXISTS (
              SELECT session_participant_id
              FROM sports_private.match_call_reservation_participants
              WHERE match_id = target AND released_at IS NULL
              EXCEPT
              SELECT session_participant_id FROM public.match_participants WHERE match_id = target
            ) THEN
            RAISE EXCEPTION 'active reservation requires exactly four current Match participants';
        END IF;
        IF EXISTS (SELECT 1 FROM sports_private.match_call_reservation_participants
            WHERE match_id=target AND released_at IS NOT NULL AND release_reason<>'REPLACED') THEN
            RAISE EXCEPTION 'active reservation may only contain historical REPLACED releases';
        END IF;
    ELSE
        IF active_count <> 0 THEN
            RAISE EXCEPTION 'released reservation cannot retain active children';
        END IF;
        IF (SELECT count(*) FROM sports_private.match_call_reservation_participants
            WHERE match_id=target AND release_reason=parent_reason AND released_at=parent_released_at) <> 4
            OR EXISTS (SELECT 1 FROM sports_private.match_call_reservation_participants
                WHERE match_id=target AND (
                    released_at>parent_released_at OR
                    (release_reason<>'REPLACED' AND
                      (release_reason IS DISTINCT FROM parent_reason OR released_at IS DISTINCT FROM parent_released_at))
                )) THEN
            RAISE EXCEPTION 'terminal reservation release must match four current children';
        END IF;
    END IF;
    RETURN NULL;
END;
$notify04$;
CREATE CONSTRAINT TRIGGER trg_call_reservation_parent_cardinality
AFTER INSERT OR UPDATE OR DELETE ON sports_private.match_call_reservations
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION sports_private.check_call_reservation_membership();
CREATE CONSTRAINT TRIGGER trg_call_reservation_child_cardinality
AFTER INSERT OR UPDATE OR DELETE ON sports_private.match_call_reservation_participants
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION sports_private.check_call_reservation_membership();
CREATE CONSTRAINT TRIGGER trg_call_reservation_current_composition
AFTER INSERT OR UPDATE OR DELETE ON public.match_participants
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION sports_private.check_call_reservation_membership();

-- Review-only durable ledger: never recycle a consumed slot or move its identity.
CREATE FUNCTION sports_private.reject_call_attempt_replay()
RETURNS TRIGGER LANGUAGE plpgsql AS $attempt_guard$
BEGIN
    IF TG_OP <> 'UPDATE' THEN
        RAISE EXCEPTION 'notification attempt history cannot be removed';
    END IF;
    IF ROW(NEW.turn_call_id, NEW.generation, NEW.attempt_number, NEW.scheduled_at)
        IS DISTINCT FROM ROW(OLD.turn_call_id, OLD.generation, OLD.attempt_number, OLD.scheduled_at) THEN
        RAISE EXCEPTION 'notification attempt identity is immutable';
    END IF;
    IF NOT (
        (OLD.status = 'PENDING' AND NEW.status IN ('CLAIMED', 'SUPPRESSED'))
        OR (OLD.status = 'CLAIMED' AND NEW.status IN ('DELIVERED', 'FAILED', 'SUPPRESSED')
            AND ROW(NEW.claim_token, NEW.claimed_at, NEW.claim_expires_at)
                IS NOT DISTINCT FROM ROW(OLD.claim_token, OLD.claimed_at, OLD.claim_expires_at))
    ) THEN
        RAISE EXCEPTION 'notification attempt cannot be replayed';
    END IF;
    RETURN NEW;
END;
$attempt_guard$;
CREATE TRIGGER trg_call_attempt_no_replay
BEFORE UPDATE OR DELETE ON sports_private.turn_call_notification_attempts
FOR EACH ROW EXECUTE FUNCTION sports_private.reject_call_attempt_replay();
CREATE TRIGGER trg_call_attempt_no_truncate
BEFORE TRUNCATE ON sports_private.turn_call_notification_attempts
FOR EACH STATEMENT EXECUTE FUNCTION sports_private.reject_call_attempt_replay();

-- Prevent moving a reservation or generation to another parent. Child writes
-- serialize on the reservation row even outside the Java service.
CREATE FUNCTION sports_private.guard_reservation_identity()
RETURNS TRIGGER LANGUAGE plpgsql AS $reservation_guard$
BEGIN
    IF TG_OP IN ('DELETE', 'TRUNCATE') THEN
        RAISE EXCEPTION 'reservation history cannot be deleted';
    END IF;
    IF TG_TABLE_NAME = 'match_call_reservation_participants' THEN
        PERFORM 1 FROM sports_private.match_call_reservations
            WHERE match_id=NEW.match_id FOR UPDATE;
        IF TG_OP = 'UPDATE' AND
           ROW(NEW.reservation_id,NEW.match_id,NEW.session_id,NEW.session_participant_id,NEW.player_id,NEW.reserved_at)
           IS DISTINCT FROM ROW(OLD.reservation_id,OLD.match_id,OLD.session_id,OLD.session_participant_id,OLD.player_id,OLD.reserved_at) THEN
            RAISE EXCEPTION 'reservation child identity is immutable';
        END IF;
    ELSE
        IF TG_OP = 'UPDATE' AND
           ROW(NEW.match_id,NEW.session_id,NEW.session_court_id,NEW.court_id,NEW.reserved_at)
           IS DISTINCT FROM ROW(OLD.match_id,OLD.session_id,OLD.session_court_id,OLD.court_id,OLD.reserved_at) THEN
            RAISE EXCEPTION 'reservation identity is immutable';
        END IF;
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.released_at IS NOT NULL THEN
        RAISE EXCEPTION 'released reservation is immutable';
    END IF;
    RETURN NEW;
END;
$reservation_guard$;
CREATE TRIGGER trg_reservation_identity
BEFORE UPDATE OR DELETE ON sports_private.match_call_reservations
FOR EACH ROW EXECUTE FUNCTION sports_private.guard_reservation_identity();
CREATE TRIGGER trg_reservation_child_identity
BEFORE INSERT OR UPDATE OR DELETE ON sports_private.match_call_reservation_participants
FOR EACH ROW EXECUTE FUNCTION sports_private.guard_reservation_identity();

CREATE TRIGGER trg_reservation_no_truncate
BEFORE TRUNCATE ON sports_private.match_call_reservations
FOR EACH STATEMENT EXECUTE FUNCTION sports_private.guard_reservation_identity();
CREATE TRIGGER trg_reservation_child_no_truncate
BEFORE TRUNCATE ON sports_private.match_call_reservation_participants
FOR EACH STATEMENT EXECUTE FUNCTION sports_private.guard_reservation_identity();

CREATE FUNCTION sports_private.reject_generation_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $generation_guard$
BEGIN
    RAISE EXCEPTION 'notification generation is append-only';
END;
$generation_guard$;
CREATE TRIGGER trg_generation_immutable
BEFORE UPDATE OR DELETE ON sports_private.turn_call_notification_generations
FOR EACH ROW EXECUTE FUNCTION sports_private.reject_generation_mutation();
CREATE TRIGGER trg_generation_no_truncate
BEFORE TRUNCATE ON sports_private.turn_call_notification_generations
FOR EACH STATEMENT EXECUTE FUNCTION sports_private.reject_generation_mutation();

-- MatchParticipant membership may change, but moving the row to another Match
-- would bypass OLD-parent validation. Reject that identity move.
CREATE FUNCTION sports_private.guard_match_participant_parent()
RETURNS TRIGGER LANGUAGE plpgsql AS $member_guard$
DECLARE
    target UUID;
BEGIN
    IF TG_OP = 'UPDATE' AND NEW.match_id IS DISTINCT FROM OLD.match_id THEN
        RAISE EXCEPTION 'MatchParticipant parent is immutable';
    END IF;
    IF TG_OP = 'DELETE' THEN target := OLD.match_id;
    ELSE target := NEW.match_id;
    END IF;
    PERFORM 1 FROM public.matches WHERE id=target FOR UPDATE;
    PERFORM 1 FROM sports_private.match_call_reservations WHERE match_id=target FOR UPDATE;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$member_guard$;
CREATE TRIGGER trg_match_participant_parent_immutable
BEFORE INSERT OR UPDATE OR DELETE ON public.match_participants
FOR EACH ROW EXECUTE FUNCTION sports_private.guard_match_participant_parent();

-- Each generation must own the three fixed attempt slots at transaction commit.
CREATE FUNCTION sports_private.check_call_attempt_slots()
RETURNS TRIGGER LANGUAGE plpgsql AS $notify04$
DECLARE
    cid UUID;
    gen INTEGER;
    base_time TIMESTAMPTZ;
BEGIN
    IF TG_OP = 'DELETE' THEN
        cid := OLD.turn_call_id; gen := OLD.generation;
    ELSE
        cid := NEW.turn_call_id; gen := NEW.generation;
    END IF;
    SELECT created_at INTO base_time FROM sports_private.turn_call_notification_generations
        WHERE turn_call_id = cid AND generation = gen;
    IF NOT FOUND THEN RETURN NULL; END IF;
    IF (SELECT count(*) FROM sports_private.turn_call_notification_attempts
        WHERE turn_call_id = cid AND generation = gen
        AND scheduled_at = base_time + ((attempt_number - 1) * INTERVAL '10 seconds')) <> 3 THEN
        RAISE EXCEPTION 'generation requires exactly three scheduled attempt slots';
    END IF;
    RETURN NULL;
END;
$notify04$;
CREATE CONSTRAINT TRIGGER trg_call_generation_slots
AFTER INSERT OR UPDATE ON sports_private.turn_call_notification_generations
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION sports_private.check_call_attempt_slots();
CREATE CONSTRAINT TRIGGER trg_call_attempt_slots
AFTER INSERT OR UPDATE OR DELETE ON sports_private.turn_call_notification_attempts
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION sports_private.check_call_attempt_slots();

-- Existing TurnCalls are legacy post-PLAYING calls. Backfill their history as
-- LEGACY and never replay them as new notifications.
INSERT INTO sports_private.turn_call_notification_generations
    (turn_call_id, generation, reason, actor_type, actor_ref, idempotency_key, created_at)
SELECT id, 1, 'LEGACY_CUTOVER', 'SYSTEM', NULL, gen_random_uuid(), created_at
FROM sports_private.turn_calls
ON CONFLICT (turn_call_id, generation) DO NOTHING;

INSERT INTO sports_private.turn_call_notification_attempts
    (turn_call_id, generation, attempt_number, scheduled_at, status)
SELECT tc.id, 1, attempt_no,
       tc.created_at + ((attempt_no - 1) * INTERVAL '10 seconds'),
       'LEGACY'
FROM sports_private.turn_calls tc
CROSS JOIN generate_series(1, 3) AS attempt_no
ON CONFLICT (turn_call_id, generation, attempt_number) DO NOTHING;

-- Legacy scheduler must not replay existing calls after cutover.
UPDATE sports_private.turn_calls SET next_reminder_at = NULL WHERE next_reminder_at IS NOT NULL;
