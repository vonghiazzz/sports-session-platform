package com.sportssession.platform.session.api;

import com.sportssession.platform.match.domain.*;
import com.sportssession.platform.match.infrastructure.*;
import com.sportssession.platform.player.domain.Player;
import com.sportssession.platform.player.infrastructure.*;
import com.sportssession.platform.session.domain.*;
import com.sportssession.platform.session.infrastructure.*;
import com.sportssession.platform.shared.domain.MatchFormat;
import com.sportssession.platform.shared.domain.SportCode;
import com.sportssession.platform.support.PostgreSqlIntegrationTest;
import com.sportssession.platform.venue.domain.*;
import com.sportssession.platform.venue.infrastructure.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import javax.sql.DataSource;
import java.time.Instant;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@AutoConfigureMockMvc
class PlayerMatchHistoryApiIntegrationTest extends PostgreSqlIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired DataSource datasource;
    @Autowired VenueRepository venues;
    @Autowired CourtRepository courts;
    @Autowired SessionRepository sessions;
    @Autowired SessionCourtRepository sessionCourts;
    @Autowired PlayerRepository players;
    @Autowired SessionParticipantRepository participants;
    @Autowired MatchRepository matches;
    @Autowired MatchParticipantRepository assignments;

    @BeforeEach
    void requireDisposableDatasource() throws Exception {
        assertThat(POSTGRESQL.isRunning()).isTrue();
        String image = System.getProperty("h.expectedImage", System.getProperty("f02.expectedImage"));
        assertThat(image).matches("sha256:[0-9a-f]{64}");
        assertThat(POSTGRESQL.getContainerInfo().getImageId()).isEqualTo(image);
        try (var connection = datasource.getConnection()) {
            String url = connection.getMetaData().getURL();
            assertThat(url).startsWith("jdbc:postgresql://");
            URI actual = URI.create(url.substring(5));
            URI expected = URI.create(POSTGRESQL.getJdbcUrl().substring(5));
            assertThat(actual.getHost()).isEqualTo(expected.getHost());
            assertThat(actual.getPort()).isEqualTo(expected.getPort());
            assertThat(actual.getPath()).isEqualTo(expected.getPath());
            assertThat(connection.getMetaData().getUserName()).isEqualTo(POSTGRESQL.getUsername());
            try (var st = connection.createStatement();
                 var rs = st.executeQuery("SELECT current_database(), current_setting('server_version'), count(*), max(installed_rank), bool_and(success) FROM flyway_schema_history")) {
                assertThat(rs.next()).isTrue();
                assertThat(rs.getString(1)).isEqualTo(POSTGRESQL.getDatabaseName());
                assertThat(rs.getString(2)).startsWith("18.4");
                assertThat(rs.getLong(3)).isEqualTo(20L);
                assertThat(rs.getInt(4)).isEqualTo(20);
                assertThat(rs.getBoolean(5)).isTrue();
            }
            try (var st = connection.createStatement();
                 var rs = st.executeQuery("SELECT version FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 1")) {
                assertThat(rs.next()).isTrue();
                assertThat(rs.getString(1)).isEqualTo("18");
            }
        }
    }

    @Test
    void countsOnlyOwnCompletedMatchesAndPagesNewestFirst() throws Exception {
        Fixture f = fixture(null);
        Instant time = f.now.plusSeconds(10);
        UUID earlier = match(f, time, MatchResult.winnerOnly(TeamSide.B), 0);
        UUID later = match(f, time.plusSeconds(5), MatchResult.withScore(TeamSide.A, 21, 16), 0);
        match(f, time.plusSeconds(8), null, 0);
        match(f, time.plusSeconds(9), MatchResult.winnerOnly(TeamSide.A), 4);
        Match playing = Match.create(f.session, f.court, MatchSource.MANUAL, time.plusSeconds(12))
                .start(time.plusSeconds(13));
        Match cancelled = Match.create(f.session, f.court, MatchSource.MANUAL, time.plusSeconds(14))
                .cancel(time.plusSeconds(15));
        for (Match excluded : List.of(playing, cancelled)) {
            matches.saveAndFlush(MatchEntity.from(excluded));
            assignments.saveAndFlush(MatchParticipantEntity.from(MatchParticipant.assign(
                    excluded.id(), f.people.getFirst().id(), TeamSide.A, 1)));
        }
        history(f.people.get(0).personalAccessToken(), "?page=0&size=1")
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.summary.totalMatches").value(2))
                .andExpect(jsonPath("$.summary.wins").value(1))
                .andExpect(jsonPath("$.summary.losses").value(1))
                .andExpect(jsonPath("$.summary.winRate").value(50.0))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.items[0].matchId").value(later.toString()))
                .andExpect(jsonPath("$.items[0].score.ownTeam").value(21))
                .andExpect(jsonPath("$.items[0].teammates[0].participantCode").value(2))
                .andExpect(jsonPath("$.items[0].opponents.length()").value(2))
                .andExpect(jsonPath("$.items[0].opponents[0].phoneNumber").doesNotExist())
                .andExpect(jsonPath("$.items[0].opponents[0].personalAccessToken").doesNotExist());
        history(f.people.get(0).personalAccessToken(), "?page=1&size=1")
                .andExpect(status().isOk()).andExpect(jsonPath("$.summary.totalMatches").value(2))
                .andExpect(jsonPath("$.items[0].matchId").value(earlier.toString()))
                .andExpect(jsonPath("$.items[0].outcome").value("LOSS"))
                .andExpect(jsonPath("$.items[0].score").value(org.hamcrest.Matchers.nullValue()));
        history(f.people.get(2).personalAccessToken(), "?page=1&size=1")
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].score.ownTeam").value(16))
                .andExpect(jsonPath("$.items[0].score.opponentTeam").value(21));
        history(f.people.get(2).personalAccessToken(), "?page=2&size=1")
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].outcome").value("WIN"));
        history(f.people.get(0).personalAccessToken(), "?page=2&size=1")
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(0))
                .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void scopeDoesNotFollowGlobalIdentityOrDuplicateNames() throws Exception {
        Fixture first = fixture(null);
        Fixture other = fixture(first.people.getFirst().playerId());
        match(first, first.now.plusSeconds(10), MatchResult.winnerOnly(TeamSide.A), 0);
        history(other.people.getFirst().personalAccessToken(), "")
                .andExpect(status().isOk()).andExpect(jsonPath("$.summary.totalMatches").value(0))
                .andExpect(jsonPath("$.summary.winRate").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.items.length()").value(0));
        history(first.people.get(4).personalAccessToken(), "")
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
        history(first.people.getFirst().personalAccessToken(), "?sessionId=" + other.session)
                .andExpect(status().isBadRequest());
        history(first.people.getFirst().personalAccessToken(), "?participantId=" + first.people.get(4).id())
                .andExpect(status().isBadRequest());
    }

    @Test
    void unknownMalformedAndInvalidPaginationFailClosed() throws Exception {
        Fixture f = fixture(null);
        history(UUID.randomUUID(), "").andExpect(status().isNotFound())
                .andExpect(header().string("Cache-Control", "private, no-store"));
        mvc.perform(get("/api/player-session-access/not-a-token/match-history"))
                .andExpect(status().isBadRequest())
                .andExpect(header().string("Cache-Control", "private, no-store"));
        for (String q : List.of("?page=-1", "?size=0", "?size=51", "?page=1001",
                "?size=10&size=20", "?page=2147483648", "?page=x")) {
            history(f.people.getFirst().personalAccessToken(), q).andExpect(status().isBadRequest());
        }
    }

    @Test
    void finalLineupAndTiedCompletionHaveDeterministicAttribution() throws Exception {
        Fixture f = fixture(null);
        Instant time = f.now.plusSeconds(10);
        UUID one = match(f, time, MatchResult.winnerOnly(TeamSide.A), 4);
        UUID two = match(f, time, MatchResult.winnerOnly(TeamSide.B), 4);
        history(f.people.getFirst().personalAccessToken(), "")
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
        String first = one.toString().compareTo(two.toString()) > 0 ? one.toString() : two.toString();
        history(f.people.get(4).personalAccessToken(), "?size=1")
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.items[0].matchId").value(first));
    }

    @Test
    void existingLeftAndTerminalTokensFollowResolverAndDeletedTokenFails() throws Exception {
        Fixture f = fixture(null);
        match(f, f.now.plusSeconds(10), MatchResult.winnerOnly(TeamSide.A), 0);
        var sp = participants.findById(f.people.getFirst().id()).orElseThrow();
        sp.applyRuntimeState(sp.toDomain().leave(f.now.plusSeconds(20)));
        participants.saveAndFlush(sp);
        var session = sessions.findById(f.session).orElseThrow();
        session.applyRuntimeState(session.toDomain().complete(f.now.plusSeconds(21)));
        sessions.saveAndFlush(session);
        history(f.people.getFirst().personalAccessToken(), "")
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
        Fixture cancelled = fixture(null);
        var other = sessions.findById(cancelled.session).orElseThrow();
        other.applyRuntimeState(other.toDomain().cancel(cancelled.now.plusSeconds(21)));
        sessions.saveAndFlush(other);
        history(cancelled.people.getFirst().personalAccessToken(), "")
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
        participants.deleteById(cancelled.people.get(4).id());
        participants.flush();
        history(cancelled.people.get(4).personalAccessToken(), "")
                .andExpect(status().isNotFound());
    }

    @Test
    void crossSessionCorruptCompositionFailsClosedEvenOffPage() throws Exception {
        Fixture f = fixture(null);
        Fixture other = fixture(null);
        UUID corrupt = match(f, f.now.plusSeconds(10), MatchResult.winnerOnly(TeamSide.A), 0);
        match(f, f.now.plusSeconds(20), MatchResult.winnerOnly(TeamSide.B), 0);
        var row = assignments.findAllByMatchIdOrderByTeamSideAscTeamSlotAsc(corrupt).stream()
                .filter(p -> p.getSessionParticipantId().equals(f.people.get(1).id()))
                .findFirst().orElseThrow();
        row.replaceSessionParticipant(other.people.get(1).id());
        assignments.saveAndFlush(row);
        history(f.people.getFirst().personalAccessToken(), "?size=1")
                .andExpect(status().isInternalServerError())
                .andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.items").doesNotExist())
                .andExpect(jsonPath("$.message").value("Player match history is unavailable"));
    }

    private ResultActions history(UUID token, String query) throws Exception {
        return mvc.perform(get("/api/player-session-access/" + token + "/match-history" + query));
    }

    private record Fixture(UUID session, UUID court, Instant now, List<SessionParticipant> people) {}

    private Fixture fixture(UUID samePlayer) {
        Instant now = Instant.now().minusSeconds(100);
        UUID venue = venues.saveAndFlush(VenueEntity.from(
                Venue.create("Venue " + UUID.randomUUID(), null, true, now))).getId();
        UUID court = courts.saveAndFlush(CourtEntity.from(
                Court.create(venue, "Court", SportCode.BADMINTON, true, now))).getId();
        UUID session = sessions.saveAndFlush(SessionEntity.from(Session.create(
                venue, "History", SportCode.BADMINTON, MatchFormat.DOUBLES,
                now.plusSeconds(3600), now.plusSeconds(7200), now).start(now.plusSeconds(1)))).getId();
        UUID sc = sessionCourts.saveAndFlush(SessionCourtEntity.from(
                SessionCourt.allocate(session, court, now.plusSeconds(2)))).getId();
        List<SessionParticipant> people = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            UUID player = i == 0 && samePlayer != null ? samePlayer : players.saveAndFlush(
                    PlayerEntity.from(Player.create("Same name", now))).getId();
            SessionParticipant sp = SessionParticipant.register(session, player, i + 1,
                    UUID.randomUUID(), now).checkIn(now.plusSeconds(2));
            participants.saveAndFlush(SessionParticipantEntity.from(sp));
            people.add(sp);
        }
        return new Fixture(session, sc, now, people);
    }

    private UUID match(Fixture f, Instant time, MatchResult result, int first) {
        Match m = Match.create(f.session, f.court, MatchSource.MANUAL, time);
        if (result != null) m = m.start(time.plusSeconds(1)).complete(result, time.plusSeconds(2));
        matches.saveAndFlush(MatchEntity.from(m));
        List<MatchParticipantEntity> rows = new ArrayList<>();
        int[] ids = {first, 1, 2, 3};
        for (int i = 0; i < 4; i++) {
            rows.add(MatchParticipantEntity.from(MatchParticipant.assign(m.id(), f.people.get(ids[i]).id(),
                    i < 2 ? TeamSide.A : TeamSide.B, i % 2 + 1)));
        }
        assignments.saveAllAndFlush(rows);
        return m.id();
    }
}
