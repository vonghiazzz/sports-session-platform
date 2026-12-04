package com.sportssession.platform.notification.turncall;

import java.time.Instant;
import java.util.UUID;

public record TurnCallAcknowledged(UUID matchId, Instant occurredAt) {
}
