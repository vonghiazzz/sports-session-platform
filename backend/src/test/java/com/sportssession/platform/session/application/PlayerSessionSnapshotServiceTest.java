package com.sportssession.platform.session.application;

import com.sportssession.platform.match.application.MatchDetails;
import com.sportssession.platform.match.application.MatchService;
import com.sportssession.platform.match.domain.Match;
import com.sportssession.platform.match.domain.MatchParticipant;
import com.sportssession.platform.match.domain.MatchSource;
import com.sportssession.platform.match.domain.MatchStatus;
import com.sportssession.platform.match.domain.TeamSide;
import com.sportssession.platform.matchplan.application.MatchPlanDetails;
import com.sportssession.platform.matchplan.application.MatchPlanService;
import com.sportssession.platform.matchplan.domain.MatchPlan;
import com.sportssession.platform.matchplan.domain.MatchPlanParticipant;
import com.sportssession.platform.matchplan.domain.MatchPlanStatus;
import com.sportssession.platform.notification.turncall.TurnCall;
import com.sportssession.platform.notification.turncall.TurnCallService;
import com.sportssession.platform.player.application.PlayerResult;
import com.sportssession.platform.player.application.PlayerService;
import com.sportssession.platform.player.domain.Player;
import com.sportssession.platform.session.api.PlayerSessionSnapshotResponse;
import com.sportssession.platform.session.domain.ParticipantStatus;
import com.sportssession.platform.session.domain.Session;
import com.sportssession.platform.session.domain.SessionParticipant;
import com.sportssession.platform.session.domain.SessionStatus;
import com.sportssession.platform.shared.domain.MatchFormat;
import com.sportssession.platform.shared.domain.SportCode;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PlayerSessionSnapshotServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-01T15:00:00Z");
    private static final Clock CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);

    @Test
    void returnsOnlyTheTokenScopedPlayersActiveAndQueuedAssignments() {
        SessionService sessionService = mock(SessionService.class);
        PlayerService playerService = mock(PlayerService.class);
        MatchService matchService = mock(MatchService.class);
        MatchPlanService matchPlanService = mock(MatchPlanService.class);
        TurnCallService turnCallService = mock(TurnCallService.class);

        UUID token = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        UUID playerId = UUID.randomUUID();
        UUID participantId = UUID.randomUUID();
        UUID otherParticipantId = UUID.randomUUID();
        UUID courtId = UUID.randomUUID();
        UUID sessionCourtId = UUID.randomUUID();

        SessionParticipant participant = new SessionParticipant(
                participantId,
                sessionId,
                playerId,
                17,
                token,
                null,
                ParticipantStatus.PLAYING,
                NOW.minusSeconds(3_600),
                NOW.minusSeconds(3_500),
                null,
                null,
                0,
                null,
                3,
                NOW.minusSeconds(3_600),
                NOW.minusSeconds(30)
        );
        Session session = new Session(
                sessionId,
                UUID.randomUUID(),
                "Tuesday Badminton",
                SportCode.BADMINTON,
                MatchFormat.DOUBLES,
                NOW.minusSeconds(7_200),
                NOW.plusSeconds(3_600),
                SessionStatus.IN_PROGRESS,
                NOW.minusSeconds(3_600),
                null,
                null,
                4,
                NOW.minusSeconds(8_000),
                NOW.minusSeconds(20)
        );
        Player player = new Player(
                playerId,
                17,
                "Player 17",
                "+84912345678",
                NOW.minusSeconds(10_000),
                NOW.minusSeconds(100)
        );

        MatchDetails ownMatch = playingMatch(
                sessionId, sessionCourtId, participantId, NOW.minusSeconds(90)
        );
        MatchDetails foreignMatch = playingMatch(
                sessionId, UUID.randomUUID(), otherParticipantId, NOW.minusSeconds(30)
        );
        MatchPlanDetails ownPlan = queuedPlan(
                sessionId, sessionCourtId, participantId, 2
        );
        MatchPlanDetails foreignPlan = queuedPlan(
                sessionId, UUID.randomUUID(), otherParticipantId, 1
        );

        TurnCall turnCall = new TurnCall(
                UUID.randomUUID(),
                ownMatch.match().id(),
                sessionId,
                participantId,
                playerId,
                courtId,
                "Court A",
                "Player 17",
                NOW.minusSeconds(10),
                null,
                null,
                NOW.plusSeconds(20),
                NOW,
                1,
                NOW.minusSeconds(10),
                null,
                NOW.minusSeconds(10)
        );

        when(sessionService.resolvePlayerSessionAccess(token)).thenReturn(participant);
        when(sessionService.getSession(sessionId)).thenReturn(session);
        when(playerService.getPlayer(playerId)).thenReturn(new PlayerResult(player, List.of()));
        when(matchService.getSessionMatches(sessionId))
                .thenReturn(List.of(foreignMatch, ownMatch));
        when(matchPlanService.list(sessionId))
                .thenReturn(List.of(foreignPlan, ownPlan));
        when(turnCallService.listForPlayer(token)).thenReturn(List.of(turnCall));

        PlayerSessionSnapshotService service = new PlayerSessionSnapshotService(
                sessionService,
                playerService,
                matchService,
                matchPlanService,
                turnCallService,
                CLOCK
        );

        PlayerSessionSnapshotResponse response = service.get(token);

        assertThat(response.schemaVersion()).isEqualTo(1);
        assertThat(response.snapshotAt()).isEqualTo(NOW);
        assertThat(response.session().id()).isEqualTo(sessionId);
        assertThat(response.participant().id()).isEqualTo(participantId);
        assertThat(response.participant().playerDisplayName()).isEqualTo("Player 17");
        assertThat(response.participant().phoneLast4()).isEqualTo("5678");
        assertThat(response.activeMatch().id()).isEqualTo(ownMatch.match().id());
        assertThat(response.activeMatch().participants())
                .extracting(PlayerSessionSnapshotResponse.AssignmentView::sessionParticipantId)
                .contains(participantId);
        assertThat(response.queuedMatchPlan().id()).isEqualTo(ownPlan.plan().id());
        assertThat(response.queuedMatchPlan().queuePosition()).isEqualTo(2);
        assertThat(response.turnCall().matchId()).isEqualTo(ownMatch.match().id());

        verify(sessionService).resolvePlayerSessionAccess(token);
        verify(turnCallService).listForPlayer(token);
    }

    private static MatchDetails playingMatch(
            UUID sessionId,
            UUID sessionCourtId,
            UUID participantId,
            Instant startedAt
    ) {
        UUID matchId = UUID.randomUUID();
        Match match = new Match(
                matchId,
                sessionId,
                sessionCourtId,
                MatchStatus.PLAYING,
                MatchSource.MANUAL,
                null,
                0,
                startedAt.minusSeconds(60),
                startedAt,
                null,
                null,
                startedAt,
                1
        );
        return new MatchDetails(
                match,
                List.of(
                        new MatchParticipant(
                                UUID.randomUUID(),
                                matchId,
                                participantId,
                                TeamSide.A,
                                1
                        )
                )
        );
    }

    private static MatchPlanDetails queuedPlan(
            UUID sessionId,
            UUID sessionCourtId,
            UUID participantId,
            int queuePosition
    ) {
        UUID planId = UUID.randomUUID();
        MatchPlan plan = new MatchPlan(
                planId,
                sessionId,
                sessionCourtId,
                MatchSource.MANUAL,
                MatchPlanStatus.QUEUED,
                queuePosition,
                null,
                null,
                null,
                2,
                NOW.minusSeconds(200),
                NOW.minusSeconds(20)
        );
        return new MatchPlanDetails(
                plan,
                List.of(
                        new MatchPlanParticipant(
                                UUID.randomUUID(),
                                planId,
                                sessionId,
                                participantId,
                                TeamSide.A,
                                1
                        )
                )
        );
    }
}
