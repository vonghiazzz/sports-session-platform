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
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.flywaydb.core.Flyway;
import com.sportssession.platform.notification.turncall.DurableNotificationWorker;
import com.sportssession.platform.notification.turncall.DurableNotificationWorkerConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import com.sportssession.platform.notification.turncall.TurnCallReminderScheduler;
import com.sportssession.platform.notification.push.PlayerTurnPushDeliveryService;
import com.sportssession.platform.notification.push.PlayerTurnMessage;
import com.sportssession.platform.notification.push.WebPushGateway;
import com.sportssession.platform.session.infrastructure.PlayerPushSubscriptionRepository;
import com.sportssession.platform.shared.observability.SportsPlatformMetrics;
import static com.sportssession.platform.support.PostgreSqlFailure.expect;
import static com.sportssession.platform.support.PostgreSqlFailure.verify;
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
@org.springframework.test.annotation.DirtiesContext(classMode = org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
@ActiveProfiles({"test", "notify04-durable-test"})
@Testcontainers
@AutoConfigureMockMvc
@RecordApplicationEvents
@TestPropertySource(properties = {"app.web-push.enabled=false", "app.turn-call.durable-schema=true"})
class Notify04DurableRuntimeIntegrationTest {
    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:18.4")
            .withEnv("POSTGRES_HOST_AUTH_METHOD", "scram-sha-256");
    private static final String RUNTIME = "notify04_runtime_test";
    private static final String WORKER = "notify04_worker_test";
    private static final String RUNTIME_PASSWORD = UUID.randomUUID().toString();
    private static final String WORKER_PASSWORD = UUID.randomUUID().toString();

    private static DataSource ownerSource() {
        return new DriverManagerDataSource(POSTGRES.getJdbcUrl(),POSTGRES.getUsername(),POSTGRES.getPassword());
    }

    private static DataSource workerSource() {
        return new DriverManagerDataSource(POSTGRES.getJdbcUrl(),WORKER,WORKER_PASSWORD);
    }

    @DynamicPropertySource
    static void isolatedLogins(DynamicPropertyRegistry registry) {
        if (!POSTGRES.isRunning()) POSTGRES.start();
        // Provision as the disposable migration owner before the Spring runtime boots.
        DataSource owner = ownerSource();
        Flyway.configure().dataSource(owner).locations("classpath:db/migration").load().migrate();
        JdbcTemplate admin = new JdbcTemplate(owner);
        admin.execute("CREATE ROLE "+RUNTIME+" LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '"+RUNTIME_PASSWORD+"'");
        admin.execute("CREATE ROLE "+WORKER+" LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '"+WORKER_PASSWORD+"'");
        admin.execute("REVOKE CREATE ON SCHEMA public FROM PUBLIC");
        admin.execute("REVOKE TEMPORARY ON DATABASE "+POSTGRES.getDatabaseName()+" FROM PUBLIC");
        // Existing application DML needed by this isolated full API fixture.
        // No new-table default grants; proposal privileges are installed separately.
        admin.execute("GRANT USAGE ON SCHEMA public,sports_private TO "+RUNTIME+","+WORKER);
        admin.execute("GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO "+RUNTIME);
        admin.execute("REVOKE INSERT,UPDATE,DELETE ON public.flyway_schema_history FROM "+RUNTIME);
        admin.execute("GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO "+RUNTIME);
        admin.execute("GRANT SELECT,INSERT,UPDATE ON sports_private.turn_calls TO "+RUNTIME);
        admin.execute("GRANT SELECT,INSERT,UPDATE,DELETE ON sports_private.player_push_subscriptions TO "+RUNTIME);
        registry.add("spring.datasource.url",POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username",()->RUNTIME);
        registry.add("spring.datasource.password",()->RUNTIME_PASSWORD);
        registry.add("spring.flyway.enabled",()->"false");
    }

    @Autowired private DataSource dataSource;
    private DurableNotificationWorker worker;
    private final JdbcTemplate jdbc = new JdbcTemplate(ownerSource());
    private final TransactionTemplate ownerTransactions = new TransactionTemplate(new DataSourceTransactionManager(jdbc.getDataSource()));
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
    private TurnCallService turnCalls;


    @Test
    void actualApiUsesFiveDurableTablesAndRecoversWithoutReplay() throws Exception {
        assertThat(turnCalls.usesDurableSchema()).isTrue();
        assertThat(new JdbcTemplate(dataSource).queryForObject("SELECT current_user::text",String.class)).isEqualTo(RUNTIME);
        assertThat(jdbc.queryForObject("SELECT current_user::text",String.class)).isEqualTo(POSTGRES.getUsername());
        apply("db/notify04/legacy-v18-fixture.sql");
        RuntimeFixture unavailable = createFixture(1, 4);
        UUID missing = createMatchFor(unavailable, 0, unavailable.participantIds());
        durableClock.align();
        expect(() -> mockMvc.perform(post("/api/matches/{matchId}/start", missing)),
                "42P01","match_call_reservations");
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
        expect(() -> apply("db/notify04/proposed-v19.sql"),"P0001","active CALLING TurnCalls");
        assertThat(jdbc.queryForObject("SELECT to_regclass('sports_private.turn_call_notification_attempts') IS NULL",Boolean.class)).isTrue();
        assertThat(count("SELECT count(*) FROM sports_private.turn_calls WHERE id=? AND next_reminder_at IS NOT NULL",activeId)).isOne();
        assertThat(count("SELECT count(*) FROM sports_private.turn_calls WHERE arrived_at IS NOT NULL AND acknowledged_at IS NULL")).isOne();
        jdbc.update("UPDATE sports_private.turn_calls SET cancelled_at=now(),next_reminder_at=NULL,updated_at=now() WHERE id=?",activeId);

        // No automatic migration. Apply populated fixture and proposal to this test's
        // dedicated disposable container only, in single SQL transactions.
        apply("db/notify04/proposed-v19.sql");
        apply("db/notify04/durable-role-fixture.sql");
        worker = configuredWorker();
        assertThat(count("SELECT count(*) FROM sports_private.turn_call_notification_attempts WHERE status='LEGACY'")).isEqualTo(15);
        assertThat(worker.claimDue()).isEmpty();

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
        expect(() -> jdbc.update("""
                INSERT INTO sports_private.match_call_reservations
                    (match_id,session_id,session_court_id,court_id,reserved_at)
                SELECT m.id,m.session_id,m.session_court_id,sc.court_id,now()
                FROM public.matches m JOIN public.session_courts sc ON sc.id=m.session_court_id
                WHERE m.id=?
                """,missing), "P0001", "active reservation requires exactly four current Match participants");
        // 5 children cannot commit, and equal cardinality with wrong membership cannot commit.
        expect(() -> insertReservationChild(match,b), "P0001", "active reservation requires exactly four current Match participants");
        expect(() -> ownerTransactions.executeWithoutResult(tx -> {
            jdbc.update("""
                    UPDATE sports_private.match_call_reservation_participants
                    SET released_at=now()+interval '1 hour',release_reason='REPLACED'
                    WHERE match_id=? AND session_participant_id=? AND released_at IS NULL
                    """,match,a);
            insertReservationChild(match,b);
        }), "P0001", "active reservation requires exactly four current Match participants");
        // Corrupt terminal release reasons/times must fail as a unit.
        expect(() -> ownerTransactions.executeWithoutResult(tx -> {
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
        }), "P0001", "terminal reservation release must match four current children");
        assertThat(count("SELECT count(*) FROM sports_private.match_call_reservation_participants WHERE match_id=? AND released_at IS NULL",match)).isEqualTo(4);


        // A missing V18 next-reminder projection must not hide an authoritative
        // PENDING ledger slot. The claim transaction restores the projection.
        jdbc.update("UPDATE sports_private.turn_calls SET next_reminder_at=NULL WHERE id=?",call(match,a));
        // Competing workers claim the same T0 slot at most once.
        List<TurnCall> first;
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            Future<List<TurnCall>> x = pool.submit(worker::claimDue);
            Future<List<TurnCall>> y = pool.submit(worker::claimDue);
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
        expect(() -> jdbc.update("""
                UPDATE sports_private.match_call_reservation_participants
                SET released_at=now()+interval '1 hour',release_reason='REPLACED'
                WHERE match_id=? AND session_participant_id=? AND released_at IS NULL
                """,match,a), "P0001", "active reservation requires exactly four current Match participants");
        expect(() -> jdbc.update("""
                UPDATE sports_private.match_call_reservation_participants SET match_id=?
                WHERE match_id=? AND session_participant_id=? AND released_at IS NULL
                """,missing,match,a), "P0001", "reservation child identity is immutable");
        expect(() -> jdbc.update("""
                UPDATE sports_private.turn_call_notification_generations SET turn_call_id=?
                WHERE turn_call_id=?
                """,oldA,newA), "P0001", "notification generation is append-only");
        // Host mutations must remain unmapped (a public Session UUID is not authorization).
        mockMvc.perform(post("/api/sessions/{sessionId}/turn-calls/{id}/ack",fixture.sessionId(),newA)).andExpect(status().isNotFound());
        mockMvc.perform(post("/api/sessions/{sessionId}/turn-calls/{id}/arrive",fixture.sessionId(),newA)).andExpect(status().isNotFound());
        mockMvc.perform(post("/api/sessions/{sessionId}/turn-calls/resend",fixture.sessionId())).andExpect(status().isNotFound());


        List<TurnCall> newFirst = worker.claimDue();
        assertThat(newFirst).hasSize(1);
        assertThat(newFirst.getFirst().id()).isEqualTo(newA);
        // Lose T0 worker after claim; T10/T20 use independent slots, no re-claim.
        durableClock.advance(10);
        List<TurnCall> second = worker.claimDue();
        assertThat(second).hasSize(4);
        assertThat(second.stream().map(TurnCall::reminderCount)).containsOnly(1);
        second.forEach(c -> worker.finishAttempt(c, "DELIVERED"));
        durableClock.advance(10);
        List<TurnCall> third = worker.claimDue();
        assertThat(third).hasSize(4);
        assertThat(third.stream().map(TurnCall::reminderCount)).containsOnly(2);
        third.forEach(c -> worker.finishAttempt(c, "DELIVERY_FAILED"));
        durableClock.advance(10);
        worker.recoverAttempts();
        assertThat(worker.claimDue()).isEmpty();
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
        assertThat(worker.claimDue()).isEmpty();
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
        assertThat(worker.claimDue()).isEmpty();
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
            verify(expected,"P0001","active reservation requires exactly four current Match participants");
            return true;
        }
    }

    private DurableNotificationWorker configuredWorker() {
        ApplicationContextRunner context = new ApplicationContextRunner()
                .withInitializer(c -> c.getEnvironment().setActiveProfiles("notify04-durable-test"))
                .withUserConfiguration(DurableNotificationWorkerConfiguration.class)
                // Each short-lived context owns its own runtime-login datasource.
                // It must not close the main API Hikari pool when it shuts down.
                .withBean(DataSource.class, () -> new DriverManagerDataSource(
                        POSTGRES.getJdbcUrl(),RUNTIME,RUNTIME_PASSWORD))
                .withBean(Clock.class, () -> durableClock)
                .withPropertyValues("app.turn-call.durable-schema=true","app.web-push.enabled=true");
        context.run(c -> {
            assertThat(c).hasFailed();
            assertThat(c.getStartupFailure()).hasRootCauseMessage("Dedicated notification worker database configuration is required");
        });
        context.withPropertyValues("app.turn-call.worker.url="+POSTGRES.getJdbcUrl(),
                "app.turn-call.worker.username="+WORKER,"app.turn-call.worker.password=wrong-test-password")
                .run(c -> {
                    assertThat(c).hasFailed();
                    assertThat(c.getStartupFailure()).hasRootCauseMessage("Dedicated notification worker database connection or grants are invalid");
                });
        AtomicReference<DurableNotificationWorker> configured = new AtomicReference<>();
        context.withPropertyValues("app.turn-call.worker.url="+POSTGRES.getJdbcUrl(),
                "app.turn-call.worker.username="+WORKER,"app.turn-call.worker.password="+WORKER_PASSWORD)
                .run(c -> {
                    assertThat(c).hasNotFailed().hasSingleBean(DurableNotificationWorker.class);
                    configured.set(c.getBean(DurableNotificationWorker.class));
                });
        return java.util.Objects.requireNonNull(configured.get());
    }

    private void verifyRestrictedRoles() throws Exception {
        JdbcTemplate runtime = new JdbcTemplate(dataSource);
        JdbcTemplate jobs = new JdbcTemplate(workerSource());
        assertThat(runtime.queryForObject("SELECT session_user::text",String.class)).isEqualTo(RUNTIME);
        assertThat(jobs.queryForObject("SELECT session_user::text",String.class)).isEqualTo(WORKER);
        assertThatThrownBy(() -> DurableNotificationWorker.connect(null,WORKER,WORKER_PASSWORD,dataSource,durableClock))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("configuration is required");
        assertThatThrownBy(() -> DurableNotificationWorker.connect(POSTGRES.getJdbcUrl(),WORKER,"wrong-test-password",dataSource,durableClock))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("connection or grants are invalid");
        assertThatThrownBy(() -> DurableNotificationWorker.connect(POSTGRES.getJdbcUrl(),POSTGRES.getUsername(),POSTGRES.getPassword(),dataSource,durableClock))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("distinct restricted LOGIN");
        assertThatThrownBy(() -> DurableNotificationWorker.connect(POSTGRES.getJdbcUrl(),RUNTIME,RUNTIME_PASSWORD,dataSource,durableClock))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("distinct restricted LOGIN");

        RuntimeFixture roleFixture = createFixture(1,4);
        UUID match = createMatchFor(roleFixture,0,roleFixture.participantIds());
        durableClock.align();
        start(match);
        java.util.Map<UUID,String> expectedEndpoints = new java.util.HashMap<>();
        for (UUID participant : roleFixture.participantIds()) {
            expectedEndpoints.put(call(match,participant),"https://example.invalid/push/"+participant);
            jdbc.update("""
                    INSERT INTO sports_private.player_push_subscriptions
                        (id,session_participant_id,endpoint,p256dh,auth,created_at,updated_at)
                    VALUES (gen_random_uuid(),?,?,'fixture-key','fixture-auth',now(),now())
                    """,participant,"https://example.invalid/push/"+participant);
        }

        // Verify actual scheduler and delivery classes, with only the external
        // network boundary stubbed. JPA recipient/court fallback is forbidden.
        PlayerPushSubscriptionRepository noRuntimeSubscriptions = org.mockito.Mockito.mock(PlayerPushSubscriptionRepository.class);
        CourtRepository noRuntimeCourts = org.mockito.Mockito.mock(CourtRepository.class);
        SportsPlatformMetrics metrics = org.mockito.Mockito.mock(SportsPlatformMetrics.class);
        List<PlayerTurnMessage> sends = new ArrayList<>();
        WebPushGateway gateway = (target,message,ttl) -> {
            assertThat(target.endpoint()).isEqualTo(expectedEndpoints.get(message.turnCallId()));
            assertThat(ttl).isBetween(1,30);
            sends.add(message);
            return 201;
        };
        PlayerTurnPushDeliveryService delivery = new PlayerTurnPushDeliveryService(
                noRuntimeSubscriptions,noRuntimeCourts,gateway,turnCalls,durableClock,metrics);
        List<Runnable> queued = new ArrayList<>();
        TurnCallReminderScheduler scheduler = new TurnCallReminderScheduler(turnCalls,delivery,queued::add);

        // A missing worker must not claim via the application datasource.
        scheduler.deliverDue();
        assertThat(queued).isEmpty();
        assertThatThrownBy(() -> turnCalls.claimDue()).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("dedicated worker datasource");
        assertThat(count("SELECT count(*) FROM sports_private.turn_calls WHERE match_id=? AND reminder_count=0",match)).isEqualTo(4);
        scheduler.configureDurableWorker(worker);
        delivery.configureDurableWorker(worker);
        scheduler.deliverDue();
        assertThat(queued).hasSize(4);
        UUID player = roleFixture.participantIds().getFirst();
        UUID call = call(match, player);
        ack(player,call,"ack");
        queued.forEach(Runnable::run);
        queued.clear();
        assertThat(sends).hasSize(3).allMatch(message -> !message.turnCallId().equals(call) && message.notificationAttempt()==1);
        assertThat(sends.stream().map(PlayerTurnMessage::turnCallId).distinct()).hasSize(3);
        assertThat(count("SELECT count(*) FROM sports_private.turn_call_acknowledgements WHERE turn_call_id=?",call)).isOne();
        assertThat(count("SELECT count(*) FROM sports_private.turn_call_notification_attempts WHERE turn_call_id=? AND status='SUPPRESSED'",call)).isEqualTo(3);
        durableClock.advance(10);
        scheduler.deliverDue();
        assertThat(queued).hasSize(3);
        queued.forEach(Runnable::run);
        queued.clear();
        assertThat(sends).hasSize(6);
        assertThat(sends.subList(3,6)).allMatch(message -> message.notificationAttempt()==2 && !message.turnCallId().equals(call));
        durableClock.advance(10);
        scheduler.deliverDue();
        assertThat(queued).hasSize(3);
        queued.clear(); // process crash after commit and before gateway invocation
        durableClock.advance(30);
        scheduler.deliverDue();
        assertThat(queued).isEmpty();
        assertThat(sends).hasSize(6);
        assertThat(count("""
                SELECT count(*) FROM sports_private.turn_call_notification_attempts a
                JOIN sports_private.turn_calls tc ON tc.id=a.turn_call_id
                WHERE tc.match_id=? AND a.status='FAILED' AND a.failure_code='UNKNOWN_AFTER_CLAIM'
                """,match)).isEqualTo(3);
        assertThat(matchState(match)).isEqualTo(MatchStatus.CREATED);
        org.mockito.Mockito.verifyNoInteractions(noRuntimeSubscriptions,noRuntimeCourts);

        for (JdbcTemplate principal : List.of(runtime,jobs)) {
            for (String table : List.of("match_call_reservations","match_call_reservation_participants")) {
                String qualified = "sports_private."+table;
                int before = count("SELECT count(*) FROM "+qualified);
                expect(() -> principal.execute("TRUNCATE "+qualified),"42501","permission denied for table "+table);
                assertThat(count("SELECT count(*) FROM "+qualified)).isEqualTo(before);
            }
        }
        expect(() -> runtime.update("DELETE FROM sports_private.turn_call_acknowledgements WHERE turn_call_id=?",call),
                "42501","permission denied for table turn_call_acknowledgements");
        expect(() -> jobs.update("UPDATE public.matches SET status=status WHERE id=?",match),"42501","permission denied for table matches");
        expect(() -> jobs.update("UPDATE public.sessions SET status=status WHERE id=?",roleFixture.sessionId()),"42501","permission denied for table sessions");
        expect(() -> jobs.update("UPDATE sports_private.match_call_reservations SET release_reason='CANCELLED' WHERE match_id=?",match),"42501","permission denied for table match_call_reservations");
        expect(() -> jobs.update("UPDATE sports_private.match_call_reservation_participants SET release_reason='CANCELLED' WHERE match_id=?",match),"42501","permission denied for table match_call_reservation_participants");
        expect(() -> jobs.update("UPDATE sports_private.turn_call_acknowledgements SET action='ARRIVED' WHERE turn_call_id=?",call),"42501","permission denied for table turn_call_acknowledgements");
        expect(() -> jobs.update("UPDATE sports_private.turn_calls SET acknowledged_at=now() WHERE id=?",call),"42501","permission denied for table turn_calls");
        expect(() -> jobs.execute("TRUNCATE sports_private.turn_call_notification_attempts"),"42501","permission denied for table turn_call_notification_attempts");
        expect(() -> jobs.execute("CREATE TABLE sports_private.worker_forbidden(id int)"),"42501","permission denied for schema sports_private");
        expect(() -> jobs.execute("ALTER TABLE sports_private.turn_calls DISABLE TRIGGER ALL"),"42501","must be owner of table turn_calls");
        expect(() -> jobs.execute("CREATE ROLE notify04_forbidden_role"),"42501","permission denied to create role");
        expect(() -> jobs.execute("SET ROLE "+RUNTIME),"42501","permission denied to set role");
        expect(() -> jobs.execute("SET ROLE "+POSTGRES.getUsername()),"42501","permission denied to set role");
        expect(() -> runtime.execute("CREATE TABLE sports_private.runtime_forbidden(id int)"),"42501","permission denied for schema sports_private");
        assertThat(count("SELECT count(*) FROM sports_private.match_call_reservation_participants WHERE match_id=? AND released_at IS NULL",match)).isEqualTo(4);
        assertThat(count("SELECT count(*) FROM sports_private.turn_call_acknowledgements WHERE turn_call_id=? AND action='ACKNOWLEDGED'",call)).isOne();
        for (UUID pending : roleFixture.participantIds().subList(1,4)) ack(pending,call(match,pending),"ack");
        assertThat(matchState(match)).isEqualTo(MatchStatus.PLAYING);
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
        try (var connection=ownerSource().getConnection(); var statement=connection.createStatement()) {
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
