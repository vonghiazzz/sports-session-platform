package com.sportssession.platform.match.api;

import com.sportssession.platform.match.application.MatchParticipantReplaced;
import com.sportssession.platform.match.application.MatchStarted;
import com.sportssession.platform.match.domain.Match;
import com.sportssession.platform.match.domain.MatchParticipant;
import com.sportssession.platform.match.domain.MatchResult;
import com.sportssession.platform.match.domain.MatchSource;
import com.sportssession.platform.match.domain.MatchStatus;
import com.sportssession.platform.match.domain.TeamSide;
import com.sportssession.platform.notification.turncall.TurnCallService;
import com.sportssession.platform.notification.turncall.TurnCall;
import com.sportssession.platform.match.infrastructure.MatchEntity;
import com.sportssession.platform.match.infrastructure.MatchParticipantEntity;
import com.sportssession.platform.match.infrastructure.MatchParticipantRepository;
import com.sportssession.platform.match.infrastructure.MatchRepository;
import com.sportssession.platform.player.domain.Player;
import com.sportssession.platform.player.infrastructure.PlayerEntity;
import com.sportssession.platform.player.infrastructure.PlayerRepository;
import com.sportssession.platform.player.infrastructure.PlayerSportProfileRepository;
import com.sportssession.platform.shared.domain.MatchFormat;
import com.sportssession.platform.session.domain.ParticipantStatus;
import com.sportssession.platform.session.domain.Session;
import com.sportssession.platform.session.domain.SessionCourt;
import com.sportssession.platform.session.domain.SessionCourtStatus;
import com.sportssession.platform.session.domain.SessionParticipant;
import com.sportssession.platform.session.infrastructure.SessionCourtEntity;
import com.sportssession.platform.session.infrastructure.SessionCourtRepository;
import com.sportssession.platform.session.infrastructure.SessionEntity;
import com.sportssession.platform.session.infrastructure.SessionParticipantEntity;
import com.sportssession.platform.session.infrastructure.SessionParticipantRepository;
import com.sportssession.platform.session.infrastructure.SessionRepository;
import com.sportssession.platform.shared.domain.SportCode;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.springframework.core.io.ClassPathResource;
import javax.sql.DataSource;
import java.time.Clock;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicReference;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import com.sportssession.platform.venue.domain.Court;
import com.sportssession.platform.venue.domain.Venue;
import com.sportssession.platform.venue.infrastructure.CourtEntity;
import com.sportssession.platform.venue.infrastructure.CourtRepository;
import com.sportssession.platform.venue.infrastructure.VenueEntity;
import com.sportssession.platform.venue.infrastructure.VenueRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@ActiveProfiles({"test", "notify04-durable-test"})
@Testcontainers
@AutoConfigureMockMvc
@RecordApplicationEvents
@TestPropertySource(properties = {"app.web-push.enabled=false", "app.turn-call.durable-schema=true"})
class Notify04DurableRuntimeIntegrationTest {
    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:18.4");

    @Autowired private DataSource dataSource;
    @Autowired private MutableClock durableClock;

    @TestConfiguration
    static class ClockConfiguration {
        @Bean @Primary
        MutableClock notify04Clock() { return new MutableClock(); }
    }

    static final class MutableClock extends Clock {
        private final AtomicReference<Instant> time = new AtomicReference<>(
                Instant.now().plusSeconds(2).truncatedTo(ChronoUnit.MICROS));
        @Override public Instant instant() { return time.get(); }
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return Clock.fixed(instant(), zone); }
        void advance(long seconds) { time.updateAndGet(t -> t.plusSeconds(seconds)); }
        void align() { time.updateAndGet(t -> t.isAfter(Instant.now()) ? t : Instant.now().plusSeconds(2).truncatedTo(ChronoUnit.MICROS)); }
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private MatchRepository matchRepository;

    @Autowired
    private MatchParticipantRepository matchParticipantRepository;

    @Autowired
    private SessionRepository sessionRepository;

    @Autowired
    private SessionParticipantRepository sessionParticipantRepository;

    @Autowired
    private SessionCourtRepository sessionCourtRepository;

    @Autowired
    private PlayerRepository playerRepository;

