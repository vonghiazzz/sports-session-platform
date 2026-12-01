package com.sportssession.platform.match.application;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record MatchStarted(
        UUID matchId,
        UUID sessionId,
        UUID courtId,
        List<UUID> participantIds,
        Instant occurredAt
) {
    public MatchStarted {
        participantIds = List.copyOf(participantIds);
        if (participantIds.size() != 4 || participantIds.stream().distinct().count() != 4) {
            throw new IllegalArgumentException("A started doubles Match must have four distinct participants");
        }
    }
}
