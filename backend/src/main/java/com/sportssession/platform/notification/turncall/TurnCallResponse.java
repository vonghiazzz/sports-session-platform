package com.sportssession.platform.notification.turncall;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

public record TurnCallResponse(
        UUID id,
        UUID matchId,
        UUID sessionParticipantId,
        String playerDisplayName,
        String courtName,
        TurnCallStatus status,
        Instant createdAt,
        Instant acknowledgedAt,
        Instant arrivedAt,
        Instant expiresAt,
        int reminderCount
) {
    public static TurnCallResponse from(TurnCall call, Clock clock) {
        return new TurnCallResponse(call.id(), call.matchId(), call.sessionParticipantId(),
                call.playerDisplayName(), call.courtName(), call.status(clock.instant()),
                call.createdAt(), call.acknowledgedAt(), call.arrivedAt(), call.expiresAt(),
                call.reminderCount());
    }
}
