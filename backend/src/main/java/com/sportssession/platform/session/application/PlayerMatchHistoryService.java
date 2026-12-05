package com.sportssession.platform.session.application;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.sportssession.platform.session.domain.SessionParticipant;
import org.springframework.jdbc.core.ResultSetExtractor;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class PlayerMatchHistoryService {
    private final SessionService sessions;
    private final NamedParameterJdbcTemplate jdbc;

    private static final String HISTORY = """
            WITH eligible AS (
                SELECT m.*, min(mp.team_side) AS own_side, count(*) AS own_count
                FROM matches m
                JOIN match_participants mp ON mp.match_id = m.id
                JOIN session_participants own ON own.id = mp.session_participant_id
                    AND own.session_id = m.session_id
                WHERE m.session_id = :session AND own.id = :participant
                    AND m.status = 'COMPLETED'
                GROUP BY m.id
            ), stats AS (
                SELECT count(*) AS total, count(*) FILTER (WHERE winner_team = own_side) AS wins,
                    count(*) FILTER (WHERE own_count <> 1 OR own_side NOT IN ('A','B')
                        OR winner_team IS NULL OR winner_team NOT IN ('A','B')
                        OR started_at IS NULL OR completed_at IS NULL OR completed_at < started_at
                        OR NOT EXISTS (SELECT 1 FROM session_courts sc
                            WHERE sc.id = eligible.session_court_id AND sc.session_id = eligible.session_id)
                        OR (SELECT count(*) FROM match_participants roster
                            JOIN session_participants sp ON sp.id = roster.session_participant_id
                                AND sp.session_id = eligible.session_id
                            JOIN players p ON p.id = sp.player_id
                            WHERE roster.match_id = eligible.id) <> 4
                        OR (team_a_score IS NULL) <> (team_b_score IS NULL)
                        OR team_a_score < 0 OR team_b_score < 0
                        OR (team_a_score IS NOT NULL AND
                            ((winner_team = 'A' AND team_a_score <= team_b_score)
                             OR (winner_team = 'B' AND team_b_score <= team_a_score)))) AS invalid
                FROM eligible
            ), page AS (
                SELECT * FROM eligible ORDER BY completed_at DESC, id DESC
                LIMIT :size OFFSET :offset
            )
            SELECT stats.total, stats.wins, stats.invalid, page.id AS match_id,
                page.own_side, page.winner_team, page.started_at, page.completed_at,
                page.team_a_score, page.team_b_score, c.name AS court_name,
                mp.team_side, mp.team_slot, sp.id AS participant_id,
                sp.participant_code, p.display_name
            FROM stats LEFT JOIN page ON true
            LEFT JOIN session_courts sc ON sc.id = page.session_court_id
                AND sc.session_id = page.session_id
            LEFT JOIN courts c ON c.id = sc.court_id
            LEFT JOIN match_participants mp ON mp.match_id = page.id
            LEFT JOIN session_participants sp ON sp.id = mp.session_participant_id
                AND sp.session_id = page.session_id
            LEFT JOIN players p ON p.id = sp.player_id
            ORDER BY page.completed_at DESC, page.id DESC, mp.team_side, mp.team_slot
            """;

    public PlayerMatchHistoryService(SessionService sessions, NamedParameterJdbcTemplate jdbc) {
        this.sessions = sessions;
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public History get(UUID token, int page, int size) {
        if (page < 0 || size < 1 || size > 50 || (long) page * size > 10_000) {
            throw new IllegalArgumentException("Invalid history pagination");
        }
        SessionParticipant participant = sessions.resolvePlayerSessionAccess(token);
        return jdbc.query(HISTORY, Map.of(
                "session", participant.sessionId(), "participant", participant.id(),
                "size", size, "offset", page * size),
                (ResultSetExtractor<History>) rs -> read(rs, participant.id(), page, size));
    }

    private static History read(ResultSet rs, UUID ownId, int page, int size) throws SQLException {
        if (!rs.next()) throw invalid();
        long total = rs.getLong("total");
        long wins = rs.getLong("wins");
        if (rs.getLong("invalid") != 0 || wins > total) throw invalid();
        BigDecimal rate = total == 0 ? null : BigDecimal.valueOf(wins)
                .multiply(BigDecimal.valueOf(100))
                .divide(BigDecimal.valueOf(total), 1, RoundingMode.HALF_UP);
        List<Item> items = new ArrayList<>();
        Roster roster = null;
        do {
            UUID matchId = rs.getObject("match_id", UUID.class);
            if (matchId == null) continue;
            if (roster == null || !roster.id.equals(matchId)) {
                if (roster != null) items.add(roster.finish());
                roster = new Roster(rs, matchId);
            }
            roster.add(rs, ownId);
        } while (rs.next());
        if (roster != null) items.add(roster.finish());
        if (items.size() != Math.min(size, Math.max(0L, total - (long) page * size))) throw invalid();
        return new History(new Summary(total, wins, total - wins, rate),
                page, size, total, total / size + (total % size == 0 ? 0 : 1),
                List.copyOf(items));
    }

    private static IllegalStateException invalid() {
        return new IllegalStateException("Invalid completed match history evidence");
    }

    private static final class Roster {
        final UUID id;
        final String side;
        final String court;
        final Instant start;
        final Instant end;
        final String outcome;
        final Score score;
        final Set<UUID> members = new HashSet<>();
        final Set<String> slots = new HashSet<>();
        final List<Person> teammates = new ArrayList<>();
        final List<Person> opponents = new ArrayList<>();
        boolean self;

        Roster(ResultSet rs, UUID id) throws SQLException {
            this.id = id;
            side = rs.getString("own_side");
            court = rs.getString("court_name");
            if (court == null || side == null) throw invalid();
            start = rs.getTimestamp("started_at").toInstant();
            end = rs.getTimestamp("completed_at").toInstant();
            outcome = side.equals(rs.getString("winner_team")) ? "WIN" : "LOSS";
            Integer a = rs.getObject("team_a_score", Integer.class);
            Integer b = rs.getObject("team_b_score", Integer.class);
            score = a == null ? null : side.equals("A") ? new Score(a, b) : new Score(b, a);
        }

        void add(ResultSet rs, UUID ownId) throws SQLException {
            UUID participant = rs.getObject("participant_id", UUID.class);
            String team = rs.getString("team_side");
            int slot = rs.getInt("team_slot");
            int code = rs.getInt("participant_code");
            String name = rs.getString("display_name");
            if (participant == null || name == null || code <= 0
                    || !("A".equals(team) || "B".equals(team)) || slot < 1 || slot > 2
                    || !members.add(participant) || !slots.add(team + slot)) throw invalid();
            if (participant.equals(ownId)) {
                if (!side.equals(team)) throw invalid();
                self = true;
            } else {
                (side.equals(team) ? teammates : opponents).add(new Person(name, code));
            }
        }

        Item finish() {
            if (!self || members.size() != 4 || teammates.size() != 1 || opponents.size() != 2) {
                throw invalid();
            }
            return new Item(id, court, start, end, List.copyOf(teammates),
                    List.copyOf(opponents), outcome, score);
        }
    }

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record Summary(long totalMatches, long wins, long losses, BigDecimal winRate) {}
    public record Person(String displayName, int participantCode) {}
    public record Score(int ownTeam, int opponentTeam) {}
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record Item(UUID matchId, String courtName, Instant startedAt, Instant completedAt,
                       List<Person> teammates, List<Person> opponents, String outcome, Score score) {}
    public record History(Summary summary, int page, int size, long totalElements,
                          long totalPages, List<Item> items) {}
}
