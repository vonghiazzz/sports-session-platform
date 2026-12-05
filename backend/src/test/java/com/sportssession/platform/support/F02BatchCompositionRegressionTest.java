package com.sportssession.platform.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sportssession.platform.match.api.MatchResponse;
import com.sportssession.platform.match.domain.*;
import com.sportssession.platform.match.infrastructure.*;
import com.sportssession.platform.matchplan.api.MatchPlanResponse;
import com.sportssession.platform.matchplan.application.MatchPlanDetails;
import com.sportssession.platform.matchplan.domain.*;
import com.sportssession.platform.matchplan.infrastructure.*;
import com.sportssession.platform.player.domain.Player;
import com.sportssession.platform.player.infrastructure.*;
import com.sportssession.platform.session.domain.*;
import com.sportssession.platform.session.infrastructure.*;
import com.sportssession.platform.shared.domain.*;
import com.sportssession.platform.venue.domain.*;
import com.sportssession.platform.venue.infrastructure.*;
import org.hibernate.resource.jdbc.spi.StatementInspector;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import java.time.Instant;
import java.net.URI;
import javax.sql.DataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import java.util.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** F02 batch read regression, synthetic disposable PostgreSQL only. */
@AutoConfigureMockMvc
@TestPropertySource(properties = {
    "spring.jpa.properties.hibernate.session_factory.statement_inspector=com.sportssession.platform.support.F02BatchCompositionRegressionTest$Recorder",
    "rating.reconciliation.enabled=false", "app.web-push.enabled=false"
})
public class F02BatchCompositionRegressionTest extends PostgreSqlIntegrationTest {
    public static class Recorder implements StatementInspector {
        private static final ThreadLocal<List<String>> CAPTURE = new ThreadLocal<>();
        public static void begin() { CAPTURE.set(new ArrayList<>()); }
        public static List<String> finish() {
            var result = List.copyOf(CAPTURE.get()); CAPTURE.remove(); return result;
        }
        @Override public String inspect(String sql) {
            var list = CAPTURE.get(); if (list != null) list.add(sql); return sql;
        }
    }
    @Autowired DataSource dataSource;
    @BeforeEach
    void verifyDisposableDatabaseBeforeFixtureWrites() throws Exception {
        assertThat(POSTGRESQL.isRunning()).isTrue();
        assertThat(POSTGRESQL.getContainerInfo().getImageId())
            .isEqualTo(System.getProperty("f02.expectedImage"));
        try (var c = dataSource.getConnection()) {
            String url = c.getMetaData().getURL();
            assertThat(url).startsWith("jdbc:postgresql://");
            URI actual = URI.create(url.substring(5));
            URI expected = URI.create(POSTGRESQL.getJdbcUrl().substring(5));
            assertThat(actual.getHost()).isEqualTo(expected.getHost());
            assertThat(actual.getPort()).isEqualTo(expected.getPort());
            assertThat(actual.getPath()).isEqualTo(expected.getPath());
            assertThat(c.getMetaData().getUserName()).isEqualTo(POSTGRESQL.getUsername());
            try (var s=c.createStatement();
                 var rs=s.executeQuery("SELECT current_database(), current_setting('server_version'), count(*), max(installed_rank), bool_and(success) FROM flyway_schema_history")) {
                assertThat(rs.next()).isTrue();
                assertThat(rs.getString(1)).isEqualTo(POSTGRESQL.getDatabaseName());
                assertThat(rs.getString(2)).startsWith("18.4");
                assertThat(rs.getLong(3)).isEqualTo(20L);
                assertThat(rs.getInt(4)).isEqualTo(20);
                assertThat(rs.getBoolean(5)).isTrue();
                System.out.printf("F02_GUARD container=%s image=%s database=%s postgres=%s migrations=%d%n",
                    POSTGRESQL.getContainerId(),POSTGRESQL.getContainerInfo().getImageId(),rs.getString(1),rs.getString(2),rs.getLong(3));
            }
            try (var s=c.createStatement();
                 var rs=s.executeQuery("SELECT version FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 1")) {
                assertThat(rs.next()).isTrue();
                assertThat(rs.getString(1)).isEqualTo("18");
                System.out.println("F02_GUARD_FLYWAY_HEAD=18");
            }
        }
    }
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired VenueRepository venues;
    @Autowired CourtRepository courts;
    @Autowired SessionRepository sessions;
    @Autowired SessionCourtRepository sessionCourts;
    @Autowired PlayerRepository players;
    @Autowired SessionParticipantRepository participants;
    @Autowired MatchRepository matches;
    @Autowired MatchParticipantRepository matchChildren;
    @Autowired MatchPlanRepository plans;
    @Autowired MatchPlanParticipantRepository planChildren;

