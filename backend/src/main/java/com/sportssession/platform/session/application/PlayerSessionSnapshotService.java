package com.sportssession.platform.session.application;

import com.sportssession.platform.match.application.MatchDetails;
import com.sportssession.platform.match.application.MatchService;
import com.sportssession.platform.matchplan.application.MatchPlanDetails;
import com.sportssession.platform.matchplan.application.MatchPlanService;
import com.sportssession.platform.notification.turncall.TurnCall;
import com.sportssession.platform.notification.turncall.TurnCallService;
import com.sportssession.platform.session.api.PlayerSessionSnapshotResponse;
import com.sportssession.platform.session.domain.Session;
import com.sportssession.platform.session.domain.SessionParticipant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class PlayerSessionSnapshotService {

    private final SessionService sessionService;
    private final MatchService matchService;
    private final MatchPlanService matchPlanService;
    private final TurnCallService turnCallService;
    private final PlayerSessionSnapshotDisplayLookup displayLookup;
    private final Clock clock;

    public PlayerSessionSnapshotService(
            SessionService sessionService,
            MatchService matchService,
            MatchPlanService matchPlanService,
            TurnCallService turnCallService,
            PlayerSessionSnapshotDisplayLookup displayLookup,
            Clock clock
    ) {
        this.sessionService = sessionService;
        this.matchService = matchService;
        this.matchPlanService = matchPlanService;
        this.turnCallService = turnCallService;
        this.displayLookup = displayLookup;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PlayerSessionSnapshotResponse get(UUID token) {
        SessionParticipant participant =
                sessionService.resolvePlayerSessionAccess(token);
        Session session = sessionService.getSession(participant.sessionId());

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

        Set<UUID> participantIds = new LinkedHashSet<>();
        participantIds.add(participant.id());
        if (activeMatch != null) {
            activeMatch.participants().forEach(assignment ->
                    participantIds.add(
                            assignment.sessionParticipantId()
                    ));
        }
        if (queuedMatchPlan != null) {
            queuedMatchPlan.participants().forEach(assignment ->
                    participantIds.add(
                            assignment.sessionParticipantId()
                    ));
        }

        Set<UUID> sessionCourtIds = new LinkedHashSet<>();
        if (activeMatch != null) {
            sessionCourtIds.add(activeMatch.match().sessionCourtId());
        }
        if (queuedMatchPlan != null) {
            sessionCourtIds.add(
                    queuedMatchPlan.plan().sessionCourtId()
            );
        }

        Map<UUID, PlayerSessionSnapshotDisplayLookup.Person> people =
                displayLookup.people(
                        session.id(),
                        List.copyOf(participantIds)
                );
        Map<UUID, String> courtNames = displayLookup.courtNames(
                session.id(),
                List.copyOf(sessionCourtIds)
        );

        return PlayerSessionSnapshotResponse.from(
                session,
                participant,
                people,
                courtNames,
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
