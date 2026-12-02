package com.sportssession.platform.session.realtime;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;

public record PlayerSessionSnapshotChanged(
        UUID sessionId,
        Set<UUID> participantIds,
        PlayerSessionRealtimeReason reason,
        Instant occurredAt
) {
    public PlayerSessionSnapshotChanged {
        participantIds = Set.copyOf(participantIds);
    }

    public static PlayerSessionSnapshotChanged sessionWide(
            UUID sessionId,
            PlayerSessionRealtimeReason reason,
            Instant occurredAt
    ) {
        return new PlayerSessionSnapshotChanged(
                sessionId,
                Set.of(),
                reason,
                occurredAt
        );
    }

    public static PlayerSessionSnapshotChanged participants(
            UUID sessionId,
            Set<UUID> participantIds,
            PlayerSessionRealtimeReason reason,
            Instant occurredAt
    ) {
        return new PlayerSessionSnapshotChanged(
                sessionId,
                participantIds,
                reason,
                occurredAt
        );
    }

    public boolean sessionWide() {
        return participantIds.isEmpty();
    }
}