    record Fixture(UUID session, UUID court, List<UUID> people) {}
    private Fixture fixture() {
        Instant t = Instant.parse("2026-08-30T08:00:00Z");
        UUID v = venues.saveAndFlush(VenueEntity.from(Venue.create("F02 venue " + UUID.randomUUID(), null, true, t))).getId();
        UUID c = courts.saveAndFlush(CourtEntity.from(Court.create(v,"F02 court",SportCode.BADMINTON,true,t))).getId();
        UUID s = sessions.saveAndFlush(SessionEntity.from(Session.create(v,"F02 session",SportCode.BADMINTON,MatchFormat.DOUBLES,t.plusSeconds(60),t.plusSeconds(7200),t).start(t.plusSeconds(1)))).getId();
        UUID sc = sessionCourts.saveAndFlush(SessionCourtEntity.from(SessionCourt.allocate(s,c,t.plusSeconds(2)))).getId();
        List<UUID> p = new ArrayList<>();
        for (int i=0;i<4;i++) {
            UUID player = players.saveAndFlush(PlayerEntity.from(Player.create("F02 player " + UUID.randomUUID(),t))).getId();
            p.add(participants.saveAndFlush(SessionParticipantEntity.from(SessionParticipant.register(s,player,i+1,UUID.randomUUID(),t.plusSeconds(3)).checkIn(t.plusSeconds(4)))).getId());
        }
        return new Fixture(s,sc,p);
    }
    private static final Instant BASE = Instant.parse("2026-08-30T09:00:00Z");
    private Fixture secondCourt(Fixture first) {
        Instant t=BASE.minusSeconds(600);
        UUID venue=sessions.findById(first.session()).orElseThrow().toDomain().venueId();
        UUID c=courts.saveAndFlush(CourtEntity.from(Court.create(venue,"F02 second court",SportCode.BADMINTON,true,t))).getId();
        UUID sc=sessionCourts.saveAndFlush(SessionCourtEntity.from(SessionCourt.allocate(first.session(),c,t))).getId();
        List<UUID> p=new ArrayList<>();
        for(int i=0;i<4;i++) {
            UUID player=players.saveAndFlush(PlayerEntity.from(Player.create("F02 second player "+UUID.randomUUID(),t))).getId();
            p.add(participants.saveAndFlush(SessionParticipantEntity.from(SessionParticipant.register(first.session(),player,i+5,UUID.randomUUID(),t.plusSeconds(1)).checkIn(t.plusSeconds(2)))).getId());
        }
        return new Fixture(first.session(),sc,p);
    }

    private MatchResponse persistMatch(Fixture f, Match m, int offset, boolean withChildren) {
        m=matches.saveAndFlush(MatchEntity.from(m)).toDomain();
        List<MatchParticipant> expected=new ArrayList<>();
        if(withChildren) for(int k=0;k<4;k++) expected.add(MatchParticipant.assign(m.id(),f.people().get((k+offset)%4),k<2?TeamSide.A:TeamSide.B,k%2+1));
        var reverse=new ArrayList<>(expected); Collections.reverse(reverse);
        matchChildren.saveAllAndFlush(reverse.stream().map(MatchParticipantEntity::from).toList());
        return MatchResponse.from(m,expected);
    }

    private MatchPlanResponse persistPlan(Fixture f, MatchPlan p, int offset, boolean withChildren) {
        p=plans.saveAndFlush(MatchPlanEntity.from(p)).toDomain();
        List<MatchPlanParticipant> expected=new ArrayList<>();
        if(withChildren) for(int k=0;k<4;k++) expected.add(MatchPlanParticipant.assign(p.id(),f.session(),f.people().get((k+offset)%4),k<2?TeamSide.A:TeamSide.B,k%2+1));
        var reverse=new ArrayList<>(expected); Collections.reverse(reverse);
        planChildren.saveAllAndFlush(reverse.stream().map(MatchPlanParticipantEntity::from).toList());
        return MatchPlanResponse.from(new MatchPlanDetails(p,expected));
    }

    private void applyPlayingRuntime(Fixture f, Instant t) {
        var court=sessionCourts.findById(f.court()).orElseThrow();
        court.applyRuntimeState(court.toDomain().startMatch(t));
        sessionCourts.saveAndFlush(court);
        for(UUID id:f.people()) {
            var participant=participants.findById(id).orElseThrow();
            participant.applyRuntimeState(participant.toDomain().startMatch(t));
            participants.saveAndFlush(participant);
        }
    }

