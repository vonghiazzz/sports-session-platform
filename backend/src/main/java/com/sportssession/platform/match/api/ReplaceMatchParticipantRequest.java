package com.sportssession.platform.match.api;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public record ReplaceMatchParticipantRequest(
        @NotNull(message = "replacementSessionParticipantId is required")
        UUID replacementSessionParticipantId
) {
}
