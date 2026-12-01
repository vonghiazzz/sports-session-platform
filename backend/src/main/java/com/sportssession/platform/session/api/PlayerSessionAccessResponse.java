package com.sportssession.platform.session.api;

import com.sportssession.platform.player.domain.Player;
import com.sportssession.platform.session.domain.SessionParticipant;

import java.util.UUID;

public record PlayerSessionAccessResponse(
        UUID sessionId,
        UUID sessionParticipantId,
        String playerDisplayName,
        String phoneLast4
) {
    static PlayerSessionAccessResponse from(
            SessionParticipant participant,
            Player player
    ) {
        return new PlayerSessionAccessResponse(
                participant.sessionId(),
                participant.id(),
                player.displayName(),
                player.phoneLast4()
        );
    }
}
