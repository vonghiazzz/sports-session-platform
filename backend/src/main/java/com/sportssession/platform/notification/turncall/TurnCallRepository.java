package com.sportssession.platform.notification.turncall;

import com.sportssession.platform.match.application.MatchStarted;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Repository
public class TurnCallRepository {
    private static final String SELECT_COLUMNS = """
            SELECT tc.id, tc.match_id, tc.session_id, tc.session_participant_id, tc.player_id,
                   tc.court_id, c.name AS court_name, p.display_name AS player_display_name,
                   tc.created_at, tc.acknowledged_at, tc.arrived_at, tc.expires_at,
                   tc.next_reminder_at, tc.reminder_count, tc.last_reminder_at,
                   tc.cancelled_at, tc.updated_at
            FROM sports_private.turn_calls tc
            LEFT JOIN courts c ON c.id = tc.court_id
            JOIN players p ON p.id = tc.player_id
            """;

    private final JdbcTemplate jdbc;

    public TurnCallRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void insertForParticipant(MatchStarted event, UUID participantId) {
        insertForParticipant(
                event.matchId(),
                event.sessionId(),
                event.courtId(),
                participantId,
                event.occurredAt()
        );
    }

    public void insertForParticipant(
            UUID matchId,
            UUID sessionId,
            UUID courtId,
            UUID participantId,
            Instant occurredAt
    ) {
        jdbc.update("""
                INSERT INTO sports_private.turn_calls (
                    id, match_id, session_id, session_participant_id, player_id, court_id,
                    created_at, expires_at, next_reminder_at, reminder_count, updated_at
                )
                SELECT ?, ?, ?, sp.id, sp.player_id, ?, ?, ?, ?, 0, ?
                FROM session_participants sp
                WHERE sp.id = ? AND sp.session_id = ?
                ON CONFLICT (match_id, session_participant_id) DO NOTHING
                """, UUID.randomUUID(), matchId, sessionId, courtId,
                ts(occurredAt), ts(occurredAt.plusSeconds(30)),
                ts(occurredAt), ts(occurredAt),
                participantId, sessionId);
    }

    public List<TurnCall> lockDue(Instant now, int limit) {
        return jdbc.query(SELECT_COLUMNS + """
                WHERE tc.next_reminder_at <= ?
                  AND tc.acknowledged_at IS NULL
                  AND tc.arrived_at IS NULL
                  AND tc.cancelled_at IS NULL
                  AND tc.reminder_count < 3
                  AND ? < tc.expires_at
                  AND EXISTS (
                    SELECT 1 FROM matches m JOIN sessions s ON s.id = m.session_id
                    WHERE m.id = tc.match_id AND m.session_id = tc.session_id
                      AND m.status = 'PLAYING' AND s.status = 'IN_PROGRESS'
                  )
                ORDER BY tc.next_reminder_at, tc.id
                LIMIT ?
                FOR UPDATE OF tc SKIP LOCKED
                """, TurnCallRepository::map, ts(now), ts(now), limit);
    }

    public void markClaimed(TurnCall claimed) {
        jdbc.update("""
                UPDATE sports_private.turn_calls
                SET reminder_count = ?, last_reminder_at = ?, next_reminder_at = ?, updated_at = ?
                WHERE id = ?
                """, claimed.reminderCount(), ts(claimed.lastReminderAt()),
                ts(claimed.nextReminderAt()), ts(claimed.updatedAt()), claimed.id());
    }

    public List<TurnCall> lockExpired(Instant now, int limit) {
        return jdbc.query(SELECT_COLUMNS + """
                WHERE tc.next_reminder_at IS NOT NULL AND tc.expires_at <= ?
                ORDER BY tc.expires_at, tc.id
                LIMIT ?
                FOR UPDATE OF tc SKIP LOCKED
                """, TurnCallRepository::map, ts(now), limit);
    }

