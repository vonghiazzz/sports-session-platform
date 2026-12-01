package com.sportssession.platform.notification.turncall;

import java.time.Instant;
import java.util.UUID;

public record TurnCall(
        UUID id,
        UUID matchId,
        UUID sessionId,
        UUID sessionParticipantId,
        UUID playerId,
        UUID courtId,
        String courtName,
        String playerDisplayName,
        Instant createdAt,
        Instant acknowledgedAt,
        Instant arrivedAt,
        Instant expiresAt,
        Instant nextReminderAt,
        int reminderCount,
        Instant lastReminderAt,
        Instant cancelledAt,
        Instant updatedAt
) {
    public TurnCallStatus status(Instant now) {
        if (cancelledAt != null) {
            return TurnCallStatus.CANCELLED;
        }
        if (arrivedAt != null) {
            return TurnCallStatus.ARRIVED;
        }
        if (acknowledgedAt != null) {
            return TurnCallStatus.ACKNOWLEDGED;
        }
        if (!now.isBefore(expiresAt)) {
            return TurnCallStatus.OVERDUE;
        }
        return TurnCallStatus.NOT_ACKNOWLEDGED;
    }
}
