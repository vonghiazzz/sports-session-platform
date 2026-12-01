package com.sportssession.platform.match.application;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

public record MatchParticipantReplaced(
        UUID matchId,
        UUID sessionId,
        UUID courtId,
        UUID replacedSessionParticipantId,
        UUID replacementSessionParticipantId,
        Instant occurredAt
) {
    public MatchParticipantReplaced {
        Objects.requireNonNull(matchId, "matchId is required");
        Objects.requireNonNull(sessionId, "sessionId is required");
        Objects.requireNonNull(courtId, "courtId is required");
        Objects.requireNonNull(
                replacedSessionParticipantId,
                "replacedSessionParticipantId is required"
        );
        Objects.requireNonNull(
                replacementSessionParticipantId,
                "replacementSessionParticipantId is required"
        );
        Objects.requireNonNull(occurredAt, "occurredAt is required");
        if (replacedSessionParticipantId.equals(replacementSessionParticipantId)) {
            throw new IllegalArgumentException(
                    "Replacement participant must be different"
            );
        }
    }
}
