-- TEST-ONLY DDL proposal. This file is outside Flyway locations and is never auto-applied.
-- PM approval is required before translating this into a versioned Flyway migration.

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
        CHECK (generation >= 1),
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
                AND claim_expires_at > claimed_at AND delivered_at IS NULL AND failed_at IS NULL)
            OR
            (status = 'DELIVERED'
                AND claim_token IS NOT NULL AND claimed_at IS NOT NULL
                AND delivered_at IS NOT NULL AND failed_at IS NULL)
            OR
            (status = 'FAILED'
                AND claim_token IS NOT NULL AND claimed_at IS NOT NULL
                AND failed_at IS NOT NULL AND delivered_at IS NULL)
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

CREATE TABLE sports_private.match_call_reservations (
    match_id UUID PRIMARY KEY,
    session_id UUID NOT NULL,
    session_court_id UUID NOT NULL,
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
        FOREIGN KEY (session_court_id, session_id)
        REFERENCES public.session_courts (id, session_id)
        ON DELETE RESTRICT,
    CONSTRAINT chk_match_call_reservations_release
        CHECK (
            (released_at IS NULL AND release_reason IS NULL)
            OR
            (released_at >= reserved_at
                AND release_reason IN ('STARTED', 'CANCELLED', 'COMPLETED'))
        )
);

CREATE UNIQUE INDEX uk_match_call_reservations_active_court
    ON sports_private.match_call_reservations (session_court_id)
    WHERE released_at IS NULL;

CREATE TABLE sports_private.match_call_reservation_participants (
    match_id UUID NOT NULL,
    session_id UUID NOT NULL,
    session_participant_id UUID NOT NULL,
    reserved_at TIMESTAMPTZ NOT NULL,
    released_at TIMESTAMPTZ,
    release_reason VARCHAR(16),
    CONSTRAINT pk_match_call_reservation_participants
        PRIMARY KEY (match_id, session_participant_id),
    CONSTRAINT fk_match_call_reservation_participants_parent
        FOREIGN KEY (match_id, session_id)
        REFERENCES sports_private.match_call_reservations (match_id, session_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_match_call_reservation_participants_match_member
        FOREIGN KEY (match_id, session_participant_id)
        REFERENCES public.match_participants (match_id, session_participant_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_match_call_reservation_participants_session_member
        FOREIGN KEY (session_participant_id, session_id)
        REFERENCES public.session_participants (id, session_id)
        ON DELETE RESTRICT,
    CONSTRAINT chk_match_call_reservation_participants_release
        CHECK (
            (released_at IS NULL AND release_reason IS NULL)
            OR
            (released_at >= reserved_at
                AND release_reason IN ('REPLACED', 'STARTED', 'CANCELLED', 'COMPLETED'))
        )
);

CREATE UNIQUE INDEX uk_match_call_reservations_active_participant
    ON sports_private.match_call_reservation_participants (session_participant_id)
    WHERE released_at IS NULL;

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
