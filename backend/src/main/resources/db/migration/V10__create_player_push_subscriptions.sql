-- Only the backend accesses this schema through PostgreSQL.
CREATE SCHEMA sports_private;
REVOKE ALL ON SCHEMA sports_private FROM PUBLIC;

CREATE TABLE sports_private.player_push_subscriptions (
    id UUID PRIMARY KEY,
    session_participant_id UUID NOT NULL,
    endpoint TEXT NOT NULL,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT fk_player_push_subscriptions_participant
        FOREIGN KEY (session_participant_id) REFERENCES session_participants (id)
        ON DELETE CASCADE,
    CONSTRAINT uk_player_push_subscriptions_endpoint UNIQUE (endpoint),
    CONSTRAINT chk_player_push_subscriptions_endpoint
        CHECK (btrim(endpoint) <> '' AND octet_length(endpoint) <= 2048),
    CONSTRAINT chk_player_push_subscriptions_keys
        CHECK (btrim(p256dh) <> '' AND btrim(auth) <> '')
);

CREATE INDEX idx_player_push_subscriptions_participant
    ON sports_private.player_push_subscriptions (session_participant_id);
