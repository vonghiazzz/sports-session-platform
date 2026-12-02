package com.sportssession.platform.session.infrastructure;

import com.sportssession.platform.player.domain.Player;
import com.sportssession.platform.player.infrastructure.PlayerEntity;
import com.sportssession.platform.player.infrastructure.PlayerRepository;
import com.sportssession.platform.session.application.PlayerSessionSnapshotDisplayLookup;
import com.sportssession.platform.session.domain.ParticipantStatus;
import com.sportssession.platform.session.domain.SessionCourt;
import com.sportssession.platform.session.domain.SessionCourtStatus;
import com.sportssession.platform.session.domain.SessionParticipant;
import com.sportssession.platform.shared.domain.SportCode;
import com.sportssession.platform.venue.domain.Court;
import com.sportssession.platform.venue.infrastructure.CourtEntity;
import com.sportssession.platform.venue.infrastructure.CourtRepository;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PlayerSessionSnapshotDisplayLookupAdapterTest {

    private static final Instant NOW = Instant.parse("2026-12-01T15:00:00Z");

    @Test
    void batchesPeopleAndCourtDisplayData() {
        SessionParticipantRepository participantRepository =
                mock(SessionParticipantRepository.class);
        SessionCourtRepository sessionCourtRepository =
                mock(SessionCourtRepository.class);
        PlayerRepository playerRepository = mock(PlayerRepository.class);
        CourtRepository courtRepository = mock(CourtRepository.class);

        UUID sessionId = UUID.randomUUID();
        UUID firstParticipantId = UUID.randomUUID();
        UUID secondParticipantId = UUID.randomUUID();
        UUID firstPlayerId = UUID.randomUUID();
        UUID secondPlayerId = UUID.randomUUID();
        UUID sessionCourtId = UUID.randomUUID();
        UUID courtId = UUID.randomUUID();

        SessionParticipantEntity firstParticipant = SessionParticipantEntity.from(
                waitingParticipant(
                        firstParticipantId,
                        sessionId,
                        firstPlayerId,
                        11
                )
        );
        SessionParticipantEntity secondParticipant = SessionParticipantEntity.from(
                waitingParticipant(
                        secondParticipantId,
                        sessionId,
                        secondPlayerId,
                        12
                )
        );
        PlayerEntity firstPlayer = PlayerEntity.from(new Player(
                firstPlayerId,
                11,
                "Player One",
                "+84912345678",
                NOW,
                NOW
        ));
        PlayerEntity secondPlayer = PlayerEntity.from(new Player(
                secondPlayerId,
                12,
                "Player Two",
                null,
                NOW,
                NOW
        ));
        SessionCourtEntity sessionCourt = SessionCourtEntity.from(
                new SessionCourt(
                        sessionCourtId,
                        sessionId,
                        courtId,
                        SessionCourtStatus.AVAILABLE,
                        NOW,
                        0,
                        NOW,
                        NOW
                )
        );
        CourtEntity court = CourtEntity.from(new Court(
                courtId,
                UUID.randomUUID(),
                "Court Alpha",
                SportCode.BADMINTON,
                true,
                NOW,
                NOW
        ));

        List<UUID> participantIds = List.of(
                firstParticipantId,
                secondParticipantId
        );
        when(participantRepository.findAllBySessionIdAndIdIn(
                sessionId,
                participantIds
        )).thenReturn(List.of(firstParticipant, secondParticipant));
        when(playerRepository.findAllById(
                List.of(firstPlayerId, secondPlayerId)
        )).thenReturn(List.of(firstPlayer, secondPlayer));

        when(sessionCourtRepository.findAllBySessionIdAndIdIn(
                sessionId,
                List.of(sessionCourtId)
        )).thenReturn(List.of(sessionCourt));
        when(courtRepository.findAllById(
                List.of(courtId)
        )).thenReturn(List.of(court));

        PlayerSessionSnapshotDisplayLookupAdapter lookup =
                new PlayerSessionSnapshotDisplayLookupAdapter(
                        participantRepository,
                        sessionCourtRepository,
                        playerRepository,
                        courtRepository
                );

        Map<UUID, PlayerSessionSnapshotDisplayLookup.Person> people =
                lookup.people(sessionId, participantIds);
        Map<UUID, String> courtNames =
                lookup.courtNames(
                        sessionId,
                        List.of(sessionCourtId)
                );

        assertThat(people).hasSize(2);
        assertThat(people.get(firstParticipantId))
                .isEqualTo(new PlayerSessionSnapshotDisplayLookup.Person(
                        firstParticipantId,
                        11,
                        "Player One",
                        "5678"
                ));
        assertThat(people.get(secondParticipantId))
                .isEqualTo(new PlayerSessionSnapshotDisplayLookup.Person(
                        secondParticipantId,
                        12,
                        "Player Two",
                        null
                ));
        assertThat(courtNames).containsEntry(
                sessionCourtId,
                "Court Alpha"
        );

        verify(participantRepository).findAllBySessionIdAndIdIn(
                sessionId,
                participantIds
        );
        verify(playerRepository).findAllById(
                List.of(firstPlayerId, secondPlayerId)
        );
        verify(sessionCourtRepository).findAllBySessionIdAndIdIn(
                sessionId,
                List.of(sessionCourtId)
        );
        verify(courtRepository).findAllById(List.of(courtId));
    }

    private static SessionParticipant waitingParticipant(
            UUID participantId,
            UUID sessionId,
            UUID playerId,
            int participantCode
    ) {
        return new SessionParticipant(
                participantId,
                sessionId,
                playerId,
                participantCode,
                UUID.randomUUID(),
                null,
                ParticipantStatus.WAITING,
                NOW.minusSeconds(3_600),
                NOW.minusSeconds(3_500),
                NOW.minusSeconds(60),
                null,
                0,
                null,
                1,
                NOW.minusSeconds(3_600),
                NOW.minusSeconds(60)
        );
    }
}
