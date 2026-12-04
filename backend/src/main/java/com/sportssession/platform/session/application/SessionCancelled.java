package com.sportssession.platform.session.application;

import java.time.Instant;
import java.util.UUID;

public record SessionCancelled(UUID sessionId, Instant occurredAt) {
}
