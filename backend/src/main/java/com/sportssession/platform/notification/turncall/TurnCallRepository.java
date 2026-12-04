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
            LEFT JOIN public.courts c ON c.id = tc.court_id
            JOIN public.players p ON p.id = tc.player_id
            """;

    private final JdbcTemplate jdbc;
    private final DurableTurnCallLedger ledger;

    private boolean durableSchema;

    @org.springframework.beans.factory.annotation.Autowired
    void configureDurableSchema(
            @org.springframework.beans.factory.annotation.Value("${app.turn-call.durable-schema:false}") boolean enabled,
            org.springframework.core.env.Environment environment
    ) {
        if (enabled && !environment.acceptsProfiles(org.springframework.core.env.Profiles.of("notify04-durable-test"))) {
            throw new IllegalStateException("Durable TurnCall schema is restricted to isolated integration tests pending PM approval");
        }
        durableSchema = enabled;
    }

    @org.springframework.beans.factory.annotation.Autowired
    public TurnCallRepository(JdbcTemplate jdbc) { this(jdbc, false); }

    TurnCallRepository(JdbcTemplate jdbc, boolean durableSchema) {
        this.jdbc = jdbc;
        this.ledger = new DurableTurnCallLedger(jdbc);
        this.durableSchema = durableSchema;
    }

    public boolean usesDurableSchema() { return durableSchema; }

    public void reserve(UUID match, Instant now) { if (durableSchema) ledger.reserve(match, now); }
    public void release(UUID match, String reason, Instant now) { if (durableSchema) ledger.release(match, reason, now); }
    public void replaceReservation(UUID match, UUID old, UUID replacement, Instant now) {
        if (durableSchema) ledger.replace(match, old, replacement, now);
    }
    public void recoverAttempts(Instant now) { if (durableSchema) ledger.recover(now); }
    public boolean isAttemptDeliverable(UUID call, int attempt, Instant now) {
        return isDeliverable(call, now) && (!durableSchema || ledger.deliverable(call, attempt, now));
    }
    public void finishAttempt(UUID call, int attempt, String outcome, Instant now) {
        if (durableSchema) ledger.finish(call, attempt, outcome, now);
    }

    public int insertForParticipant(MatchStarted event, UUID participantId) {
        return insertForParticipant(
                event.matchId(),
                event.sessionId(),
                event.courtId(),
                participantId,
                event.occurredAt()
        );
    }

    public int insertForParticipant(
            UUID matchId,
            UUID sessionId,
            UUID courtId,
            UUID participantId,
            Instant occurredAt
    ) {
        UUID callId = UUID.randomUUID();
        int inserted = jdbc.update("""
                INSERT INTO sports_private.turn_calls (
                    id, match_id, session_id, session_participant_id, player_id, court_id,
                    created_at, expires_at, next_reminder_at, reminder_count, updated_at
                )
                SELECT ?, ?, ?, sp.id, sp.player_id, ?, ?, ?, ?, 0, ?
                FROM public.session_participants sp
                WHERE sp.id = ? AND sp.session_id = ?
                ON CONFLICT (match_id, session_participant_id) WHERE cancelled_at IS NULL DO NOTHING
                """, callId, matchId, sessionId, courtId,
                ts(occurredAt), ts(occurredAt.plusSeconds(30)),
                ts(occurredAt), ts(occurredAt),
                participantId, sessionId);
        if (durableSchema && inserted == 1) ledger.initialize(callId);
        return inserted;
    }

    public List<TurnCall> lockDue(Instant now, int limit) {
        return jdbc.query(SELECT_COLUMNS + " WHERE " + (durableSchema ? """
                  EXISTS (SELECT 1 FROM sports_private.turn_call_notification_attempts a
                    WHERE a.turn_call_id=tc.id AND a.generation=1
                      AND a.attempt_number=tc.reminder_count+1 AND a.status='PENDING'
                      AND a.scheduled_at<=?)
                """ : " tc.next_reminder_at <= ? ") + """
                  AND tc.acknowledged_at IS NULL
                  AND tc.arrived_at IS NULL
                  AND tc.cancelled_at IS NULL
                  AND EXISTS (
                    SELECT 1 FROM public.matches m
                    JOIN public.sessions s ON s.id = m.session_id
                    JOIN public.match_participants mp ON mp.match_id = m.id
                    JOIN public.session_participants sp ON sp.id = mp.session_participant_id
                    WHERE m.id = tc.match_id AND s.id = tc.session_id
                      AND sp.id = tc.session_participant_id AND sp.session_id = s.id
                      AND sp.player_id = tc.player_id
                      AND m.status IN ('CREATED', 'PLAYING')
                      AND s.status = 'IN_PROGRESS'
                  )
                  AND tc.reminder_count < 3
                  AND ? < tc.expires_at
                """ + (durableSchema
                    ? " ORDER BY tc.created_at + tc.reminder_count * INTERVAL '10 seconds', tc.id "
                    : " ORDER BY tc.next_reminder_at, tc.id ") + """
                LIMIT ?
                FOR UPDATE OF tc SKIP LOCKED
                """, TurnCallRepository::map, ts(now), ts(now), limit);
    }

    public void markClaimed(UUID id, Instant now, int previousCount) {
        int nextCount = previousCount + 1;
        int updated = jdbc.update("""
                UPDATE sports_private.turn_calls tc
                SET reminder_count = ?,
                    last_reminder_at = ?,
                    next_reminder_at = CASE
                        WHEN ? >= 3 THEN NULL
                        ELSE tc.created_at + (? * INTERVAL '10 seconds')
                    END,
                    updated_at = ?
                WHERE tc.id = ?
                  AND tc.acknowledged_at IS NULL
                  AND tc.arrived_at IS NULL
                  AND tc.cancelled_at IS NULL
                  AND tc.reminder_count = ?
                  AND tc.reminder_count < 3
                """, nextCount, ts(now), nextCount, nextCount, ts(now), id, previousCount);
        if (durableSchema) {
            if (updated != 1) throw new IllegalStateException("Claim lost before ledger write");
            ledger.claim(id, nextCount, now);
        }
    }

    public boolean isDeliverable(UUID id, Instant now) {
        Boolean deliverable = jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1
                    FROM sports_private.turn_calls tc
                    WHERE id = ?
                      AND acknowledged_at IS NULL
                      AND arrived_at IS NULL
                      AND cancelled_at IS NULL
                  AND EXISTS (
                    SELECT 1 FROM public.matches m
                    JOIN public.sessions s ON s.id = m.session_id
                    JOIN public.match_participants mp ON mp.match_id = m.id
                    JOIN public.session_participants sp ON sp.id = mp.session_participant_id
                    WHERE m.id = tc.match_id AND s.id = tc.session_id
                      AND sp.id = tc.session_participant_id AND sp.session_id = s.id
                      AND sp.player_id = tc.player_id
                      AND m.status IN ('CREATED', 'PLAYING')
                      AND s.status = 'IN_PROGRESS'
                  )
                      AND ? < expires_at
                )
                """, Boolean.class, id, ts(now));
        return Boolean.TRUE.equals(deliverable);
    }

    public void cancelByMatchId(UUID matchId, Instant now) {
        jdbc.update("""
                UPDATE sports_private.turn_calls
                SET cancelled_at = COALESCE(cancelled_at, ?), next_reminder_at = NULL, updated_at = ?
                WHERE match_id = ? AND cancelled_at IS NULL
                """, ts(now), ts(now), matchId);
        if (durableSchema) { ledger.suppressCancelled(matchId, "match_id"); }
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
        if (durableSchema) { ledger.suppressCancelled(matchId, "match_id"); }
    }

    // Serialize ACK/ARRIVED against Match replacement and cancellation before touching a call.
    // Match -> Session is the same lock order as existing Match start.
    public void lockAcknowledgementScope(UUID token, UUID callId) {
        List<UUID> matches = jdbc.queryForList("""
                SELECT m.id
                FROM public.matches m
                JOIN sports_private.turn_calls tc ON tc.match_id = m.id
                JOIN public.session_participants sp ON sp.id = tc.session_participant_id
                WHERE tc.id = ? AND sp.personal_access_token = ?
                FOR UPDATE OF m
                """, UUID.class, callId, token);
        if (matches.size() != 1) throw new TurnCallNotFoundException();
        List<UUID> sessions = jdbc.queryForList("""
                SELECT s.id FROM public.sessions s
                JOIN public.matches m ON m.session_id = s.id
                WHERE m.id = ? FOR UPDATE OF s
                """, UUID.class, matches.getFirst());
        if (sessions.size() != 1) throw new TurnCallNotFoundException();
    }

    public int acknowledge(UUID token, UUID callId, Instant now) {
        int updated = jdbc.update("""
                UPDATE sports_private.turn_calls tc
                SET acknowledged_at = COALESCE(tc.acknowledged_at, ?),
                    next_reminder_at = NULL, updated_at = ?
                WHERE tc.id = ?
                  AND tc.session_participant_id = (
                    SELECT sp.id FROM public.session_participants sp WHERE sp.personal_access_token = ?
                  )
                  AND tc.cancelled_at IS NULL
                  AND EXISTS (
                    SELECT 1 FROM public.matches m
                    JOIN public.sessions s ON s.id = m.session_id
                    JOIN public.match_participants mp ON mp.match_id = m.id
                    JOIN public.session_participants sp ON sp.id = mp.session_participant_id
                    WHERE m.id = tc.match_id AND s.id = tc.session_id
                      AND sp.id = tc.session_participant_id AND sp.session_id = s.id
                      AND sp.player_id = tc.player_id
                      AND m.status IN ('CREATED', 'PLAYING')
                      AND s.status = 'IN_PROGRESS'
                  )
                """, ts(now), ts(now), callId, token);
        if (durableSchema && updated == 1) ledger.acknowledge(callId, "ACKNOWLEDGED", now);
        return updated;
    }

    public int arrive(UUID token, UUID callId, Instant now) {
        int updated = jdbc.update("""
                UPDATE sports_private.turn_calls tc
                SET acknowledged_at = COALESCE(tc.acknowledged_at, ?),
                    arrived_at = COALESCE(tc.arrived_at, ?),
                    next_reminder_at = NULL,
                    updated_at = ?
                WHERE tc.id = ?
                  AND tc.session_participant_id = (
                    SELECT sp.id
                    FROM public.session_participants sp
                    WHERE sp.personal_access_token = ?
                  )
                  AND tc.cancelled_at IS NULL
                  AND EXISTS (
                    SELECT 1 FROM public.matches m
                    JOIN public.sessions s ON s.id = m.session_id
                    JOIN public.match_participants mp ON mp.match_id = m.id
                    JOIN public.session_participants sp ON sp.id = mp.session_participant_id
                    WHERE m.id = tc.match_id AND s.id = tc.session_id
                      AND sp.id = tc.session_participant_id AND sp.session_id = s.id
                      AND sp.player_id = tc.player_id
                      AND m.status IN ('CREATED', 'PLAYING')
                      AND s.status = 'IN_PROGRESS'
                  )
                """, ts(now), ts(now), ts(now), callId, token);
        if (durableSchema && updated == 1) ledger.acknowledge(callId, "ARRIVED", now);
        return updated;
    }

    public TurnCall findForToken(UUID token, UUID callId) {
        return jdbc.query(SELECT_COLUMNS + """
                JOIN public.session_participants owner ON owner.id = tc.session_participant_id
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
                JOIN public.session_participants owner ON owner.id = tc.session_participant_id
                JOIN public.matches m ON m.id = tc.match_id
                WHERE owner.personal_access_token = ?
                  AND (
                    m.status = 'CREATED'
                    OR (m.status = 'PLAYING' AND tc.created_at > m.started_at)
                  )
                  AND tc.cancelled_at IS NULL
                ORDER BY tc.created_at DESC, tc.id
                """, TurnCallRepository::map, token);
    }

    public List<TurnCall> findForSession(UUID sessionId) {
        return jdbc.query(SELECT_COLUMNS + """
                JOIN public.matches m ON m.id = tc.match_id
                WHERE tc.session_id = ?
                  AND m.status IN ('CREATED', 'PLAYING')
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

    public List<TurnCall> findActiveForMatch(UUID matchId) {
        return jdbc.query(SELECT_COLUMNS + """
                WHERE tc.match_id = ?
                  AND tc.cancelled_at IS NULL
                ORDER BY tc.created_at ASC, tc.session_participant_id
                """, TurnCallRepository::map, matchId);
    }

    // The physical player row is common across SessionParticipant records.
    // Lock in a globally deterministic order before checking competing allocation.
    public void lockPhysicalPlayers(List<UUID> participantIds) {
        if (participantIds.isEmpty()) return;
        String placeholders = String.join(",", java.util.Collections.nCopies(participantIds.size(), "?"));
        jdbc.queryForList("""
                SELECT p.id FROM public.players p
                WHERE p.id IN (
                    SELECT sp.player_id FROM public.session_participants sp
                    WHERE sp.id IN (""" + placeholders + """
                    )
                )
                ORDER BY p.id FOR UPDATE OF p
                """, UUID.class, participantIds.toArray());
    }

    public boolean existsActiveCallForCourt(UUID courtId, UUID excludedMatchId) {
        if (durableSchema && ledger.reservedCourt(courtId, excludedMatchId)) return true;
        Boolean reserved = jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM public.matches m
                    JOIN public.session_courts sc ON sc.id = m.session_court_id
                    JOIN public.sessions s ON s.id = m.session_id
                    WHERE sc.court_id = ?
                      AND (m.status = 'PLAYING' OR
                        (m.status = 'CREATED' AND s.status = 'IN_PROGRESS' AND EXISTS (
                            SELECT 1 FROM sports_private.turn_calls tc
                            WHERE tc.match_id = m.id AND tc.cancelled_at IS NULL
                        )))
                      AND (CAST(? AS uuid) IS NULL OR m.id <> CAST(? AS uuid))
                )
                """, Boolean.class, courtId, excludedMatchId, excludedMatchId);
        return Boolean.TRUE.equals(reserved);
    }

    public boolean existsActiveCallForParticipant(UUID participantId, UUID excludedMatchId) {
        if (durableSchema && ledger.reservedPlayer(participantId, excludedMatchId)) return true;
        Boolean reserved = jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM public.match_participants mp
                    JOIN public.session_participants sp ON sp.id = mp.session_participant_id
                    JOIN public.matches m ON m.id = mp.match_id
                    JOIN public.sessions s ON s.id = m.session_id
                    WHERE sp.player_id = (SELECT owner.player_id
                        FROM public.session_participants owner WHERE owner.id = ?)
                      AND (m.status = 'PLAYING' OR
                        (m.status = 'CREATED' AND s.status = 'IN_PROGRESS' AND EXISTS (
                            SELECT 1 FROM sports_private.turn_calls tc
                            WHERE tc.match_id = m.id AND tc.cancelled_at IS NULL
                        )))
                      AND (CAST(? AS uuid) IS NULL OR m.id <> CAST(? AS uuid))
                )
                """, Boolean.class, participantId, excludedMatchId, excludedMatchId);
        return Boolean.TRUE.equals(reserved);
    }

    public boolean existsActiveCallForSession(UUID sessionId) {
        Boolean calling = jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1
                    FROM sports_private.turn_calls tc
                    JOIN public.matches m ON m.id = tc.match_id
                    WHERE tc.session_id = ?
                      AND m.status = 'CREATED'
                      AND tc.cancelled_at IS NULL
                )
                """, Boolean.class, sessionId);
        return Boolean.TRUE.equals(calling);
    }

    public void cancelBySessionId(UUID sessionId, Instant now) {
        jdbc.update("""
                UPDATE sports_private.turn_calls
                SET cancelled_at = COALESCE(cancelled_at, ?),
                    next_reminder_at = NULL,
                    updated_at = ?
                WHERE session_id = ?
                  AND cancelled_at IS NULL
                """, ts(now), ts(now), sessionId);
        if (durableSchema) { ledger.suppressCancelled(sessionId, "session_id"); ledger.releaseSession(sessionId, now); }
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
