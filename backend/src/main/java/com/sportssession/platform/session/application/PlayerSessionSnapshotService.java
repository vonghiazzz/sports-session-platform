package com.sportssession.platform.session.application;

import com.sportssession.platform.match.application.MatchDetails;
import com.sportssession.platform.match.application.MatchService;
import com.sportssession.platform.match.domain.MatchStatus;
import com.sportssession.platform.matchplan.application.MatchPlanDetails;
import com.sportssession.platform.matchplan.application.MatchPlanService;
import com.sportssession.platform.matchplan.domain.MatchPlanStatus;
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
import java.util.Comparator;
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
                .getSessionMatches(session.id())
                .stream()
                .filter(details -> details.match().status() == MatchStatus.PLAYING)
                .filter(details -> details.participants().stream().anyMatch(
                        assignment -> assignment.sessionParticipantId()
                                .equals(participant.id())
                ))
                .max(Comparator.comparing(details -> details.match().startedAt()))
                .orElse(null);

        MatchPlanDetails queuedMatchPlan = matchPlanService
                .list(session.id())
                .stream()
                .filter(details -> details.plan().status() == MatchPlanStatus.QUEUED)
                .filter(details -> details.participants().stream().anyMatch(
                        assignment -> assignment.sessionParticipantId()
                                .equals(participant.id())
                ))
                .min(Comparator.comparingInt(
                        details -> details.plan().queuePosition()
                ))
                .orElse(null);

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
