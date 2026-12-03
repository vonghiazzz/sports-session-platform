package com.sportssession.platform.match.application;

import java.time.Instant;
import java.util.UUID;

public record MatchCompleted(UUID matchId, Instant occurredAt) {
}