    @Autowired
    private PlayerSportProfileRepository profileRepository;

    @Autowired
    private VenueRepository venueRepository;

    @Autowired
    private CourtRepository courtRepository;

    @Autowired
    private ApplicationEvents events;

    @Autowired
    private TransactionTemplate transactions;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private TurnCallService turnCalls;


    @Test
    void actualApiUsesFiveDurableTablesAndRecoversWithoutReplay() throws Exception {
        assertThat(turnCalls.usesDurableSchema()).isTrue();
        apply("db/notify04/legacy-v18-fixture.sql");
        RuntimeFixture unavailable = createFixture(1, 4);
        UUID missing = createMatchFor(unavailable, 0, unavailable.participantIds());
        durableClock.align();
        assertThatThrownBy(() -> mockMvc.perform(post("/api/matches/{matchId}/start", missing)))
                .hasRootCauseInstanceOf(org.postgresql.util.PSQLException.class);
        assertThat(count("SELECT count(*) FROM sports_private.turn_calls WHERE match_id=?", missing)).isZero();

        // Simulate pre-cutover V18 application having written an active CALLING.
        // DDL must fail atomically before repairing legacy rows or clearing pointers.
        UUID activeId=UUID.randomUUID();
        UUID activeMember=unavailable.participantIds().getFirst();
        jdbc.update("""
                INSERT INTO sports_private.turn_calls
                    (id,match_id,session_id,session_participant_id,player_id,court_id,
                     created_at,expires_at,next_reminder_at,reminder_count,updated_at)
                SELECT ?,?,sp.session_id,sp.id,sp.player_id,sc.court_id,
                    now(),now()+interval '30 seconds',now(),0,now()
                FROM public.session_participants sp JOIN public.session_courts sc ON sc.session_id=sp.session_id
                WHERE sp.id=?
                """,activeId,missing,activeMember);
        assertThatThrownBy(() -> apply("db/notify04/proposed-v19.sql"))
                .isInstanceOf(java.sql.SQLException.class).hasMessageContaining("active CALLING TurnCalls");
        assertThat(jdbc.queryForObject("SELECT to_regclass('sports_private.turn_call_notification_attempts') IS NULL",Boolean.class)).isTrue();
        assertThat(count("SELECT count(*) FROM sports_private.turn_calls WHERE id=? AND next_reminder_at IS NOT NULL",activeId)).isOne();
        assertThat(count("SELECT count(*) FROM sports_private.turn_calls WHERE arrived_at IS NOT NULL AND acknowledged_at IS NULL")).isOne();
        jdbc.update("UPDATE sports_private.turn_calls SET cancelled_at=now(),next_reminder_at=NULL,updated_at=now() WHERE id=?",activeId);

        // No automatic migration. Apply populated fixture and proposal to this test's
        // dedicated disposable container only, in single SQL transactions.
        apply("db/notify04/proposed-v19.sql");
        assertThat(count("SELECT count(*) FROM sports_private.turn_call_notification_attempts WHERE status='LEGACY'")).isEqualTo(15);
        assertThat(turnCalls.claimDue()).isEmpty();

        RuntimeFixture fixture = createFixture(1, 5);
        List<UUID> starters = fixture.participantIds().subList(0, 4);
        UUID a = starters.getFirst(), b = fixture.participantIds().getLast();
        UUID match = createMatchFor(fixture, 0, starters);
        durableClock.align();
        start(match);
        start(match);
        assertThat(matchState(match)).isEqualTo(MatchStatus.CREATED);
        assertThat(count("SELECT count(*) FROM sports_private.match_call_reservations WHERE match_id=? AND released_at IS NULL", match)).isOne();
        assertThat(count("SELECT count(*) FROM sports_private.match_call_reservation_participants WHERE match_id=? AND released_at IS NULL", match)).isEqualTo(4);
        assertThat(count("SELECT count(*) FROM sports_private.turn_call_notification_generations g JOIN sports_private.turn_calls tc ON tc.id=g.turn_call_id WHERE tc.match_id=?", match)).isEqualTo(4);
        assertThat(count("SELECT count(*) FROM sports_private.turn_call_notification_attempts a JOIN sports_private.turn_calls tc ON tc.id=a.turn_call_id WHERE tc.match_id=?", match)).isEqualTo(12);
        // 0 children cannot commit; valid four from the actual API are accepted.
        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO sports_private.match_call_reservations
                    (match_id,session_id,session_court_id,court_id,reserved_at)
                SELECT m.id,m.session_id,m.session_court_id,sc.court_id,now()
                FROM public.matches m JOIN public.session_courts sc ON sc.id=m.session_court_id
                WHERE m.id=?
                """,missing)).isInstanceOf(org.springframework.dao.DataAccessException.class);
        // 5 children cannot commit, and equal cardinality with wrong membership cannot commit.
        assertThatThrownBy(() -> insertReservationChild(match,b)).isInstanceOf(org.springframework.dao.DataAccessException.class);
        assertThatThrownBy(() -> transactions.executeWithoutResult(tx -> {
            jdbc.update("""
                    UPDATE sports_private.match_call_reservation_participants
                    SET released_at=now()+interval '1 hour',release_reason='REPLACED'
                    WHERE match_id=? AND session_participant_id=? AND released_at IS NULL
                    """,match,a);
            insertReservationChild(match,b);
        })).isInstanceOf(org.springframework.dao.DataAccessException.class);
        // Corrupt terminal release reasons/times must fail as a unit.
        assertThatThrownBy(() -> transactions.executeWithoutResult(tx -> {
            jdbc.update("""
                    UPDATE sports_private.match_call_reservation_participants
                    SET released_at=now()+interval '1 hour',release_reason='COMPLETED'
                    WHERE match_id=? AND released_at IS NULL
                    """,match);
            jdbc.update("""
                    UPDATE sports_private.match_call_reservations
                    SET released_at=now()+interval '1 hour',release_reason='CANCELLED'
                    WHERE match_id=?
                    """,match);
        })).isInstanceOf(org.springframework.dao.DataAccessException.class);
        assertThat(count("SELECT count(*) FROM sports_private.match_call_reservation_participants WHERE match_id=? AND released_at IS NULL",match)).isEqualTo(4);


        // A missing V18 next-reminder projection must not hide an authoritative
        // PENDING ledger slot. The claim transaction restores the projection.
        jdbc.update("UPDATE sports_private.turn_calls SET next_reminder_at=NULL WHERE id=?",call(match,a));
        // Competing workers claim the same T0 slot at most once.
        List<TurnCall> first;
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            Future<List<TurnCall>> x = pool.submit(turnCalls::claimDue);
            Future<List<TurnCall>> y = pool.submit(turnCalls::claimDue);
            first = new ArrayList<>(x.get(15, TimeUnit.SECONDS));
            first.addAll(y.get(15, TimeUnit.SECONDS));
        }
        assertThat(first).hasSize(4);
        assertThat(first.stream().map(TurnCall::id).distinct()).hasSize(4);
        assertThat(first.stream().map(TurnCall::reminderCount)).containsOnly(0);
        UUID oldA = call(match, a);
        ack(a, oldA, "ack");
        ack(a, oldA, "ack");
        assertThat(count("SELECT count(*) FROM sports_private.turn_call_acknowledgements WHERE turn_call_id=?", oldA)).isOne();
        assertThat(count("SELECT count(*) FROM sports_private.turn_call_notification_attempts WHERE turn_call_id=? AND status='SUPPRESSED'", oldA)).isEqualTo(3);
        assertThat(matchState(match)).isEqualTo(MatchStatus.CREATED);
        replace(match, a, b);
        UUID oldB = call(match, b);
        replace(match, b, a);
        UUID newA = call(match, a);
        assertThat(newA).isNotEqualTo(oldA).isNotEqualTo(oldB);
        assertThat(count("SELECT count(*) FROM sports_private.turn_calls WHERE match_id=?", match)).isEqualTo(6);
        assertThat(count("SELECT count(*) FROM sports_private.match_call_reservation_participants WHERE match_id=?", match)).isEqualTo(6);
        assertThat(count("SELECT count(*) FROM sports_private.match_call_reservation_participants WHERE match_id=? AND released_at IS NULL", match)).isEqualTo(4);
        mockMvc.perform(post("/api/player-session-access/{token}/turn-calls/{id}/ack", token(a), oldA)).andExpect(status().isNotFound());
        assertThat(count("SELECT count(*) FROM sports_private.turn_call_acknowledgements WHERE turn_call_id=?", oldA)).isOne();
        assertThat(count("SELECT count(*) FROM sports_private.turn_call_acknowledgements WHERE turn_call_id=?", newA)).isZero();
        assertThatThrownBy(() -> jdbc.update("""
                UPDATE sports_private.match_call_reservation_participants
                SET released_at=now()+interval '1 hour',release_reason='REPLACED'
                WHERE match_id=? AND session_participant_id=? AND released_at IS NULL
                """,match,a)).isInstanceOf(org.springframework.dao.DataAccessException.class);
        assertThatThrownBy(() -> jdbc.update("""
                UPDATE sports_private.match_call_reservation_participants SET match_id=?
                WHERE match_id=? AND session_participant_id=? AND released_at IS NULL
                """,missing,match,a)).isInstanceOf(org.springframework.dao.DataAccessException.class);
        assertThatThrownBy(() -> jdbc.update("""
                UPDATE sports_private.turn_call_notification_generations SET turn_call_id=?
                WHERE turn_call_id=?
                """,oldA,newA)).isInstanceOf(org.springframework.dao.DataAccessException.class);
        // Host mutations must remain unmapped (a public Session UUID is not authorization).
        mockMvc.perform(post("/api/sessions/{sessionId}/turn-calls/{id}/ack",fixture.sessionId(),newA)).andExpect(status().isNotFound());
        mockMvc.perform(post("/api/sessions/{sessionId}/turn-calls/{id}/arrive",fixture.sessionId(),newA)).andExpect(status().isNotFound());
        mockMvc.perform(post("/api/sessions/{sessionId}/turn-calls/resend",fixture.sessionId())).andExpect(status().isNotFound());


        List<TurnCall> newFirst = turnCalls.claimDue();
        assertThat(newFirst).hasSize(1);
        assertThat(newFirst.getFirst().id()).isEqualTo(newA);
        // Lose T0 worker after claim; T10/T20 use independent slots, no re-claim.
        durableClock.advance(10);
        List<TurnCall> second = turnCalls.claimDue();
        assertThat(second).hasSize(4);
        assertThat(second.stream().map(TurnCall::reminderCount)).containsOnly(1);
        second.forEach(c -> turnCalls.finishAttempt(c, "DELIVERED"));
        durableClock.advance(10);
        List<TurnCall> third = turnCalls.claimDue();
        assertThat(third).hasSize(4);
        assertThat(third.stream().map(TurnCall::reminderCount)).containsOnly(2);
        third.forEach(c -> turnCalls.finishAttempt(c, "DELIVERY_FAILED"));
        durableClock.advance(10);
        turnCalls.recoverAttempts();
        assertThat(turnCalls.claimDue()).isEmpty();
        assertThat(count("SELECT count(*) FROM sports_private.turn_call_notification_attempts WHERE turn_call_id=? AND status='FAILED' AND failure_code='UNKNOWN_AFTER_CLAIM'", newA)).isOne();
        assertThat(matchState(match)).isEqualTo(MatchStatus.CREATED);
        for (UUID participant : starters.subList(1,4)) ack(participant,call(match,participant),"ack");
        assertThat(matchState(match)).isEqualTo(MatchStatus.CREATED);
        transactions.executeWithoutResult(tx -> {
            turnCalls.markArrived(token(a),newA);
            assertThat(matchState(match)).isEqualTo(MatchStatus.PLAYING);
            tx.setRollbackOnly();
        });
        assertThat(matchState(match)).isEqualTo(MatchStatus.CREATED);
        assertThat(count("SELECT count(*) FROM sports_private.turn_call_acknowledgements WHERE turn_call_id=?",newA)).isZero();
        assertThat(count("SELECT count(*) FROM sports_private.match_call_reservations WHERE match_id=? AND released_at IS NULL",match)).isOne();
        assertThat(count("SELECT count(*) FROM sports_private.match_call_reservation_participants WHERE match_id=? AND released_at IS NULL",match)).isEqualTo(4);
        // Fourth ACK, audit and release are part of the same commit.
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            Future<?> x = pool.submit(() -> { ack(a,newA,"arrive"); return null; });
            Future<?> y = pool.submit(() -> { ack(a,newA,"arrive"); return null; });
            x.get(15, TimeUnit.SECONDS); y.get(15, TimeUnit.SECONDS);
        }
        assertThat(matchState(match)).isEqualTo(MatchStatus.PLAYING);
        assertThat(count("SELECT count(*) FROM sports_private.turn_call_acknowledgements WHERE turn_call_id=? AND action='ARRIVED'", newA)).isOne();
        assertThat(count("SELECT count(*) FROM sports_private.match_call_reservations WHERE match_id=? AND release_reason='STARTED'", match)).isOne();
        assertThat(count("SELECT count(*) FROM sports_private.match_call_reservation_participants WHERE match_id=? AND released_at IS NULL", match)).isZero();
        assertThat(count("SELECT count(*) FROM public.session_audit_events WHERE entity_id=? AND action='MATCH_STARTED'",match)).isOne();
        mockMvc.perform(post("/api/matches/{matchId}/cancel", match)).andExpect(status().isOk());
        assertThat(matchState(match)).isEqualTo(MatchStatus.CANCELLED);

        // Cancellation while CALLING releases reservation and suppresses all pending slots.
        RuntimeFixture other = createFixture(1,4);
        UUID cancelled = createMatchFor(other,0,other.participantIds());
        durableClock.align();
        start(cancelled);
        mockMvc.perform(post("/api/sessions/{sessionId}/cancel",other.sessionId())).andExpect(status().isOk());
        assertThat(count("SELECT count(*) FROM sports_private.match_call_reservations WHERE match_id=? AND release_reason='CANCELLED'",cancelled)).isOne();
        assertThat(count("SELECT count(*) FROM sports_private.turn_call_notification_attempts a JOIN sports_private.turn_calls tc ON tc.id=a.turn_call_id WHERE tc.match_id=? AND a.status='SUPPRESSED'",cancelled)).isEqualTo(12);
        assertThat(turnCalls.claimDue()).isEmpty();
        verifyRestrictedRoles();
        verifyPhysicalResourceRace(true,false);
        verifyPhysicalResourceRace(false,true);
        assertThat(jdbc.queryForObject("SELECT version FROM flyway_schema_history WHERE success AND version IS NOT NULL ORDER BY installed_rank DESC LIMIT 1",String.class)).isEqualTo("18");
    }

    private void verifyPhysicalResourceRace(boolean sameCourt,boolean samePlayers) throws Exception {
        RuntimeFixture one=createFixture(1,4);
        RuntimeFixture two=createRelatedFixture(one,sameCourt,samePlayers);
        UUID first=createMatchFor(one,0,one.participantIds()), second=createMatchFor(two,0,two.participantIds());
        durableClock.align();
        CountDownLatch ready=new CountDownLatch(2), go=new CountDownLatch(1);
        List<Integer> results;
        try (ExecutorService pool=Executors.newFixedThreadPool(2)) {
            Future<Integer> x=pool.submit(() -> raceStart(first,ready,go));
            Future<Integer> y=pool.submit(() -> raceStart(second,ready,go));
            assertThat(ready.await(5,TimeUnit.SECONDS)).isTrue();
            go.countDown();
            results=List.of(x.get(15,TimeUnit.SECONDS),y.get(15,TimeUnit.SECONDS));
        }
        assertThat(results).containsExactlyInAnyOrder(200,409);
        UUID winner=results.getFirst()==200?first:second;
        UUID loser=winner.equals(first)?second:first;
        assertThat(count("SELECT count(*) FROM sports_private.match_call_reservations WHERE match_id=? AND released_at IS NULL",winner)).isOne();
        assertThat(count("SELECT count(*) FROM sports_private.match_call_reservation_participants WHERE match_id=? AND released_at IS NULL",winner)).isEqualTo(4);
        assertThat(count("SELECT count(*) FROM sports_private.turn_calls WHERE match_id=?",loser)).isZero();
        assertThat(count("SELECT count(*) FROM sports_private.match_call_reservations WHERE match_id=?",loser)).isZero();

        // Two independently attempted incomplete child releases cannot commit.
        // The trigger locks the same parent and checks the final four-member set.
        List<UUID> members=jdbc.queryForList("SELECT reservation_id FROM sports_private.match_call_reservation_participants WHERE match_id=? AND released_at IS NULL ORDER BY reservation_id",UUID.class,winner);
        CountDownLatch childReady=new CountDownLatch(2), childGo=new CountDownLatch(1);
        try (ExecutorService pool=Executors.newFixedThreadPool(2)) {
            Future<Boolean> x=pool.submit(() -> rejectedChildRelease(members.get(0),childReady,childGo));
            Future<Boolean> y=pool.submit(() -> rejectedChildRelease(members.get(1),childReady,childGo));
            assertThat(childReady.await(5,TimeUnit.SECONDS)).isTrue();
            childGo.countDown();
            assertThat(x.get(15,TimeUnit.SECONDS)).isTrue();
            assertThat(y.get(15,TimeUnit.SECONDS)).isTrue();
        }
        assertThat(count("SELECT count(*) FROM sports_private.match_call_reservation_participants WHERE match_id=? AND released_at IS NULL",winner)).isEqualTo(4);
        mockMvc.perform(post("/api/matches/{matchId}/cancel",winner)).andExpect(status().isOk());
        assertThat(turnCalls.claimDue()).isEmpty();
    }

    private int raceStart(UUID match,CountDownLatch ready,CountDownLatch go) throws Exception {
        ready.countDown();
        if (!go.await(5,TimeUnit.SECONDS)) throw new IllegalStateException("race timeout");
        return mockMvc.perform(post("/api/matches/{matchId}/start",match)).andReturn().getResponse().getStatus();
    }

    private boolean rejectedChildRelease(UUID reservation,CountDownLatch ready,CountDownLatch go) throws Exception {
        ready.countDown();
        if (!go.await(5,TimeUnit.SECONDS)) throw new IllegalStateException("race timeout");
        try {
            jdbc.update("""
                    UPDATE sports_private.match_call_reservation_participants
                    SET released_at=now()+interval '1 hour',release_reason='REPLACED'
                    WHERE reservation_id=? AND released_at IS NULL
                    """,reservation);
            return false;
        } catch (org.springframework.dao.DataAccessException expected) {
            return expected.getMostSpecificCause().getMessage().contains("exactly four current Match participants");
        }
    }

    private void verifyRestrictedRoles() throws Exception {
        apply("db/notify04/durable-role-fixture.sql");
        RuntimeFixture roleFixture = createFixture(1,4);
        UUID match = createMatchFor(roleFixture,0,roleFixture.participantIds());
        durableClock.align();
        start(match);
        List<TurnCall> claims = transactions.execute(tx -> {
            jdbc.execute("SET LOCAL ROLE notify04_worker_test");
            return turnCalls.claimDue();
        });
        assertThat(claims).hasSize(4);
        UUID player = roleFixture.participantIds().getFirst();
        UUID call = call(match, player);
        UUID token = token(player);
        transactions.executeWithoutResult(tx -> {
            jdbc.execute("SET LOCAL ROLE notify04_runtime_test");
            turnCalls.acknowledge(token, call);
        });
        assertThat(count("SELECT count(*) FROM sports_private.turn_call_acknowledgements WHERE turn_call_id=?", call)).isOne();
        assertThatThrownBy(() -> transactions.executeWithoutResult(tx -> {
            jdbc.execute("SET LOCAL ROLE notify04_runtime_test");
            jdbc.update("DELETE FROM sports_private.turn_call_acknowledgements WHERE turn_call_id=?",call);
        })).isInstanceOf(org.springframework.dao.DataAccessException.class);
        assertThatThrownBy(() -> transactions.executeWithoutResult(tx -> {
            jdbc.execute("SET LOCAL ROLE notify04_worker_test");
            jdbc.execute("TRUNCATE sports_private.turn_call_notification_attempts");
        })).isInstanceOf(org.springframework.dao.DataAccessException.class);
        assertThatThrownBy(() -> transactions.executeWithoutResult(tx -> {
            jdbc.execute("SET LOCAL ROLE notify04_worker_test");
            jdbc.update("UPDATE sports_private.turn_call_acknowledgements SET action='ARRIVED' WHERE turn_call_id=?",call);
        })).isInstanceOf(org.springframework.dao.DataAccessException.class);
        mockMvc.perform(post("/api/matches/{matchId}/cancel",match)).andExpect(status().isOk());
    }

    private void insertReservationChild(UUID match,UUID participant) {
        jdbc.update("""
                INSERT INTO sports_private.match_call_reservation_participants
                    (reservation_id,match_id,session_id,session_participant_id,player_id,reserved_at)
                SELECT gen_random_uuid(),r.match_id,r.session_id,sp.id,sp.player_id,now()
                FROM sports_private.match_call_reservations r JOIN public.session_participants sp ON sp.session_id=r.session_id
                WHERE r.match_id=? AND sp.id=?
                """,match,participant);
    }

    private int count(String sql,Object... args) { return jdbc.queryForObject(sql,Integer.class,args); }
    private UUID token(UUID participant) { return sessionParticipantRepository.findById(participant).orElseThrow().getPersonalAccessToken(); }
    private UUID call(UUID match, UUID participant) {
        return jdbc.queryForObject("SELECT id FROM sports_private.turn_calls WHERE match_id=? AND session_participant_id=? AND cancelled_at IS NULL",UUID.class,match,participant);
    }
    private MatchStatus matchState(UUID match) { return matchRepository.findById(match).orElseThrow().toDomain().status(); }
    private void start(UUID match) throws Exception { mockMvc.perform(post("/api/matches/{matchId}/start",match)).andExpect(status().isOk()); }
    private void ack(UUID participant,UUID call,String action) throws Exception {
        mockMvc.perform(post("/api/player-session-access/{token}/turn-calls/{id}/"+action,token(participant),call)).andExpect(status().isOk());
    }
    private void replace(UUID match,UUID old,UUID next) throws Exception {
        mockMvc.perform(post("/api/matches/{matchId}/participants/{participantId}/replace",match,old)
                .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                .content("{\"replacementSessionParticipantId\":\""+next+"\"}")).andExpect(status().isOk());
    }
    private void apply(String resource) throws Exception {
        try (var connection=dataSource.getConnection(); var statement=connection.createStatement()) {
            connection.setAutoCommit(false);
            statement.execute(new ClassPathResource(resource).getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
            connection.commit();
        }
    }

    private RuntimeFixture createRelatedFixture(RuntimeFixture original, boolean sameCourt, boolean samePlayers) {
        Instant now = Instant.now().minusSeconds(60);
        UUID venueId = sessionRepository.findById(original.sessionId()).orElseThrow().toDomain().venueId();
        Session session = Session.create(venueId, "Related fixture", SportCode.BADMINTON,
                MatchFormat.DOUBLES, now.plus(1, ChronoUnit.HOURS), now.plus(3, ChronoUnit.HOURS), now)
                .start(now.plusSeconds(1));
        UUID sessionId = sessionRepository.saveAndFlush(SessionEntity.from(session)).getId();
        UUID physicalCourtId = sameCourt
                ? sessionCourtRepository.findById(original.courtIds().getFirst()).orElseThrow().toDomain().courtId()
                : courtRepository.saveAndFlush(CourtEntity.from(Court.create(venueId,
                    "Related " + UUID.randomUUID(), SportCode.BADMINTON, true, now))).getId();
        UUID sessionCourtId = sessionCourtRepository.saveAndFlush(SessionCourtEntity.from(
                SessionCourt.allocate(sessionId, physicalCourtId, now.plusSeconds(2)))).getId();
        List<UUID> participants = new ArrayList<>();
        for (int index = 0; index < 4; index++) {
            UUID playerId = samePlayers ? sessionParticipantRepository.findById(original.participantIds().get(index)).orElseThrow().toDomain().playerId()
                    : playerRepository.saveAndFlush(PlayerEntity.from(Player.create("Related " + UUID.randomUUID(), now))).getId();
            SessionParticipant waiting = SessionParticipant.register(sessionId, playerId,
                    index + 1, UUID.randomUUID(), now).checkIn(now.plusSeconds(2));
            participants.add(sessionParticipantRepository.saveAndFlush(SessionParticipantEntity.from(waiting)).getId());
        }
        return new RuntimeFixture(sessionId, List.of(sessionCourtId), participants);
    }

    private RuntimeFixture createFixture(int courtCount, int participantCount) {
        // Session start and check-in are historical; API clock must not precede fixture timestamps.
        Instant now = Instant.now().minusSeconds(60);
        Venue venue = Venue.create("Venue " + UUID.randomUUID(), null, true, now);
        UUID venueId = venueRepository
                .saveAndFlush(VenueEntity.from(venue))
                .getId();

        Session session = Session.create(
                venueId,
                "Start Match Session",
                SportCode.BADMINTON,
                MatchFormat.DOUBLES,
                now.plus(1, ChronoUnit.HOURS),
                now.plus(3, ChronoUnit.HOURS),
                now
        ).start(now.plusSeconds(1));
        UUID sessionId = sessionRepository
                .saveAndFlush(SessionEntity.from(session))
                .getId();

        List<UUID> sessionCourtIds = new ArrayList<>();
        for (int index = 0; index < courtCount; index++) {
            Court court = Court.create(
                    venueId,
                    "Court " + UUID.randomUUID(),
                    SportCode.BADMINTON,
                    true,
                    now
            );
            UUID courtId = courtRepository
                    .saveAndFlush(CourtEntity.from(court))
                    .getId();
            SessionCourt sessionCourt = SessionCourt.allocate(
                    sessionId,
                    courtId,
                    now.plusSeconds(2)
            );
            sessionCourtIds.add(sessionCourtRepository
                    .saveAndFlush(SessionCourtEntity.from(sessionCourt))
                    .getId());
        }

        List<UUID> participantIds = new ArrayList<>();
        for (int index = 0; index < participantCount; index++) {
            Player player = Player.create("Player " + UUID.randomUUID(), now);
            UUID playerId = playerRepository
                    .saveAndFlush(PlayerEntity.from(player))
                    .getId();
            SessionParticipant waiting = SessionParticipant.register(
                    sessionId,
                    playerId,
                    index + 1,
                    UUID.randomUUID(),
                    now
            ).checkIn(now.plusSeconds(2));
            participantIds.add(sessionParticipantRepository
                    .saveAndFlush(SessionParticipantEntity.from(waiting))
                    .getId());
        }

        return new RuntimeFixture(sessionId, sessionCourtIds, participantIds);
    }

    private UUID createMatchFor(
            RuntimeFixture fixture,
            int courtIndex,
            List<UUID> participantIds
    ) {
        return createMatch(
                fixture.sessionId(),
                fixture.courtIds().get(courtIndex),
                participantIds,
                false
        );
    }

    private UUID createMatch(
            UUID sessionId,
            UUID sessionCourtId,
            List<UUID> participantIds,
            boolean reversePersistenceOrder
    ) {
        Match match = Match.create(
                sessionId,
                sessionCourtId,
                MatchSource.MANUAL,
                Instant.now()
        );
        matchRepository.saveAndFlush(MatchEntity.from(match));

        List<MatchParticipantEntity> assignments = new ArrayList<>(List.of(
                participantEntity(match.id(), participantIds.get(0), TeamSide.A, 1),
                participantEntity(match.id(), participantIds.get(1), TeamSide.A, 2),
                participantEntity(match.id(), participantIds.get(2), TeamSide.B, 1),
                participantEntity(match.id(), participantIds.get(3), TeamSide.B, 2)
        ));
        if (reversePersistenceOrder) {
            Collections.reverse(assignments);
        }
        matchParticipantRepository.saveAllAndFlush(assignments);

        return match.id();
    }

    private MatchParticipantEntity participantEntity(
            UUID matchId,
            UUID participantId,
            TeamSide teamSide,
            int teamSlot
    ) {
        return MatchParticipantEntity.from(MatchParticipant.assign(
                matchId,
                participantId,
                teamSide,
                teamSlot
        ));
    }

    private record RuntimeFixture(
            UUID sessionId,
            List<UUID> courtIds,
            List<UUID> participantIds
    ) {
        private RuntimeFixture {
            courtIds = List.copyOf(courtIds);
            participantIds = List.copyOf(participantIds);
        }
    }
}
