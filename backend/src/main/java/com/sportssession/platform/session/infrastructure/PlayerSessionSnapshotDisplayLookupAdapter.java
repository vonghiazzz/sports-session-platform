package com.sportssession.platform.session.infrastructure;

import com.sportssession.platform.player.domain.PlayerPhoneNumber;
import com.sportssession.platform.player.infrastructure.PlayerEntity;
import com.sportssession.platform.player.infrastructure.PlayerRepository;
import com.sportssession.platform.session.application.PlayerSessionSnapshotDisplayLookup;
import com.sportssession.platform.venue.infrastructure.CourtEntity;
import com.sportssession.platform.venue.infrastructure.CourtRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
public class PlayerSessionSnapshotDisplayLookupAdapter
        implements PlayerSessionSnapshotDisplayLookup {

    private final SessionParticipantRepository participantRepository;
    private final SessionCourtRepository sessionCourtRepository;
    private final PlayerRepository playerRepository;
    private final CourtRepository courtRepository;

    public PlayerSessionSnapshotDisplayLookupAdapter(
            SessionParticipantRepository participantRepository,
            SessionCourtRepository sessionCourtRepository,
            PlayerRepository playerRepository,
            CourtRepository courtRepository
    ) {
        this.participantRepository = participantRepository;
        this.sessionCourtRepository = sessionCourtRepository;
        this.playerRepository = playerRepository;
        this.courtRepository = courtRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<UUID, Person> people(
            UUID sessionId,
            List<UUID> sessionParticipantIds
    ) {
        if (sessionParticipantIds.isEmpty()) {
            return Map.of();
        }

        List<SessionParticipantEntity> participants =
                participantRepository.findAllBySessionIdAndIdIn(
                        sessionId,
                        sessionParticipantIds.stream().distinct().toList()
                );
        Map<UUID, PlayerEntity> playerById = playerRepository
                .findAllById(
                        participants.stream()
                                .map(SessionParticipantEntity::getPlayerId)
                                .distinct()
                                .toList()
                )
                .stream()
                .collect(Collectors.toMap(
                        PlayerEntity::getId,
                        Function.identity()
                ));

        Map<UUID, Person> result = new LinkedHashMap<>();
        for (SessionParticipantEntity participant : participants) {
            PlayerEntity player = playerById.get(participant.getPlayerId());
            if (player == null) {
                continue;
            }
            result.put(
                    participant.getId(),
                    new Person(
                            participant.getId(),
                            participant.getParticipantCode(),
                            player.getDisplayName(),
                            PlayerPhoneNumber.last4(player.getPhoneNumber())
                    )
            );
        }
        return Map.copyOf(result);
    }

    @Override
    @Transactional(readOnly = true)
    public Map<UUID, String> courtNames(
            UUID sessionId,
            List<UUID> sessionCourtIds
    ) {
        if (sessionCourtIds.isEmpty()) {
            return Map.of();
        }

        List<SessionCourtEntity> sessionCourts =
                sessionCourtRepository.findAllBySessionIdAndIdIn(
                        sessionId,
                        sessionCourtIds.stream().distinct().toList()
                );
        Map<UUID, CourtEntity> courtById = courtRepository
                .findAllById(
                        sessionCourts.stream()
                                .map(SessionCourtEntity::getCourtId)
                                .distinct()
                                .toList()
                )
                .stream()
                .collect(Collectors.toMap(
                        CourtEntity::getId,
                        Function.identity()
                ));

        Map<UUID, String> result = new LinkedHashMap<>();
        for (SessionCourtEntity sessionCourt : sessionCourts) {
            CourtEntity court = courtById.get(sessionCourt.getCourtId());
            if (court != null) {
                result.put(sessionCourt.getId(), court.getName());
            }
        }
        return Map.copyOf(result);
    }
}
