package com.sportssession.platform.sessionaudit.domain;

import com.fasterxml.jackson.databind.JsonNode;

import java.time.Instant;
import java.util.UUID;

public record SessionAuditEvent(
        UUID id,
        UUID sessionId,
        String action,
        String entityType,
        UUID entityId,
        String actorType,
        String actorRef,
        JsonNode beforeState,
        JsonNode afterState,
        Instant occurredAt
) {
}
