package com.sportssession.platform.player.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sportssession.platform.match.domain.MatchStatus;
import com.sportssession.platform.match.domain.MatchResourceConflictException;
import com.sportssession.platform.match.domain.TeamSide;
import com.sportssession.platform.match.application.MatchService;
import com.sportssession.platform.match.application.CreateAndStartRecommendedMatchCommand;
import com.sportssession.platform.match.application.RecommendedMatchParticipantAssignment;
import com.sportssession.platform.matchmaking.application.MatchmakingSkillLevelReader;
import com.sportssession.platform.player.domain.PlayerSkillConflictException;
import com.sportssession.platform.player.domain.SkillLevel;
import com.sportssession.platform.rating.application.RatingProcessingService;
import com.sportssession.platform.rating.application.RatingProcessingResult;
import com.sportssession.platform.rating.domain.RatingInitializer;
import com.sportssession.platform.rating.domain.WengLinPlackettLuceRatingEngine;
import com.sportssession.platform.rating.infrastructure.PlayerRatingEntity;
import com.sportssession.platform.shared.domain.SportCode;
import com.sportssession.platform.shared.domain.MatchFormat;
import com.sportssession.platform.match.infrastructure.MatchRepository;
import com.sportssession.platform.matchplan.infrastructure.MatchPlanRepository;
import com.sportssession.platform.player.infrastructure.PlayerSportProfileRepository;
import com.sportssession.platform.rating.infrastructure.PlayerRatingRepository;
import com.sportssession.platform.rating.infrastructure.PlayerRatingAdjustmentRepository;
import com.sportssession.platform.rating.infrastructure.RatingEventRepository;
import com.sportssession.platform.session.domain.ParticipantStatus;
import com.sportssession.platform.session.domain.SessionCourtStatus;
import com.sportssession.platform.session.infrastructure.SessionCourtRepository;
import com.sportssession.platform.session.infrastructure.SessionParticipantRepository;
import com.sportssession.platform.sessionfinance.application.SaveSessionFinanceCommand;
import com.sportssession.platform.sessionfinance.application.SessionFinanceService;
import com.sportssession.platform.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.net.URI;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@AutoConfigureMockMvc
@TestPropertySource(properties = {"app.web-push.enabled=false", "rating.reconciliation.enabled=false"})
class PlayerSkillOptionalSessionIntegrationTest extends PostgreSqlIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired DataSource dataSource;
    @Autowired JdbcTemplate jdbc;
    @Autowired PlayerSportProfileRepository profiles;
    @Autowired PlayerRatingRepository ratings;
    @Autowired PlayerRatingAdjustmentRepository adjustments;
    @Autowired RatingEventRepository ratingEvents;
    @Autowired SessionParticipantRepository participants;
    @Autowired SessionCourtRepository courts;
    @Autowired MatchRepository matches;
    @Autowired MatchPlanRepository plans;
    @Autowired SessionFinanceService finance;
    @Autowired MatchService matchService;
    @Autowired RatingProcessingService ratingProcessing;
    @Autowired MatchmakingSkillLevelReader skillReader;

    @BeforeEach
    void requireDisposableV18Schema() throws Exception {
        assertThat(POSTGRESQL.isRunning()).isTrue();
        try (var connection = dataSource.getConnection()) {
            URI actual = URI.create(connection.getMetaData().getURL().substring(5));
            URI expected = URI.create(POSTGRESQL.getJdbcUrl().substring(5));
            assertThat(actual.getHost()).isEqualTo(expected.getHost());
            assertThat(actual.getPort()).isEqualTo(expected.getPort());
            assertThat(actual.getPath()).isEqualTo(expected.getPath());
            assertThat(connection.getCatalog()).isEqualTo(POSTGRESQL.getDatabaseName());
            assertThat(connection.getMetaData().getUserName()).isEqualTo(POSTGRESQL.getUsername());
        }
        assertThat(jdbc.queryForObject("SELECT current_database()",String.class))
                .isEqualTo(POSTGRESQL.getDatabaseName());
        assertThat(jdbc.queryForObject("SHOW server_version",String.class)).startsWith("18.4");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history",Long.class))
                .isEqualTo(20L);
        assertThat(jdbc.queryForObject("SELECT bool_and(success) FROM flyway_schema_history",Boolean.class))
                .isTrue();
        assertThat(jdbc.queryForObject(
                "SELECT version FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 1",String.class))
                .isEqualTo("18");
        assertThat(jdbc.queryForObject(
                "SELECT is_nullable FROM information_schema.columns WHERE table_schema='public' AND table_name='player_sport_profiles' AND column_name='skill_level'",
                String.class)).as("Original V18 NOT NULL must remain").isEqualTo("NO");
    }

    @Test
    void omittedAndNullSkillHaveNoPriorUntilFirstAssessment() throws Exception {
        long ratingCount = ratings.count(), adjustmentCount = adjustments.count(), eventCount = ratingEvents.count();
        for (String suffix : List.of("", ",\"skillLevel\":null")) {
            JsonNode created = body(mvc.perform(post("/api/players").contentType(MediaType.APPLICATION_JSON)
                    .content("{\"displayName\":\"Optional "+UUID.randomUUID()+"\",\"sport\":\"BADMINTON\""+suffix+"}"))
                    .andExpect(status().isCreated()).andReturn());
            UUID player = id(created);
            String code = created.path("playerCode").asText();
            assertUnassessed(created);
            assertThat(profiles.findAllByPlayerIdOrderByCreatedAtAsc(player)).isEmpty();
            assertUnassessed(body(mvc.perform(get("/api/players/{id}",player))
                    .andExpect(status().isOk()).andReturn()));
            JsonNode found = body(mvc.perform(get("/api/players").param("name",code))
                    .andExpect(status().isOk()).andReturn());
            assertThat(found.size()).isEqualTo(1);
            assertUnassessed(found.get(0));
            mvc.perform(get("/api/players/{id}/sports/BADMINTON/ratings/DOUBLES/history",player))
                    .andExpect(status().isNotFound());
            mvc.perform(put("/api/players/{id}/sports/BADMINTON/skill-level",player)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"skillLevel\":\"GOOD\",\"recalibrateRating\":true}"))
                    .andExpect(status().isConflict());
            assertThat(profiles.findAllByPlayerIdOrderByCreatedAtAsc(player)).isEmpty();
            JsonNode assigned = assess(player,"GOOD");
            assertThat(id(assigned)).isEqualTo(player);
            assertThat(assigned.path("playerCode").asText()).isEqualTo(code);
            UUID profile = id(assigned.path("sportProfiles").get(0));
            assertThat(profiles.findAllByPlayerIdOrderByCreatedAtAsc(player)).hasSize(1);
            assertThat(profiles.findById(profile).orElseThrow().getSkillLevel()).isEqualTo(SkillLevel.GOOD);
            assertThat(history(player).path("events").size()).isZero();
            assertThat(assigned.at("/sportProfiles/0/rating/ratingValue").asDouble()).isEqualTo(35.0);
            assertThat(assigned.at("/sportProfiles/0/rating/ratingBasis").asText()).isEqualTo("INITIAL_PRIOR");
            assertThat(assigned.at("/sportProfiles/0/rating/ratedMatches").asInt(-1)).isZero();
        }
        assertThat(ratings.count()).isEqualTo(ratingCount);
        assertThat(adjustments.count()).isEqualTo(adjustmentCount);
        assertThat(ratingEvents.count()).isEqualTo(eventCount);
    }

    @Test
    void invalidCreateStillRejectedAndKnownCannotBeCleared() throws Exception {
        long before = jdbc.queryForObject("SELECT count(*) FROM players",Long.class);
        for (String token : List.of("\"UNKNOWN\"","\"\"","\"   \"","0","true","{}")) {
            mvc.perform(post("/api/players").contentType(MediaType.APPLICATION_JSON)
                    .content("{\"displayName\":\"Invalid\",\"sport\":\"BADMINTON\",\"skillLevel\":"+token+"}"))
                    .andExpect(status().isBadRequest());
        }
        assertThat(jdbc.queryForObject("SELECT count(*) FROM players",Long.class)).isEqualTo(before);
        UUID known = player(true);
        mvc.perform(put("/api/players/{id}/sports/BADMINTON/skill-level",known)
                .contentType(MediaType.APPLICATION_JSON).content("{\"skillLevel\":null}"))
                .andExpect(status().isBadRequest());
        assertThat(profiles.findAllByPlayerIdOrderByCreatedAtAsc(known).getFirst().getSkillLevel().name())
                .isEqualTo("INTERMEDIATE");
    }

    @Test
    void concurrentFirstAssessmentSerializesOneProfileAndNeverWritesRating() throws Exception {
        UUID p = player(false);
        long beforeRating=ratings.count(), beforeAdjustment=adjustments.count(), beforeEvent=ratingEvents.count();
        CountDownLatch ready = new CountDownLatch(2), go = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<JsonNode> one = pool.submit(() -> { ready.countDown(); if(!go.await(10,TimeUnit.SECONDS)) throw new IllegalStateException("gate"); return assess(p,"GOOD"); });
            Future<JsonNode> two = pool.submit(() -> { ready.countDown(); if(!go.await(10,TimeUnit.SECONDS)) throw new IllegalStateException("gate"); return assess(p,"WEAK"); });
            assertThat(ready.await(10,TimeUnit.SECONDS)).isTrue();
            go.countDown();
            JsonNode a=one.get(30,TimeUnit.SECONDS), b=two.get(30,TimeUnit.SECONDS);
            assertThat(id(a)).isEqualTo(p);
            assertThat(id(b)).isEqualTo(p);
            assertThat(id(a.path("sportProfiles").get(0))).isEqualTo(id(b.path("sportProfiles").get(0)));
            var stored=profiles.findAllByPlayerIdOrderByCreatedAtAsc(p);
            assertThat(stored).hasSize(1);
            assertThat(stored.getFirst().getSkillLevel()).isIn(SkillLevel.GOOD,SkillLevel.WEAK);
            assertThat(ratings.count()).isEqualTo(beforeRating);
            assertThat(adjustments.count()).isEqualTo(beforeAdjustment);
            assertThat(ratingEvents.count()).isEqualTo(beforeEvent);
        } finally {
            go.countDown();
            pool.shutdownNow();
            assertThat(pool.awaitTermination(10,TimeUnit.SECONDS)).isTrue();
        }
    }

    @Test
    void orphanRatingCannotBeHiddenOrRebasedByFirstAssessment() throws Exception {
        UUID p=player(false);
        PlayerRatingEntity orphan=ratings.saveAndFlush(PlayerRatingEntity.initialize(
                p,SportCode.BADMINTON,MatchFormat.DOUBLES,SkillLevel.GOOD,
                RatingInitializer.initialize(SkillLevel.GOOD),WengLinPlackettLuceRatingEngine.ALGORITHM_VERSION,Instant.now()));
        long version=orphan.getVersion(), beforeAdjustment=adjustments.count(), beforeEvent=ratingEvents.count();
        mvc.perform(get("/api/players/{id}",p)).andExpect(status().isConflict());
        mvc.perform(get("/api/players")).andExpect(status().isConflict());
        mvc.perform(get("/api/players/{id}/sports/BADMINTON/ratings/DOUBLES/history",p))
                .andExpect(status().isConflict());
        for(boolean recalibrate : List.of(false,true)) {
            mvc.perform(put("/api/players/{id}/sports/BADMINTON/skill-level",p)
                    .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(
                            Map.of("skillLevel","WEAK","recalibrateRating",recalibrate))))
                    .andExpect(status().isConflict());
        }
        assertThatThrownBy(() -> skillReader.readSkillLevels(List.of(p),SportCode.BADMINTON))
                .isInstanceOf(PlayerSkillConflictException.class);
        assertThatThrownBy(() -> skillReader.readSkillLevels(List.of(UUID.randomUUID()),SportCode.BADMINTON))
                .isInstanceOf(PlayerSkillConflictException.class);
        assertThat(profiles.findAllByPlayerIdOrderByCreatedAtAsc(p)).isEmpty();
        var after=ratings.findById(orphan.getId()).orElseThrow();
        assertThat(after.getRatingValue()).isEqualByComparingTo(orphan.getRatingValue());
        assertThat(after.getUncertainty()).isEqualByComparingTo(orphan.getUncertainty());
        assertThat(after.getVersion()).isEqualTo(version);
        assertThat(adjustments.count()).isEqualTo(beforeAdjustment);
        assertThat(ratingEvents.count()).isEqualTo(beforeEvent);
    }

    @Test
    void unknownCanJoinStartCheckInPayButNotStartRatedMatchOrReplaceUntilAssessed() throws Exception {
        List<UUID> players = new ArrayList<>();
        players.add(player(false));
        for (int i=0;i<4;i++) players.add(player(true));
        UUID venue = create("/api/venues", Map.of("name","Skill venue "+UUID.randomUUID(),"active",true));
        UUID court = create("/api/venues/{id}/courts",Map.of("name","Court","sport","BADMINTON","active",true),venue);
        Instant now = Instant.now();
        UUID session = create("/api/sessions",Map.of("venueId",venue,"title","Skill optional",
                "sport","BADMINTON","matchFormat","DOUBLES","plannedStartAt",now.plusSeconds(3600),
                "plannedEndAt",now.plusSeconds(7200)));
        UUID sessionCourt = create("/api/sessions/{id}/courts",Map.of("courtId",court),session);
        List<UUID> roster = new ArrayList<>();
        for (UUID player : players) roster.add(create("/api/sessions/{id}/participants",Map.of("playerId",player),session));
        mvc.perform(post("/api/sessions/{id}/start",session)).andExpect(status().isOk());
        for(UUID p:roster) checkIn(session,p);
        UUID unknown = players.getFirst(), unknownParticipant=roster.getFirst();
        assertThat(profiles.findAllByPlayerIdOrderByCreatedAtAsc(unknown)).isEmpty();
        int participantCode=participants.findById(unknownParticipant).orElseThrow().toDomain().participantCode();

        var beforeFinance = finance.save(new SaveSessionFinanceCommand(session,5,100_000,0,0,1,
                new BigDecimal("1.00"),120_000,List.of(),List.of(
                new SaveSessionFinanceCommand.ParticipantPaymentInput(unknownParticipant,100_000,100_000))));
        assertThat(beforeFinance.totalPaid()).isEqualTo(100_000);
        assertThat(beforeFinance.participantPayments()).hasSize(1);

        JsonNode single = body(mvc.perform(post("/api/sessions/{s}/courts/{c}/match-recommendations",session,sessionCourt))
                .andExpect(status().isOk()).andReturn());
        assertThat(single.path("eligiblePlayerCount").asInt(-1)).isEqualTo(4);
        assertThat(single.toString()).doesNotContain(unknown.toString(),unknownParticipant.toString());
        JsonNode global = body(mvc.perform(post("/api/sessions/{s}/match-recommendations",session))
                .andExpect(status().isOk()).andReturn());
        assertThat(global.path("initialEligiblePlayerCount").asInt(-1)).isEqualTo(4);
        assertThat(global.toString()).doesNotContain(unknown.toString(),unknownParticipant.toString());

        List<Map<String,Object>> assignments = assignments(roster.subList(0,4));
        long matchCount=matches.count();
        assertThatThrownBy(() -> matchService.createAndStartRecommendedMatch(
                new CreateAndStartRecommendedMatchCommand(session,sessionCourt,List.of(
                        new RecommendedMatchParticipantAssignment(roster.get(0),TeamSide.A,1),
                        new RecommendedMatchParticipantAssignment(roster.get(1),TeamSide.A,2),
                        new RecommendedMatchParticipantAssignment(roster.get(2),TeamSide.B,1),
                        new RecommendedMatchParticipantAssignment(roster.get(3),TeamSide.B,2)))))
                .isInstanceOf(MatchResourceConflictException.class)
                .hasMessageContaining("Skill level must be assigned");
        assertThat(matches.count()).isEqualTo(matchCount);
        assertWaiting(sessionCourt,roster);
        for (String suffix : List.of("/planned","")) {
            UUID plan=create("/api/sessions/{s}/courts/{c}/match-plans"+suffix,Map.of("participants",assignments),session,sessionCourt);
            var before=plans.findById(plan).orElseThrow().toDomain();
            mvc.perform(post("/api/match-plans/{p}/start",plan)).andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message",org.hamcrest.Matchers.containsString("Skill level must be assigned")));
            assertThat(plans.findById(plan).orElseThrow().toDomain()).isEqualTo(before);
            assertWaiting(sessionCourt,roster);
            mvc.perform(post("/api/match-plans/{p}/cancel",plan)).andExpect(status().isOk());
        }

        UUID match=create("/api/sessions/{s}/matches",Map.of("sessionCourtId",sessionCourt,"participants",assignments),session);
        var beforeMatch=matches.findById(match).orElseThrow().toDomain();
        mvc.perform(post("/api/matches/{m}/start",match)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message",org.hamcrest.Matchers.containsString("Skill level must be assigned")));
        assertThat(matches.findById(match).orElseThrow().toDomain()).isEqualTo(beforeMatch);
        assertWaiting(sessionCourt,roster);

        JsonNode assigned=assess(unknown,"WEAK");
        assertThat(id(assigned)).isEqualTo(unknown);
        UUID profile=id(assigned.path("sportProfiles").get(0));
        assertThat(profiles.findAllByPlayerIdOrderByCreatedAtAsc(unknown)).hasSize(1);
        assertThat(profiles.findById(profile).orElseThrow().getSkillLevel()).isEqualTo(SkillLevel.WEAK);
        assertThat(assigned.at("/sportProfiles/0/rating/ratingValue").asDouble()).isEqualTo(15.0);
        assertThat(ratings.findContextRatings(List.of(unknown),SportCode.BADMINTON,MatchFormat.DOUBLES)).isEmpty();
        assertThat(participants.findById(unknownParticipant).orElseThrow().toDomain().participantCode()).isEqualTo(participantCode);
        assertThat(participants.findById(unknownParticipant).orElseThrow().toDomain().playerId()).isEqualTo(unknown);
        assertThat(finance.get(session).participantPayments()).isEqualTo(beforeFinance.participantPayments());
        mvc.perform(post("/api/matches/{m}/start",match)).andExpect(status().isOk());
        assertThat(matches.findById(match).orElseThrow().toDomain().status()).isEqualTo(MatchStatus.PLAYING);

        UUID late=player(false);
        UUID lateParticipant=create("/api/sessions/{s}/participants",Map.of("playerId",late),session);
        checkIn(session,lateParticipant);
        String replacementPath="/api/matches/{m}/participants/{p}/replace";
        UUID replacedParticipant=roster.get(1);
        JsonNode compositionBefore=body(mvc.perform(get("/api/sessions/{s}/matches",session))
                .andExpect(status().isOk()).andReturn());
        mvc.perform(post(replacementPath,match,replacedParticipant).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(Map.of("replacementSessionParticipantId",lateParticipant))))
                .andExpect(status().isConflict());
        assertThat(body(mvc.perform(get("/api/sessions/{s}/matches",session))
                .andExpect(status().isOk()).andReturn())).isEqualTo(compositionBefore);
        assertThat(participants.findById(lateParticipant).orElseThrow().toDomain().status()).isEqualTo(ParticipantStatus.WAITING);
        assess(late,"NEWBIE");
        mvc.perform(post(replacementPath,match,replacedParticipant).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(Map.of("replacementSessionParticipantId",lateParticipant))))
                .andExpect(status().isOk());
        assertThat(participants.findById(lateParticipant).orElseThrow().toDomain().status()).isEqualTo(ParticipantStatus.PLAYING);
        assertThat(finance.get(session).participantPayments()).isEqualTo(beforeFinance.participantPayments());

        long eventsBefore=ratingEvents.count(), adjustmentsBefore=adjustments.count(), ratingsBefore=ratings.count();
        mvc.perform(post("/api/matches/{m}/complete",match)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(Map.of("winnerTeam","A","teamAScore",21,"teamBScore",17))))
                .andExpect(status().isOk());
        assertThat(matches.findById(match).orElseThrow().toDomain().status()).isEqualTo(MatchStatus.COMPLETED);
        assertThat(ratingProcessing.processRating(match)).isIn(RatingProcessingResult.APPLIED,RatingProcessingResult.ALREADY_APPLIED);
        assertThat(ratingProcessing.processRating(match)).isEqualTo(RatingProcessingResult.ALREADY_APPLIED);
        assertThat(ratings.count()).isEqualTo(ratingsBefore+4);
        assertThat(ratingEvents.count()).isEqualTo(eventsBefore+4);
        assertThat(adjustments.count()).isEqualTo(adjustmentsBefore);
        var rated=ratings.findContextRatings(List.of(unknown),SportCode.BADMINTON,MatchFormat.DOUBLES).getFirst();
        assertThat(rated.getRatedMatches()).isEqualTo(1);
        assertThat(rated.getInitialSkillLevel()).isEqualTo(SkillLevel.WEAK);
        JsonNode historyBefore=history(unknown);
        assertThat(historyBefore.path("events").size()).isEqualTo(1);
        assertThat(historyBefore.at("/events/0/matchId").asText()).isEqualTo(match.toString());
        assertThat(historyBefore.at("/events/0/beforeRatingValue").asDouble()).isEqualTo(15.0);
        JsonNode corrected=assess(unknown,"GOOD");
        assertThat(id(corrected.path("sportProfiles").get(0))).isEqualTo(profile);
        var persisted=ratings.findById(rated.getId()).orElseThrow();
        assertThat(persisted.getRatingValue()).isEqualByComparingTo(rated.getRatingValue());
        assertThat(persisted.getUncertainty()).isEqualByComparingTo(rated.getUncertainty());
        assertThat(persisted.getRatedMatches()).isEqualTo(rated.getRatedMatches());
        assertThat(persisted.getVersion()).isEqualTo(rated.getVersion());
        assertThat(history(unknown)).isEqualTo(historyBefore);
        assertThat(ratingEvents.count()).isEqualTo(eventsBefore+4);
        assertThat(adjustments.count()).isEqualTo(adjustmentsBefore);
        assertThat(finance.get(session).participantPayments()).isEqualTo(beforeFinance.participantPayments());
        assertThat(participants.findById(unknownParticipant).orElseThrow().toDomain().participantCode()).isEqualTo(participantCode);

        UUID plan=create("/api/sessions/{s}/courts/{c}/match-plans/planned",Map.of("participants",assignments),session,sessionCourt);
        mvc.perform(post("/api/match-plans/{p}/start",plan)).andExpect(status().isOk())
                .andExpect(jsonPath("$.match.status").value("PLAYING"));
    }

    private void assertWaiting(UUID court,List<UUID> roster) {
        assertThat(courts.findById(court).orElseThrow().toDomain().status()).isEqualTo(SessionCourtStatus.AVAILABLE);
        for(UUID p:roster) assertThat(participants.findById(p).orElseThrow().toDomain().status()).isEqualTo(ParticipantStatus.WAITING);
    }
    private void assertUnassessed(JsonNode n) {
        assertThat(n.has("sportProfiles")).isTrue();
        assertThat(n.path("sportProfiles").isArray()).isTrue();
        assertThat(n.path("sportProfiles").size()).isZero();
    }
    private JsonNode history(UUID p) throws Exception {
        return body(mvc.perform(get("/api/players/{id}/sports/BADMINTON/ratings/DOUBLES/history",p))
                .andExpect(status().isOk()).andReturn());
    }
    private void checkIn(UUID s,UUID p) throws Exception {
        mvc.perform(post("/api/sessions/{s}/participants/{p}/check-in",s,p))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("WAITING"));
    }
    private UUID player(boolean known) throws Exception {
        var data=new java.util.LinkedHashMap<String,Object>();
        data.put("displayName","Skill fixture "+UUID.randomUUID());
        data.put("sport","BADMINTON");
        if(known)data.put("skillLevel","INTERMEDIATE");
        return create("/api/players",data);
    }
    private JsonNode assess(UUID p,String skill) throws Exception {
        return body(mvc.perform(put("/api/players/{p}/sports/BADMINTON/skill-level",p)
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(
                        Map.of("skillLevel",skill,"recalibrateRating",false))))
                .andExpect(status().isOk()).andReturn());
    }
    private UUID create(String path,Object payload,Object... vars) throws Exception {
        return id(body(mvc.perform(post(path,vars).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(payload))).andExpect(status().isCreated()).andReturn()));
    }
    private JsonNode body(MvcResult result) throws Exception {
        return json.readTree(result.getResponse().getContentAsByteArray());
    }
    private UUID id(JsonNode n){return UUID.fromString(n.path("id").asText());}
    private List<Map<String,Object>> assignments(List<UUID> p) {
        return List.of(Map.of("sessionParticipantId",p.get(0),"teamSide","A","teamSlot",1),
                Map.of("sessionParticipantId",p.get(1),"teamSide","A","teamSlot",2),
                Map.of("sessionParticipantId",p.get(2),"teamSide","B","teamSlot",1),
                Map.of("sessionParticipantId",p.get(3),"teamSide","B","teamSlot",2));
    }
}
