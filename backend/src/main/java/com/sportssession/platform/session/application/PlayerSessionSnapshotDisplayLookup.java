package com.sportssession.platform.session.application;

import java.util.List;
import java.util.Map;
import java.util.UUID;

public interface PlayerSessionSnapshotDisplayLookup {

    Map<UUID, Person> people(
            UUID sessionId,
            List<UUID> sessionParticipantIds
    );

    Map<UUID, String> courtNames(
            UUID sessionId,
            List<UUID> sessionCourtIds
    );

    record Person(
            UUID sessionParticipantId,
            int participantCode,
            String displayName,
            String phoneLast4
    ) {
    }
}
