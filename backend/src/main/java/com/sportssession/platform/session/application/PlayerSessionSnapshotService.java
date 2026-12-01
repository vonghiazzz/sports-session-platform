package com.sportssession.platform.session.application;

import com.sportssession.platform.match.application.MatchDetails;
import com.sportssession.platform.match.application.MatchService;
import com.sportssession.platform.matchplan.application.MatchPlanDetails;
import com.sportssession.platform.matchplan.application.MatchPlanService;
import com.sportssession.platform.notification.turncall.TurnCall;
import com.sportssession.platform.notification.turncall.TurnCallService;
import com.sportssession.platform.player.application.PlayerResult;
import com.sportssession.platform.player.application.PlayerService;
import com.sportssession.platform.session.api.PlayerSessionSnapshotResponse;
import com.sportssession.platform.session.domain.Session;
import com.sportssession.platform.session.domain.SessionParticipant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.List;
import java.util.UUID;

@Service
public class PlayerSessionSnapshotService {

    private final SessionService sessionService;
    private final PlayerService playerService;
    private final MatchService matchService;
    private final MatchPlanService matchPlanService;
    private final TurnCallService turnCallService;
    private final Clock clock;

    public PlayerSessionSnapshotService(
            SessionService sessionService,
            PlayerService playerService,
            MatchService matchService,
            MatchPlanService matchPlanService,
            TurnCallService turnCallService,
            Clock clock
    ) {
        this.sessionService = sessionService;
        this.playerService = playerService;
        this.matchService = matchService;
        this.matchPlanService = matchPlanService;
        this.turnCallService = turnCallService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PlayerSessionSnapshotResponse get(UUID token) {
        SessionParticipant participant =
                sessionService.resolvePlayerSessionAccess(token);
        Session session = sessionService.getSession(participant.sessionId());
        PlayerResult player = playerService.getPlayer(participant.playerId());

        MatchDetails activeMatch = matchService
                .getPlayingMatchForParticipant(
                        session.id(),
                        participant.id()
                );

        MatchPlanDetails queuedMatchPlan = matchPlanService
                .getQueuedForParticipant(
                        session.id(),
                        participant.id()
                );

        List<TurnCall> turnCalls = turnCallService.listForPlayer(token);
        TurnCall turnCall = turnCalls.stream()
                .filter(call -> activeMatch == null
                        || call.matchId().equals(activeMatch.match().id()))
                .findFirst()
                .orElseGet(() -> firstOrNull(turnCalls));

        return PlayerSessionSnapshotResponse.from(
                session,
                participant,
                player.player(),
                activeMatch,
                queuedMatchPlan,
                turnCall,
                clock
        );
    }

    private static <T> T firstOrNull(List<T> values) {
        return values.isEmpty() ? null : values.getFirst();
    }
}
