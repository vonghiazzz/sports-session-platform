package com.sportssession.platform.session.api;

import com.sportssession.platform.match.application.MatchDetails;
import com.sportssession.platform.match.domain.MatchParticipant;
import com.sportssession.platform.matchplan.application.MatchPlanDetails;
import com.sportssession.platform.matchplan.domain.MatchPlanParticipant;
import com.sportssession.platform.notification.turncall.TurnCall;
import com.sportssession.platform.notification.turncall.TurnCallResponse;
import com.sportssession.platform.player.domain.Player;
import com.sportssession.platform.session.domain.Session;
import com.sportssession.platform.session.domain.SessionParticipant;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record PlayerSessionSnapshotResponse(
        int schemaVersion,
        Instant snapshotAt,
        SessionView session,
        ParticipantView participant,
        MatchView activeMatch,
        MatchPlanView queuedMatchPlan,
        TurnCallResponse turnCall
) {
    public static PlayerSessionSnapshotResponse from(
            Session session,
            SessionParticipant participant,
            Player player,
            MatchDetails activeMatch,
            MatchPlanDetails queuedMatchPlan,
            TurnCall turnCall,
            Clock clock
    ) {
        return new PlayerSessionSnapshotResponse(
                1,
                clock.instant(),
                new SessionView(
                        session.id(),
                        session.title(),
                        session.status().name(),
                        session.version(),
                        session.updatedAt()
                ),
                new ParticipantView(
                        participant.id(),
                        participant.participantCode(),
                        participant.status().name(),
                        player.displayName(),
                        player.phoneLast4(),
                        participant.version(),
                        participant.updatedAt()
                ),
                activeMatch == null ? null : MatchView.from(activeMatch),
                queuedMatchPlan == null ? null : MatchPlanView.from(queuedMatchPlan),
                turnCall == null ? null : TurnCallResponse.from(turnCall, clock)
        );
    }

    public record SessionView(
            UUID id,
            String title,
            String status,
            long version,
            Instant updatedAt
    ) {
    }

    public record ParticipantView(
            UUID id,
            int participantCode,
            String status,
            String playerDisplayName,
            String phoneLast4,
            long version,
            Instant updatedAt
    ) {
    }

    public record AssignmentView(
            UUID sessionParticipantId,
            String teamSide,
            int teamSlot
    ) {
        static AssignmentView from(MatchParticipant participant) {
            return new AssignmentView(
                    participant.sessionParticipantId(),
                    participant.teamSide().name(),
                    participant.teamSlot()
            );
        }

        static AssignmentView from(MatchPlanParticipant participant) {
            return new AssignmentView(
                    participant.sessionParticipantId(),
                    participant.teamSide().name(),
                    participant.teamSlot()
            );
        }
    }

    public record MatchView(
            UUID id,
            UUID sessionCourtId,
            String status,
            List<AssignmentView> participants,
            Instant startedAt,
            long version
    ) {
        static MatchView from(MatchDetails details) {
            return new MatchView(
                    details.match().id(),
                    details.match().sessionCourtId(),
                    details.match().status().name(),
                    details.participants().stream()
                            .map(AssignmentView::from)
                            .toList(),
                    details.match().startedAt(),
                    details.match().version()
            );
        }
    }

    public record MatchPlanView(
            UUID id,
            UUID sessionCourtId,
            String status,
            Integer queuePosition,
            List<AssignmentView> participants,
            long version,
            Instant updatedAt
    ) {
        static MatchPlanView from(MatchPlanDetails details) {
            return new MatchPlanView(
                    details.plan().id(),
                    details.plan().sessionCourtId(),
                    details.plan().status().name(),
                    details.plan().queuePosition(),
                    details.participants().stream()
                            .map(AssignmentView::from)
                            .toList(),
                    details.plan().version(),
                    details.plan().updatedAt()
            );
        }
    }
}
