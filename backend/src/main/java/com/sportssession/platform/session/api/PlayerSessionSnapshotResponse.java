package com.sportssession.platform.session.api;

import com.sportssession.platform.match.application.MatchDetails;
import com.sportssession.platform.match.domain.MatchParticipant;
import com.sportssession.platform.matchplan.application.MatchPlanDetails;
import com.sportssession.platform.matchplan.domain.MatchPlanParticipant;
import com.sportssession.platform.notification.turncall.TurnCall;
import com.sportssession.platform.notification.turncall.TurnCallResponse;
import com.sportssession.platform.session.application.PlayerSessionSnapshotDisplayLookup;
import com.sportssession.platform.session.domain.Session;
import com.sportssession.platform.session.domain.SessionParticipant;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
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
            Map<UUID, PlayerSessionSnapshotDisplayLookup.Person> people,
            Map<UUID, String> courtNames,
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
                participantView(participant, people),
                activeMatch == null
                        ? null
                        : MatchView.from(activeMatch, people, courtNames),
                queuedMatchPlan == null
                        ? null
                        : MatchPlanView.from(
                                queuedMatchPlan,
                                people,
                                courtNames
                        ),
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

    private static ParticipantView participantView(
            SessionParticipant participant,
            Map<UUID, PlayerSessionSnapshotDisplayLookup.Person> people
    ) {
        PlayerSessionSnapshotDisplayLookup.Person person =
                requirePerson(participant.id(), people);
        return new ParticipantView(
                participant.id(),
                participant.participantCode(),
                participant.status().name(),
                person.displayName(),
                person.phoneLast4(),
                participant.version(),
                participant.updatedAt()
        );
    }

    public record AssignmentView(
            UUID sessionParticipantId,
            int participantCode,
            String displayName,
            String teamSide,
            int teamSlot
    ) {
        static AssignmentView from(
                MatchParticipant participant,
                Map<UUID, PlayerSessionSnapshotDisplayLookup.Person> people
        ) {
            PlayerSessionSnapshotDisplayLookup.Person person =
                    requirePerson(
                            participant.sessionParticipantId(),
                            people
                    );
            return new AssignmentView(
                    participant.sessionParticipantId(),
                    person.participantCode(),
                    person.displayName(),
                    participant.teamSide().name(),
                    participant.teamSlot()
            );
        }

        static AssignmentView from(
                MatchPlanParticipant participant,
                Map<UUID, PlayerSessionSnapshotDisplayLookup.Person> people
        ) {
            PlayerSessionSnapshotDisplayLookup.Person person =
                    requirePerson(
                            participant.sessionParticipantId(),
                            people
                    );
            return new AssignmentView(
                    participant.sessionParticipantId(),
                    person.participantCode(),
                    person.displayName(),
                    participant.teamSide().name(),
                    participant.teamSlot()
            );
        }
    }

    public record MatchView(
            UUID id,
            UUID sessionCourtId,
            String courtName,
            String status,
            List<AssignmentView> participants,
            Instant startedAt,
            long version
    ) {
        static MatchView from(
                MatchDetails details,
                Map<UUID, PlayerSessionSnapshotDisplayLookup.Person> people,
                Map<UUID, String> courtNames
        ) {
            return new MatchView(
                    details.match().id(),
                    details.match().sessionCourtId(),
                    requireCourtName(
                            details.match().sessionCourtId(),
                            courtNames
                    ),
                    details.match().status().name(),
                    details.participants().stream()
                            .map(participant ->
                                    AssignmentView.from(
                                            participant,
                                            people
                                    ))
                            .toList(),
                    details.match().startedAt(),
                    details.match().version()
            );
        }
    }

    public record MatchPlanView(
            UUID id,
            UUID sessionCourtId,
            String courtName,
            String status,
            Integer queuePosition,
            List<AssignmentView> participants,
            long version,
            Instant updatedAt
    ) {
        static MatchPlanView from(
                MatchPlanDetails details,
                Map<UUID, PlayerSessionSnapshotDisplayLookup.Person> people,
                Map<UUID, String> courtNames
        ) {
            return new MatchPlanView(
                    details.plan().id(),
                    details.plan().sessionCourtId(),
                    requireCourtName(
                            details.plan().sessionCourtId(),
                            courtNames
                    ),
                    details.plan().status().name(),
                    details.plan().queuePosition(),
                    details.participants().stream()
                            .map(participant ->
                                    AssignmentView.from(
                                            participant,
                                            people
                                    ))
                            .toList(),
                    details.plan().version(),
                    details.plan().updatedAt()
            );
        }
    }

    private static PlayerSessionSnapshotDisplayLookup.Person requirePerson(
            UUID sessionParticipantId,
            Map<UUID, PlayerSessionSnapshotDisplayLookup.Person> people
    ) {
        PlayerSessionSnapshotDisplayLookup.Person person =
                people.get(sessionParticipantId);
        if (person == null) {
            throw new IllegalStateException(
                    "Missing Player snapshot display data for participant "
                            + sessionParticipantId
            );
        }
        return person;
    }

    private static String requireCourtName(
            UUID sessionCourtId,
            Map<UUID, String> courtNames
    ) {
        String courtName = courtNames.get(sessionCourtId);
        if (courtName == null || courtName.isBlank()) {
            throw new IllegalStateException(
                    "Missing Player snapshot Court display data for "
                            + sessionCourtId
            );
        }
        return courtName;
    }
}