    public void clearSchedule(UUID id, Instant now) {
        jdbc.update("""
                UPDATE sports_private.turn_calls
                SET next_reminder_at = NULL, updated_at = ?
                WHERE id = ?
                """, ts(now), id);
    }

    public boolean isDeliverable(TurnCall claimed, Instant now) {
        if (claimed.reminderCount() < 1 || claimed.reminderCount() > 3
                || !now.isBefore(claimed.createdAt().plusSeconds(claimed.reminderCount() * 10L))) {
            return false;
        }
        Boolean deliverable = jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM sports_private.turn_calls tc
                    WHERE tc.id = ? AND tc.expires_at = ? AND tc.reminder_count = ?
                      AND tc.acknowledged_at IS NULL AND tc.arrived_at IS NULL
                      AND tc.cancelled_at IS NULL AND ? < tc.expires_at
                  AND EXISTS (
                    SELECT 1 FROM matches m JOIN sessions s ON s.id = m.session_id
                    WHERE m.id = tc.match_id AND m.session_id = tc.session_id
                      AND m.status = 'PLAYING' AND s.status = 'IN_PROGRESS'
                  )
                )
                """, Boolean.class, claimed.id(), ts(claimed.expiresAt()), claimed.reminderCount(), ts(now));
        return Boolean.TRUE.equals(deliverable);
    }

    public int resend(UUID sessionId, UUID callId, Instant expectedExpiresAt, Instant now) {
        // CAS on the observed generation; ACK/arrival/cancel and concurrent resend cannot reset it.
        return jdbc.update("""
                UPDATE sports_private.turn_calls tc
                SET created_at = ?, expires_at = ?, next_reminder_at = ?, reminder_count = 0,
                    last_reminder_at = NULL, updated_at = ?
                WHERE tc.id = ? AND tc.session_id = ? AND tc.expires_at = ?
                  AND tc.created_at < ?
                  AND tc.acknowledged_at IS NULL AND tc.arrived_at IS NULL AND tc.cancelled_at IS NULL
                  AND EXISTS (
                    SELECT 1 FROM matches m JOIN sessions s ON s.id = m.session_id
                    WHERE m.id = tc.match_id AND m.session_id = tc.session_id
                      AND m.status = 'PLAYING' AND s.status = 'IN_PROGRESS'
                  )
                """, ts(now), ts(now.plusSeconds(30)), ts(now), ts(now),
                callId, sessionId, ts(expectedExpiresAt), ts(now));
    }

    public void cancelByMatchId(UUID matchId, Instant now) {
        jdbc.update("""
                UPDATE sports_private.turn_calls
                SET cancelled_at = COALESCE(cancelled_at, ?), next_reminder_at = NULL, updated_at = ?
                WHERE match_id = ? AND cancelled_at IS NULL
                """, ts(now), ts(now), matchId);
    }

    public void cancelByMatchParticipant(
            UUID matchId,
            UUID sessionParticipantId,
            Instant now
    ) {
        jdbc.update("""
                UPDATE sports_private.turn_calls
                SET cancelled_at = COALESCE(cancelled_at, ?),
                    next_reminder_at = NULL,
                    updated_at = ?
                WHERE match_id = ?
                  AND session_participant_id = ?
                  AND cancelled_at IS NULL
                """, ts(now), ts(now), matchId, sessionParticipantId);
    }

    public int acknowledge(UUID token, UUID callId, Instant now) {
        return jdbc.update("""
                UPDATE sports_private.turn_calls tc
                SET acknowledged_at = COALESCE(tc.acknowledged_at, ?),
                    next_reminder_at = NULL, updated_at = ?
                WHERE tc.id = ?
                  AND tc.session_participant_id = (
                    SELECT sp.id FROM session_participants sp WHERE sp.personal_access_token = ?
                  )
                  AND tc.cancelled_at IS NULL
                  AND EXISTS (
                    SELECT 1 FROM matches m JOIN sessions s ON s.id = m.session_id
                    WHERE m.id = tc.match_id AND m.session_id = tc.session_id
                      AND m.status = 'PLAYING' AND s.status = 'IN_PROGRESS'
                  )
                """, ts(now), ts(now), callId, token);
    }

    public int arrive(UUID sessionId, UUID callId, Instant now) {
        return jdbc.update("""
                UPDATE sports_private.turn_calls
                SET arrived_at = COALESCE(arrived_at, ?), next_reminder_at = NULL, updated_at = ?
                WHERE id = ? AND session_id = ? AND cancelled_at IS NULL
                """, ts(now), ts(now), callId, sessionId);
    }

    public TurnCall findForToken(UUID token, UUID callId) {
        return jdbc.query(SELECT_COLUMNS + """
                JOIN session_participants owner ON owner.id = tc.session_participant_id
                WHERE tc.id = ? AND owner.personal_access_token = ?
                """, TurnCallRepository::map, callId, token).stream()
                .findFirst().orElseThrow(TurnCallNotFoundException::new);
    }

    public TurnCall findForSession(UUID sessionId, UUID callId) {
        return jdbc.query(SELECT_COLUMNS + " WHERE tc.id = ? AND tc.session_id = ?",
                TurnCallRepository::map, callId, sessionId).stream()
                .findFirst().orElseThrow(TurnCallNotFoundException::new);
    }

    public List<TurnCall> findForToken(UUID token) {
        return jdbc.query(SELECT_COLUMNS + """
                JOIN session_participants owner ON owner.id = tc.session_participant_id
                JOIN matches m ON m.id = tc.match_id
                JOIN sessions s ON s.id = tc.session_id
                WHERE owner.personal_access_token = ?
                  AND m.status = 'PLAYING' AND s.status = 'IN_PROGRESS'
                  AND tc.cancelled_at IS NULL
                ORDER BY tc.created_at DESC, tc.id
                """, TurnCallRepository::map, token);
    }

    public List<TurnCall> findForSession(UUID sessionId) {
        return jdbc.query(SELECT_COLUMNS + """
                JOIN matches m ON m.id = tc.match_id
                JOIN sessions s ON s.id = tc.session_id
                WHERE tc.session_id = ?
                  AND m.status = 'PLAYING' AND s.status = 'IN_PROGRESS'
                  AND tc.cancelled_at IS NULL
                ORDER BY tc.created_at DESC, tc.session_participant_id
                """, TurnCallRepository::map, sessionId);
    }

    public List<TurnCall> findForMatch(UUID matchId) {
        return jdbc.query(SELECT_COLUMNS + """
                WHERE tc.match_id = ?
                ORDER BY tc.created_at ASC, tc.session_participant_id
                """, TurnCallRepository::map, matchId);
    }

    private static TurnCall map(ResultSet rs, int rowNumber) throws SQLException {
        return new TurnCall(
                rs.getObject("id", UUID.class), rs.getObject("match_id", UUID.class),
                rs.getObject("session_id", UUID.class), rs.getObject("session_participant_id", UUID.class),
                rs.getObject("player_id", UUID.class), rs.getObject("court_id", UUID.class),
                rs.getString("court_name"), rs.getString("player_display_name"),
                instant(rs, "created_at"), instant(rs, "acknowledged_at"),
                instant(rs, "arrived_at"), instant(rs, "expires_at"),
                instant(rs, "next_reminder_at"), rs.getInt("reminder_count"),
                instant(rs, "last_reminder_at"), instant(rs, "cancelled_at"),
                instant(rs, "updated_at"));
    }

    private static Instant instant(ResultSet rs, String name) throws SQLException {
        Timestamp value = rs.getTimestamp(name);
        return value == null ? null : value.toInstant();
    }

    private static Timestamp ts(Instant value) {
        return value == null ? null : Timestamp.from(value);
    }
}
