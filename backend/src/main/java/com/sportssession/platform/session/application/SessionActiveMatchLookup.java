package com.sportssession.platform.session.application;

import java.util.UUID;

public interface SessionActiveMatchLookup {

    boolean hasPlayingMatch(UUID sessionId);

    boolean hasCallingMatch(UUID sessionId);

    boolean isParticipantReserved(UUID participantId);

    boolean isCourtReserved(UUID courtId);
}
