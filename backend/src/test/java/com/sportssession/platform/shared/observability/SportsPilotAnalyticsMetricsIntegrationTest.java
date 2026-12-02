package com.sportssession.platform.shared.observability;

import com.sportssession.platform.support.PostgreSqlIntegrationTest;
import io.micrometer.core.instrument.MeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class SportsPilotAnalyticsMetricsIntegrationTest extends PostgreSqlIntegrationTest {

    @Autowired JdbcTemplate jdbc;
    @Autowired MeterRegistry registry;

    @Test
    void exposesPrivacyMinimizedAggregatePilotMetricsFromAuthoritativeTables() {
        Instant startedAt = Instant.parse("2026-12-02T10:00:00Z");
        Instant completedAt = startedAt.plusSeconds(3600);
        UUID venueId = UUID.randomUUID();
        UUID courtId = UUID.randomUUID();
        UUID playerId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        UUID emptySessionId = UUID.randomUUID();
        UUID participantId = UUID.randomUUID();
        UUID sessionCourtId = UUID.randomUUID();
        UUID matchId = UUID.randomUUID();

        jdbc.update("""
                INSERT INTO venues (id, name, active, created_at, updated_at)
                VALUES (?, 'Pilot Metrics Venue', TRUE, ?, ?)
                """, venueId, Timestamp.from(startedAt), Timestamp.from(startedAt));
        jdbc.update("""
                INSERT INTO courts (
                    id, venue_id, name, sport_code, active, created_at, updated_at
                ) VALUES (?, ?, 'Court 1', 'BADMINTON', TRUE, ?, ?)
                """, courtId, venueId, Timestamp.from(startedAt), Timestamp.from(startedAt));
        jdbc.update("""
                INSERT INTO players (id, display_name, created_at, updated_at)
                VALUES (?, 'Pilot Aggregate Player', ?, ?)
                """, playerId, Timestamp.from(startedAt), Timestamp.from(startedAt));
        jdbc.update("""
                INSERT INTO sessions (
                    id, venue_id, title, sport_code, match_format,
                    planned_start_at, planned_end_at, status, started_at,
                    completed_at, cancelled_at, version, created_at, updated_at
                ) VALUES (?, ?, 'Pilot Aggregate Session', 'BADMINTON', 'DOUBLES',
                          ?, ?, 'COMPLETED', ?, ?, NULL, 0, ?, ?)
                """,
                sessionId,
                venueId,
                Timestamp.from(startedAt),
                Timestamp.from(completedAt),
                Timestamp.from(startedAt),
                Timestamp.from(completedAt),
                Timestamp.from(startedAt),
                Timestamp.from(completedAt));
        jdbc.update("""
                INSERT INTO sessions (
                    id, venue_id, title, sport_code, match_format,
                    planned_start_at, planned_end_at, status, started_at,
                    completed_at, cancelled_at, version, created_at, updated_at
                ) VALUES (?, ?, 'Empty Pilot Session', 'BADMINTON', 'DOUBLES',
                          ?, ?, 'PLANNED', NULL, NULL, NULL, 0, ?, ?)
                """,
                emptySessionId,
                venueId,
                Timestamp.from(startedAt),
                Timestamp.from(completedAt),
                Timestamp.from(startedAt),
                Timestamp.from(startedAt));
        jdbc.update("""
                INSERT INTO session_participants (
                    id, session_id, player_id, status, joined_at,
                    checked_in_at, waiting_since, paused_at,
                    total_paused_seconds, left_at, version,
                    created_at, updated_at, buddy_pair_id,
                    participant_code, personal_access_token
                ) VALUES (?, ?, ?, 'REGISTERED', ?, NULL, NULL, NULL,
                          0, NULL, 0, ?, ?, NULL, 1, ?)
                """,
                participantId,
                sessionId,
                playerId,
                Timestamp.from(startedAt),
                Timestamp.from(startedAt),
                Timestamp.from(startedAt),
                UUID.randomUUID());
        jdbc.update("""
                INSERT INTO session_courts (
                    id, session_id, court_id, status, added_at,
                    version, created_at, updated_at
                ) VALUES (?, ?, ?, 'AVAILABLE', ?, 0, ?, ?)
                """,
                sessionCourtId,
                sessionId,
                courtId,
                Timestamp.from(startedAt),
                Timestamp.from(startedAt),
                Timestamp.from(completedAt));
        jdbc.update("""
                INSERT INTO matches (
                    id, session_id, session_court_id, status, source,
                    winner_team, team_a_score, team_b_score, result_version,
                    created_at, started_at, completed_at, cancelled_at,
                    updated_at, version
                ) VALUES (?, ?, ?, 'COMPLETED', 'MANUAL', 'A', 21, 15, 1,
                          ?, ?, ?, NULL, ?, 0)
                """,
                matchId,
                sessionId,
                sessionCourtId,
                Timestamp.from(startedAt),
                Timestamp.from(startedAt.plusSeconds(300)),
                Timestamp.from(startedAt.plusSeconds(1200)),
                Timestamp.from(startedAt.plusSeconds(1200)));
        jdbc.update("""
                INSERT INTO sports_private.turn_calls (
                    id, match_id, session_id, session_participant_id,
                    player_id, court_id, created_at, acknowledged_at,
                    arrived_at, expires_at, next_reminder_at,
                    reminder_count, last_reminder_at, cancelled_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, 0, NULL, NULL, ?)
                """,
                UUID.randomUUID(),
                matchId,
                sessionId,
                participantId,
                playerId,
                courtId,
                Timestamp.from(startedAt.plusSeconds(300)),
                Timestamp.from(startedAt.plusSeconds(310)),
                Timestamp.from(startedAt.plusSeconds(330)),
                Timestamp.from(startedAt.plusSeconds(310)));
        jdbc.update("""
                INSERT INTO session_finances (session_id, closed_at)
                VALUES (?, ?)
                """, sessionId, Timestamp.from(completedAt));

        assertThat(gauge("sports.pilot.sessions.total")).isEqualTo(2.0);
        assertThat(gauge("sports.pilot.sessions.completed")).isEqualTo(1.0);
        assertThat(gauge("sports.pilot.participant_entries.total")).isEqualTo(1.0);
        assertThat(gauge("sports.pilot.matches.completed")).isEqualTo(1.0);
        assertThat(gauge("sports.pilot.players_per_session.avg")).isEqualTo(0.5);
        assertThat(gauge("sports.pilot.session_duration_seconds.avg")).isEqualTo(3600.0);
        assertThat(gauge("sports.pilot.turn_calls.total")).isEqualTo(1.0);
        assertThat(gauge("sports.pilot.turn_calls.acknowledged")).isEqualTo(1.0);
        assertThat(gauge("sports.pilot.finance_ledgers.closed")).isEqualTo(1.0);
        assertThat(gauge("sports.pilot.finance_outstanding_amount")).isZero();
    }

    private double gauge(String name) {
        return registry.get(name).gauge().value();
    }
}
