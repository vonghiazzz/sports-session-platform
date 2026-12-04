package com.sportssession.platform.match.infrastructure;

import com.sportssession.platform.match.domain.MatchStatus;
import com.sportssession.platform.notification.turncall.TurnCallRepository;
import com.sportssession.platform.session.application.SessionActiveMatchLookup;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class SessionActiveMatchLookupAdapter implements SessionActiveMatchLookup {

    private final MatchRepository matchRepository;
    private final TurnCallRepository turnCallRepository;

    public SessionActiveMatchLookupAdapter(
            MatchRepository matchRepository,
            TurnCallRepository turnCallRepository
    ) {
        this.matchRepository = matchRepository;
        this.turnCallRepository = turnCallRepository;
    }

    @Override
    public boolean hasPlayingMatch(UUID sessionId) {
        return matchRepository.existsBySessionIdAndStatus(
                sessionId,
                MatchStatus.PLAYING
        );
    }

    @Override
    public boolean isParticipantReserved(UUID participantId) {
        return turnCallRepository.existsActiveCallForParticipant(participantId, null);
    }

    @Override
    public boolean isCourtReserved(UUID courtId) {
        return turnCallRepository.existsActiveCallForCourt(courtId, null);
    }

    @Override
    public boolean hasCallingMatch(UUID sessionId) {
        return turnCallRepository.existsActiveCallForSession(sessionId);
    }
}