    @Test
    void mixedStatusesCourtsTiesAndForeignSession() throws Exception {
        Fixture a=fixture(), b=secondCourt(a), foreign=fixture();
        Instant t=BASE;
        List<MatchResponse> em=new ArrayList<>();
        // Insert intentionally out of sort order; three matches share createdAt.
        em.add(persistMatch(b,Match.create(b.session(),b.court(),MatchSource.MANUAL,t.plusSeconds(40)),0,false));
        em.add(persistMatch(b,Match.create(b.session(),b.court(),MatchSource.MANUAL,t).cancel(t.plusSeconds(2)),1,true));
        MatchResponse completed=persistMatch(a,Match.create(a.session(),a.court(),MatchSource.MANUAL,t).start(t.plusSeconds(1)).complete(new MatchResult(TeamSide.B,18,21),t.plusSeconds(2)),2,true);
        em.add(completed);
        em.add(persistMatch(b,Match.create(b.session(),b.court(),MatchSource.RECOMMENDATION,t),3,true));
        MatchResponse playing=persistMatch(a,Match.create(a.session(),a.court(),MatchSource.MANUAL,t.plusSeconds(20)).start(t.plusSeconds(21)),0,true);
        em.add(playing);
        applyPlayingRuntime(a,t.plusSeconds(21));

        List<MatchPlanResponse> ep=new ArrayList<>();
        ep.add(persistPlan(b,MatchPlan.planManual(b.session(),b.court(),t.plusSeconds(50)),0,false));
        ep.add(persistPlan(b,MatchPlan.queueManual(b.session(),b.court(),2,t.plusSeconds(5)),1,true));
        ep.add(persistPlan(a,MatchPlan.planManual(a.session(),a.court(),t).start(completed.id(),t.plusSeconds(1)),2,true));
        ep.add(persistPlan(b,MatchPlan.planManual(b.session(),b.court(),t).cancel(t.plusSeconds(3)),3,true));
        ep.add(persistPlan(b,MatchPlan.queueRecommendation(b.session(),b.court(),1,t.plusSeconds(10)),0,true));
        ep.add(persistPlan(b,MatchPlan.planManual(b.session(),b.court(),t),1,true));
        persistMatch(foreign,Match.create(foreign.session(),foreign.court(),MatchSource.MANUAL,t),0,true);
        persistPlan(foreign,MatchPlan.planManual(foreign.session(),foreign.court(),t),0,true);

        // PostgreSQL UUID ASC compares unsigned bytes; canonical UUID text has same order.
        em.sort(Comparator.comparing(MatchResponse::createdAt).thenComparing(x->x.id().toString()));
        ep.sort(Comparator.comparing((MatchPlanResponse x)->x.sessionCourtId().toString())
            .thenComparing(MatchPlanResponse::queuePosition,Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(MatchPlanResponse::createdAt).thenComparing(x->x.id().toString()));
        verify(a.session(),"matches","match_participants",em);
        verify(a.session(),"match-plans","match_plan_participants",ep);
        System.out.println("F02_REGRESSION mixed_states_multi_court_ties_foreign_empty_composition=PASS");
    }

    @Test
    void emptyAndMissingSession() throws Exception {
        Fixture empty=fixture();
        verify(empty.session(),"matches","match_participants",List.of());
        verify(empty.session(),"match-plans","match_plan_participants",List.of());
        UUID absent=UUID.randomUUID();
        for(String endpoint:List.of("matches","match-plans")) {
            Recorder.begin();
            List<String> sql;
            try {
                mvc.perform(get("/api/sessions/{sessionId}/"+endpoint,absent)).andExpect(status().isNotFound());
            } finally { sql=Recorder.finish(); }
            String table=endpoint.equals("matches")?"match_participants":"match_plan_participants";
            assertThat(count(sql,table)).isZero();
        }
        System.out.println("F02_REGRESSION empty_missing_session=PASS");
    }

    private long count(List<String> sql,String table) {
        return sql.stream().map(s->s.toLowerCase(Locale.ROOT))
            .filter(s->s.matches("(?s).*\\b(?:from|join)\\s+(?:public\\.)?"+table+"\\b.*")).count();
    }

    private void verify(UUID session,String endpoint,String table,List<?> expected) throws Exception {
        String response; List<String> sql;
        Recorder.begin();
        try {
            response=mvc.perform(get("/api/sessions/{sessionId}/"+endpoint,session))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        } finally { sql=Recorder.finish(); }
        JsonNode actual=json.readTree(response);
        JsonNode oracle=json.readTree(json.writeValueAsString(expected));
        assertThat(actual).isEqualTo(oracle);
        long child=count(sql,table);
        assertThat(child).isEqualTo(expected.isEmpty()?0L:1L);
        assertThat(sql.size()).isEqualTo(expected.isEmpty()?2:3);
        System.out.printf("F02_REGRESSION endpoint=%s n=%d total_inspected=%d composition=%d equivalence=PASS%n",endpoint,expected.size(),sql.size(),child);
    }
}
