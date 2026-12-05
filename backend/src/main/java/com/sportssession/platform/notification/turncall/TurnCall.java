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
    // A generation uses the V18 created_at/expires_at pair. Skip missed windows, never burst.
    TurnCall claimAt(Instant now) {
        long elapsed = java.time.Duration.between(createdAt, now).toSeconds();
        if (now.isBefore(createdAt) || !now.isBefore(expiresAt)
                || reminderCount >= 3 || status(now) != TurnCallStatus.NOT_ACKNOWLEDGED) {
            throw new IllegalArgumentException("Turn call is not claimable");
        }
        int slot = (int) (elapsed / 10) + 1;
        if (slot <= reminderCount) {
            throw new IllegalArgumentException("Turn call slot already claimed");
        }
        // V18 requires next_reminder_at < expires_at. Keep a final expiry marker
        // just before expiry; lockDue excludes slot 3, lockExpired clears it at T30.
        Instant next = slot == 3 ? expiresAt.minusMillis(1) : createdAt.plusSeconds(slot * 10L);
        return new TurnCall(id, matchId, sessionId, sessionParticipantId, playerId, courtId,
                courtName, playerDisplayName, createdAt, acknowledgedAt, arrivedAt, expiresAt,
                next, slot, now, cancelledAt, now);
    }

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
