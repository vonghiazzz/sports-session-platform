package com.sportssession.platform.notification.turncall;

import com.sportssession.platform.match.domain.MatchResourceConflictException;
import org.springframework.jdbc.core.JdbcTemplate;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;

/** SQL for the proposed durable schema. Never creates schema or falls back to V18. */
final class DurableTurnCallLedger {
    private final JdbcTemplate jdbc;

    DurableTurnCallLedger(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    private static Timestamp ts(Instant time) { return Timestamp.from(time); }

    void reserve(UUID match, Instant now) {
        jdbc.update("""
                INSERT INTO sports_private.match_call_reservations
                    (match_id,session_id,session_court_id,court_id,reserved_at)
                SELECT m.id,m.session_id,m.session_court_id,sc.court_id,?
                FROM public.matches m JOIN public.session_courts sc ON sc.id=m.session_court_id
                WHERE m.id=? AND m.status='CREATED'
                ON CONFLICT (match_id) DO NOTHING
                """, ts(now), match);
        if (!lockActiveParent(match)) throw new MatchResourceConflictException("Missing active call reservation");
        jdbc.update("""
                INSERT INTO sports_private.match_call_reservation_participants
                    (reservation_id,match_id,session_id,session_participant_id,player_id,reserved_at)
                SELECT gen_random_uuid(),r.match_id,r.session_id,sp.id,sp.player_id,?
                FROM sports_private.match_call_reservations r
                JOIN public.match_participants mp ON mp.match_id=r.match_id
                JOIN public.session_participants sp ON sp.id=mp.session_participant_id
                WHERE r.match_id=? AND r.released_at IS NULL
                  AND NOT EXISTS (SELECT 1 FROM sports_private.match_call_reservation_participants p
                      WHERE p.match_id=r.match_id AND p.session_participant_id=sp.id AND p.released_at IS NULL)
                """, ts(now), match);
    }

    boolean reservedCourt(UUID court, UUID excludedMatch) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM sports_private.match_call_reservations
                  WHERE court_id=? AND released_at IS NULL
                    AND (CAST(? AS uuid) IS NULL OR match_id<>CAST(? AS uuid)))
                """, Boolean.class, court, excludedMatch, excludedMatch));
    }

    boolean reservedPlayer(UUID participant, UUID excludedMatch) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM sports_private.match_call_reservation_participants
                  WHERE player_id=(SELECT player_id FROM public.session_participants WHERE id=?)
                    AND released_at IS NULL
                    AND (CAST(? AS uuid) IS NULL OR match_id<>CAST(? AS uuid)))
                """, Boolean.class, participant, excludedMatch, excludedMatch));
    }

    boolean lockActiveParent(UUID match) {
        return !jdbc.queryForList("""
                SELECT match_id FROM sports_private.match_call_reservations
                WHERE match_id=? AND released_at IS NULL FOR UPDATE
                """, UUID.class, match).isEmpty();
    }

    void replace(UUID match, UUID previous, UUID replacement, Instant now) {
        if (!lockActiveParent(match)) {
            String state = jdbc.queryForObject("SELECT status FROM public.matches WHERE id=?", String.class, match);
            if ("CREATED".equals(state)) throw new MatchResourceConflictException("Missing active call reservation");
            return; // post-PLAYING replacement has no CALLING reservation
        }
        if (jdbc.update("""
                UPDATE sports_private.match_call_reservation_participants
                SET released_at=?, release_reason='REPLACED'
                WHERE match_id=? AND session_participant_id=? AND released_at IS NULL
                """, ts(now), match, previous) != 1) {
            throw new MatchResourceConflictException("Missing previous participant reservation");
        }
        if (jdbc.update("""
                INSERT INTO sports_private.match_call_reservation_participants
                    (reservation_id,match_id,session_id,session_participant_id,player_id,reserved_at)
                SELECT gen_random_uuid(),r.match_id,r.session_id,sp.id,sp.player_id,?
                FROM sports_private.match_call_reservations r
                JOIN public.session_participants sp ON sp.session_id=r.session_id
                WHERE r.match_id=? AND r.released_at IS NULL AND sp.id=?
                """, ts(now), match, replacement) != 1) {
            throw new MatchResourceConflictException("Missing replacement participant reservation");
        }
    }

    void release(UUID match, String reason, Instant now) {
        if (!lockActiveParent(match)) {
            if ("STARTED".equals(reason)) throw new MatchResourceConflictException("Missing active call reservation");
            return;
        }
        jdbc.update("""
                UPDATE sports_private.match_call_reservation_participants
                SET released_at=?,release_reason=? WHERE match_id=? AND released_at IS NULL
                """, ts(now), reason, match);
        jdbc.update("""
                UPDATE sports_private.match_call_reservations
                SET released_at=?,release_reason=? WHERE match_id=? AND released_at IS NULL
                """, ts(now), reason, match);
    }

    void releaseSession(UUID session, Instant now) {
        // Session row already locked by caller; do not acquire Match locks in reverse order.
        for (UUID match : jdbc.queryForList("""
                SELECT match_id FROM sports_private.match_call_reservations
                WHERE session_id=? AND released_at IS NULL ORDER BY match_id FOR UPDATE
                """, UUID.class, session)) release(match, "CANCELLED", now);
    }

    void initialize(UUID call) {
        jdbc.update("""
                INSERT INTO sports_private.turn_call_notification_generations
                    (turn_call_id,generation,reason,actor_type,idempotency_key,created_at)
                SELECT id,1,'INITIAL_CALL','SYSTEM',gen_random_uuid(),created_at
                FROM sports_private.turn_calls WHERE id=?
                """, call);
        jdbc.update("""
                INSERT INTO sports_private.turn_call_notification_attempts
                    (turn_call_id,generation,attempt_number,scheduled_at)
                SELECT tc.id,1,n,tc.created_at + ((n-1)*interval '10 seconds')
                FROM sports_private.turn_calls tc CROSS JOIN generate_series(1,3) n WHERE tc.id=?
                """, call);
    }

    void acknowledge(UUID call, String action, Instant now) {
        // One logical audit action per call, not one row per duplicate HTTP delivery.
        UUID key = UUID.nameUUIDFromBytes((call + ":" + action).getBytes(java.nio.charset.StandardCharsets.UTF_8));
        jdbc.update("""
                INSERT INTO sports_private.turn_call_acknowledgements
                    (id,turn_call_id,match_id,session_id,session_participant_id,actor_type,actor_ref,action,idempotency_key,occurred_at)
                SELECT gen_random_uuid(),id,match_id,session_id,session_participant_id,
                    'PLAYER',session_participant_id,?,?,?
                FROM sports_private.turn_calls WHERE id=?
                ON CONFLICT (turn_call_id,idempotency_key) DO NOTHING
                """, action, key, ts(now), call);
        suppressCall(call);
    }

    void suppressCall(UUID call) {
        jdbc.update("""
                UPDATE sports_private.turn_call_notification_attempts SET status='SUPPRESSED'
                WHERE turn_call_id=? AND status IN ('PENDING','CLAIMED')
                """, call);
    }

    void suppressCancelled(UUID scope, String column) {
        // column is selected only by private repository call sites.
        if (!java.util.Set.of("match_id","session_id").contains(column)) throw new IllegalArgumentException("scope");
        jdbc.update("""
                UPDATE sports_private.turn_call_notification_attempts a SET status='SUPPRESSED'
                FROM sports_private.turn_calls tc WHERE tc.id=a.turn_call_id
                  AND tc.cancelled_at IS NOT NULL AND a.status IN ('PENDING','CLAIMED')
                  AND tc.""" + column + "=?", scope);
    }

    void recover(Instant now) {
        // Unknown outcome is consumed, never resent. No fourth slot can be created.
        jdbc.update("""
                UPDATE sports_private.turn_call_notification_attempts
                SET status='FAILED',failed_at=?,failure_code='UNKNOWN_AFTER_CLAIM'
                WHERE status='CLAIMED' AND claim_expires_at<=?
                """, ts(now), ts(now));
        jdbc.update("""
                UPDATE sports_private.turn_call_notification_attempts a SET status='SUPPRESSED'
                FROM sports_private.turn_calls tc WHERE tc.id=a.turn_call_id AND a.status='PENDING'
                AND (tc.expires_at<=? OR tc.cancelled_at IS NOT NULL OR tc.acknowledged_at IS NOT NULL)
                """, ts(now));
    }

    void claim(UUID call, int attempt, Instant now) {
        if (jdbc.update("""
                UPDATE sports_private.turn_call_notification_attempts
                SET status='CLAIMED',claim_token=gen_random_uuid(),claimed_at=?,claim_expires_at=?
                WHERE turn_call_id=? AND generation=1 AND attempt_number=? AND status='PENDING'
                  AND scheduled_at<=?
                """, ts(now), ts(now.plusSeconds(30)), call, attempt, ts(now)) != 1) {
            throw new IllegalStateException("Missing or consumed durable notification attempt");
        }
    }

    boolean deliverable(UUID call, int attempt, Instant now) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM sports_private.turn_call_notification_attempts
                    WHERE turn_call_id=? AND generation=1 AND attempt_number=? AND status='CLAIMED'
                    AND claim_expires_at>?)
                """, Boolean.class, call, attempt, ts(now)));
    }

    void finish(UUID call, int attempt, String outcome, Instant now) {
        if ("DELIVERED".equals(outcome)) {
            jdbc.update("""
                    UPDATE sports_private.turn_call_notification_attempts SET status='DELIVERED',delivered_at=?
                    WHERE turn_call_id=? AND generation=1 AND attempt_number=? AND status='CLAIMED'
                    """, ts(now), call, attempt);
        } else if ("SUPPRESSED_OR_EXPIRED".equals(outcome)) {
            jdbc.update("""
                    UPDATE sports_private.turn_call_notification_attempts SET status='SUPPRESSED'
                    WHERE turn_call_id=? AND generation=1 AND attempt_number=? AND status='CLAIMED'
                    """, call, attempt);
        } else {
            jdbc.update("""
                    UPDATE sports_private.turn_call_notification_attempts
                    SET status='FAILED',failed_at=?,failure_code=?
                    WHERE turn_call_id=? AND generation=1 AND attempt_number=? AND status='CLAIMED'
                    """, ts(now), outcome, call, attempt);
        }
    }
}
