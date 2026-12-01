CREATE TABLE sports_private.turn_calls (
    id UUID PRIMARY KEY,
    match_id UUID NOT NULL,
    session_id UUID NOT NULL,
    session_participant_id UUID NOT NULL,
    player_id UUID NOT NULL,
    court_id UUID,
    created_at TIMESTAMPTZ NOT NULL,
    acknowledged_at TIMESTAMPTZ,
    arrived_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    next_reminder_at TIMESTAMPTZ,
    reminder_count INTEGER NOT NULL DEFAULT 0,
    last_reminder_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT fk_turn_calls_match FOREIGN KEY (match_id) REFERENCES matches (id) ON DELETE CASCADE,
    CONSTRAINT fk_turn_calls_session FOREIGN KEY (session_id) REFERENCES sessions (id),
    CONSTRAINT fk_turn_calls_participant FOREIGN KEY (session_participant_id) REFERENCES session_participants (id),
    CONSTRAINT fk_turn_calls_player FOREIGN KEY (player_id) REFERENCES players (id),
    CONSTRAINT fk_turn_calls_court FOREIGN KEY (court_id) REFERENCES courts (id),
    CONSTRAINT uk_turn_calls_match_participant UNIQUE (match_id, session_participant_id),
    CONSTRAINT chk_turn_calls_reminder_count CHECK (reminder_count BETWEEN 0 AND 6),
    CONSTRAINT chk_turn_calls_expiry CHECK (expires_at = created_at + INTERVAL '30 seconds'),
    CONSTRAINT chk_turn_calls_timestamps CHECK (
        (acknowledged_at IS NULL OR acknowledged_at >= created_at)
        AND (arrived_at IS NULL OR arrived_at >= created_at)
        AND (cancelled_at IS NULL OR cancelled_at >= created_at)
        AND (last_reminder_at IS NULL OR last_reminder_at >= created_at)
        AND (next_reminder_at IS NULL OR (next_reminder_at >= created_at AND next_reminder_at < expires_at))
        AND updated_at >= created_at
    )
);

CREATE INDEX idx_turn_calls_due
    ON sports_private.turn_calls (next_reminder_at, id)
    WHERE acknowledged_at IS NULL
      AND arrived_at IS NULL
      AND cancelled_at IS NULL
      AND next_reminder_at IS NOT NULL;

CREATE INDEX idx_turn_calls_participant_created
    ON sports_private.turn_calls (session_participant_id, created_at DESC);

CREATE INDEX idx_turn_calls_session_match
    ON sports_private.turn_calls (session_id, match_id, created_at DESC);
