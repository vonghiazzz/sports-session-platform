package com.sportssession.platform.match.application;

import java.time.Instant;
import java.util.UUID;

public record MatchCancelled(UUID matchId, Instant occurredAt) {
}
