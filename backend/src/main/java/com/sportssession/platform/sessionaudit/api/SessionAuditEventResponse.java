package com.sportssession.platform.sessionaudit.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.sportssession.platform.sessionaudit.domain.SessionAuditEvent;

import java.time.Instant;
import java.util.UUID;

public record SessionAuditEventResponse(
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
    public static SessionAuditEventResponse from(SessionAuditEvent event) {
        return new SessionAuditEventResponse(
                event.id(),
                event.sessionId(),
                event.action(),
                event.entityType(),
                event.entityId(),
                event.actorType(),
                event.actorRef(),
                event.beforeState(),
                event.afterState(),
                event.occurredAt()
        );
    }
}
