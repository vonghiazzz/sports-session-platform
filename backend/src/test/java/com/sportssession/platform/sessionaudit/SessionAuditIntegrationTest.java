package com.sportssession.platform.sessionaudit;

import com.sportssession.platform.sessionaudit.application.SessionAuditService;
import com.sportssession.platform.sessionaudit.domain.SessionAuditEvent;
import com.sportssession.platform.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class SessionAuditIntegrationTest extends PostgreSqlIntegrationTest {

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private SessionAuditService auditService;

    @Test
    void capturesOperationalTransitionsAndStripsPersonalAccessToken() {
        Fixture fixture = fixture();
        Instant checkedInAt = Instant.parse("2026-12-02T06:00:00Z");

        jdbc.update(
                """
                UPDATE session_participants
                SET status = 'WAITING', checked_in_at = ?, waiting_since = ?,
                    updated_at = ?, version = version + 1
                WHERE id = ?
                """,
                Timestamp.from(checkedInAt),
                Timestamp.from(checkedInAt),
                Timestamp.from(checkedInAt),
                fixture.participantId()
        );

        jdbc.update(
                """
                UPDATE matches
                SET status = 'PLAYING', started_at = ?, updated_at = ?,
                    version = version + 1
                WHERE id = ?
                """,
                Timestamp.from(checkedInAt.plusSeconds(60)),
                Timestamp.from(checkedInAt.plusSeconds(60)),
                fixture.matchId()
        );

        jdbc.update(
                """
                INSERT INTO session_finances (
                    session_id, male_count, male_fee_per_person,
                    female_count, female_fee_per_person,
                    court_count, court_hours, court_hourly_rate,
                    created_at, updated_at
                ) VALUES (?, 4, 100000, 2, 80000, 1, 2.00, 120000, ?, ?)
                """,
                fixture.sessionId(),
                Timestamp.from(checkedInAt),
                Timestamp.from(checkedInAt)
        );

        List<SessionAuditEvent> events = auditService.listRecent(
                fixture.sessionId(),
                20
        );

        assertThat(events)
                .extracting(SessionAuditEvent::action)
                .contains(
                        "PARTICIPANT_CHECKED_IN",
                        "MATCH_STARTED",
                        "SESSION_FINANCE_UPDATED"
                );

        SessionAuditEvent participantEvent = events.stream()
                .filter(event -> event.action().equals("PARTICIPANT_CHECKED_IN"))
                .findFirst()
                .orElseThrow();
        assertThat(participantEvent.actorType()).isEqualTo("HOST_RUNTIME");
        assertThat(participantEvent.beforeState().get("status").asText())
                .isEqualTo("REGISTERED");
        assertThat(participantEvent.afterState().get("status").asText())
                .isEqualTo("WAITING");
        assertThat(participantEvent.beforeState().has("personal_access_token"))
                .isFalse();
        assertThat(participantEvent.afterState().has("personal_access_token"))
                .isFalse();
    }

    @Test
    void classifiesReplacementAndQueueMovementWithoutLeakingCredentials() {
        Fixture fixture = fixture();
        UUID replacementPlayerId = UUID.randomUUID();
        UUID replacementParticipantId = UUID.randomUUID();
        UUID replacementToken = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-02T06:10:00Z");

        insertPlayer(replacementPlayerId, "Replacement", now);
        insertParticipant(
                replacementParticipantId,
                fixture.sessionId(),
                replacementPlayerId,
                2,
                replacementToken,
                "WAITING",
                now
        );

        jdbc.update(
                """
                INSERT INTO match_participants (
                    id, match_id, session_participant_id, team_side, team_slot
                ) VALUES (?, ?, ?, 'A', 1)
                """,
                UUID.randomUUID(),
                fixture.matchId(),
                fixture.participantId()
        );
        jdbc.update(
                """
                UPDATE match_participants
                SET session_participant_id = ?
                WHERE match_id = ? AND team_side = 'A' AND team_slot = 1
                """,
                replacementParticipantId,
                fixture.matchId()
        );

        UUID planId = UUID.randomUUID();
        jdbc.update(
                """
                INSERT INTO match_plans (
                    id, session_id, session_court_id, source, status,
                    queue_position, started_match_id, started_at, cancelled_at,
                    version, created_at, updated_at
                ) VALUES (?, ?, ?, 'MANUAL', 'QUEUED', 1, NULL, NULL, NULL, 0, ?, ?)
                """,
                planId,
                fixture.sessionId(),
                fixture.sessionCourtId(),
                Timestamp.from(now),
                Timestamp.from(now)
        );
        jdbc.update(
                """
                UPDATE match_plans
                SET queue_position = 2, version = version + 1, updated_at = ?
                WHERE id = ?
                """,
                Timestamp.from(now.plusSeconds(1)),
                planId
        );

        List<SessionAuditEvent> events = auditService.listRecent(
                fixture.sessionId(),
                20
        );
        assertThat(events)
                .extracting(SessionAuditEvent::action)
                .contains(
                        "MATCH_PLAYER_REPLACED",
                        "MATCH_PLAN_CREATED",
                        "MATCH_PLAN_REORDERED"
                );
    }

    private Fixture fixture() {
        Instant now = Instant.parse("2026-12-02T05:00:00Z");
        UUID venueId = UUID.randomUUID();
        UUID courtId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        UUID sessionCourtId = UUID.randomUUID();
        UUID playerId = UUID.randomUUID();
        UUID participantId = UUID.randomUUID();
        UUID token = UUID.randomUUID();
        UUID matchId = UUID.randomUUID();

        jdbc.update(
                "INSERT INTO venues (id, name, active, created_at, updated_at) VALUES (?, 'Audit Venue', TRUE, ?, ?)",
                venueId,
                Timestamp.from(now),
                Timestamp.from(now)
        );
        jdbc.update(
                """
                INSERT INTO courts (
                    id, venue_id, name, sport_code, active, created_at, updated_at
                ) VALUES (?, ?, 'Court A', 'BADMINTON', TRUE, ?, ?)
                """,
                courtId,
                venueId,
                Timestamp.from(now),
                Timestamp.from(now)
        );
        insertPlayer(playerId, "Audit Player", now);
        jdbc.update(
                """
                INSERT INTO sessions (
                    id, venue_id, title, sport_code, match_format,
                    planned_start_at, planned_end_at, status, started_at,
                    completed_at, cancelled_at, version, created_at, updated_at
                ) VALUES (?, ?, 'Audit Session', 'BADMINTON', 'DOUBLES', ?, ?,
                          'IN_PROGRESS', ?, NULL, NULL, 0, ?, ?)
                """,
                sessionId,
                venueId,
                Timestamp.from(now),
                Timestamp.from(now.plusSeconds(7200)),
                Timestamp.from(now),
                Timestamp.from(now),
                Timestamp.from(now)
        );
        jdbc.update(
                """
                INSERT INTO session_courts (
                    id, session_id, court_id, status, added_at, version,
                    created_at, updated_at
                ) VALUES (?, ?, ?, 'AVAILABLE', ?, 0, ?, ?)
                """,
                sessionCourtId,
                sessionId,
                courtId,
                Timestamp.from(now),
                Timestamp.from(now),
                Timestamp.from(now)
        );
        insertParticipant(
                participantId,
                sessionId,
                playerId,
                1,
                token,
                "REGISTERED",
                now
        );
        jdbc.update(
                """
                INSERT INTO matches (
                    id, session_id, session_court_id, status, source,
                    winner_team, team_a_score, team_b_score, result_version,
                    created_at, started_at, completed_at, cancelled_at,
                    updated_at, version
                ) VALUES (?, ?, ?, 'CREATED', 'MANUAL', NULL, NULL, NULL, 0,
                          ?, NULL, NULL, NULL, ?, 0)
                """,
                matchId,
                sessionId,
                sessionCourtId,
                Timestamp.from(now),
                Timestamp.from(now)
        );
        return new Fixture(
                sessionId,
                sessionCourtId,
                participantId,
                matchId
        );
    }

    private void insertPlayer(UUID playerId, String name, Instant now) {
        jdbc.update(
                "INSERT INTO players (id, display_name, created_at, updated_at) VALUES (?, ?, ?, ?)",
                playerId,
                name,
                Timestamp.from(now),
                Timestamp.from(now)
        );
    }

    private void insertParticipant(
            UUID participantId,
            UUID sessionId,
            UUID playerId,
            int participantCode,
            UUID token,
            String status,
            Instant now
    ) {
        Timestamp activeTimestamp =
                "WAITING".equals(status) ? Timestamp.from(now) : null;
        jdbc.update(
                """
                INSERT INTO session_participants (
                    id, session_id, player_id, status, joined_at,
                    checked_in_at, waiting_since, paused_at,
                    total_paused_seconds, left_at, version,
                    created_at, updated_at, buddy_pair_id,
                    participant_code, personal_access_token
                ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 0, NULL, 0,
                          ?, ?, NULL, ?, ?)
                """,
                participantId,
                sessionId,
                playerId,
                status,
                Timestamp.from(now),
                activeTimestamp,
                activeTimestamp,
                Timestamp.from(now),
                Timestamp.from(now),
                participantCode,
                token
        );
    }

    private record Fixture(
            UUID sessionId,
            UUID sessionCourtId,
            UUID participantId,
            UUID matchId
    ) {
    }
}
