package com.sportssession.platform.notification.turncall;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.Statement;
import java.sql.Timestamp;
import java.util.UUID;
import java.time.Instant;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import static com.sportssession.platform.support.PostgreSqlFailure.expect;
import java.util.List;
import java.util.Map;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import javax.sql.DataSource;

import static org.assertj.core.api.Assertions.assertThat;

@Testcontainers
class Notify04ProposedV19DdlPostgresTest {

    @Container
    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>("postgres:18.4");

    @Test
    void proposedDdlAppliesToPopulatedDisposableV18SchemaWithoutCreatingFlywayV19() throws Exception {
        DataSource dataSource = new DriverManagerDataSource(
                POSTGRES.getJdbcUrl(),
                POSTGRES.getUsername(),
                POSTGRES.getPassword()
        );
        Flyway.configure()
                .dataSource(dataSource)
                .locations("classpath:db/migration")
                .load()
                .migrate();

        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        String migrationHead = jdbc.queryForObject("""
                SELECT version
                FROM flyway_schema_history
                WHERE success = TRUE AND version IS NOT NULL
                ORDER BY installed_rank DESC
                LIMIT 1
                """, String.class);
        assertThat(migrationHead).isEqualTo("18");

        // Legacy fixture contains four independent calls, including arrival-only data.
        executeScript(dataSource, "db/notify04/legacy-v18-fixture.sql");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM sports_private.turn_calls", Integer.class)).isEqualTo(4);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM sports_private.turn_calls WHERE arrived_at IS NOT NULL AND acknowledged_at IS NULL", Integer.class)).isEqualTo(1);
        TurnCallRepository v18 = new TurnCallRepository(jdbc);
        TurnCall old = v18.findForMatch(UUID.fromString("50000000-0000-0000-0000-000000000001"))
                .stream().filter(row -> row.acknowledgedAt() != null).findFirst().orElseThrow();
        Instant replacementTime = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        // The predicate-qualified ON CONFLICT must also infer the V18 full unique key.
        assertThat(v18.insertForParticipant(old.matchId(), old.sessionId(), old.courtId(),
                old.sessionParticipantId(), replacementTime)).isZero();
        verifyAtomicDdlRollback(dataSource, jdbc);
        executeScript(dataSource, "db/notify04/proposed-v19.sql");

        assertThat(jdbc.queryForObject("SELECT count(*) FROM sports_private.turn_calls WHERE arrived_at IS NOT NULL AND acknowledged_at IS NULL", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM sports_private.turn_call_notification_generations WHERE reason = 'LEGACY_CUTOVER'", Integer.class)).isEqualTo(4);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM sports_private.turn_call_notification_attempts WHERE status = 'LEGACY'", Integer.class)).isEqualTo(12);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM sports_private.turn_calls WHERE next_reminder_at IS NOT NULL", Integer.class)).isZero();

        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM information_schema.tables
                WHERE table_schema = 'sports_private'
                  AND table_name IN (
                    'turn_call_notification_generations',
                    'turn_call_notification_attempts',
                    'turn_call_acknowledgements',
                    'match_call_reservations',
                    'match_call_reservation_participants'
                  )
                """, Integer.class)).isEqualTo(5);

        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM pg_constraint
                WHERE conname IN (
                    'uk_matches_call_reservation_identity',
                    'uk_turn_calls_ack_identity',
                    'uk_match_call_reservations_match_session',
                    'fk_turn_call_acknowledgements_player_actor',
                    'fk_match_call_reservation_participants_parent'
                )
                """, Integer.class)).isEqualTo(5);

        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM pg_trigger
                WHERE tgname = 'trg_turn_call_acknowledgements_append_only'
                  AND NOT tgisinternal
                """, Integer.class)).isEqualTo(1);

        assertThat(jdbc.queryForObject("""
                SELECT version
                FROM flyway_schema_history
                WHERE success = TRUE AND version IS NOT NULL
                ORDER BY installed_rank DESC
                LIMIT 1
                """, String.class)).isEqualTo("18");

        UUID call = jdbc.queryForObject("SELECT id FROM sports_private.turn_calls ORDER BY id LIMIT 1", UUID.class);
        expect(() -> jdbc.update("""
                INSERT INTO sports_private.turn_call_notification_attempts
                    (turn_call_id, generation, attempt_number, scheduled_at, status)
                VALUES (?, 1, 4, CURRENT_TIMESTAMP, 'PENDING')
                """, call), "23514", "chk_turn_call_notification_attempt_number");
        expect(() -> jdbc.update("""
                UPDATE sports_private.turn_call_notification_attempts
                SET status = 'CLAIMED', claim_token = gen_random_uuid(), claimed_at = CURRENT_TIMESTAMP
                WHERE turn_call_id = ? AND attempt_number = 1
                """, call), "P0001", "notification attempt cannot be replayed");
        jdbc.update("""
                INSERT INTO sports_private.turn_call_acknowledgements
                    (id, turn_call_id, match_id, session_id, session_participant_id,
                    actor_type, actor_ref, action, idempotency_key, occurred_at)
                SELECT gen_random_uuid(), id, match_id, session_id, session_participant_id,
                    'PLAYER', session_participant_id, 'ACKNOWLEDGED', gen_random_uuid(), CURRENT_TIMESTAMP
                FROM sports_private.turn_calls WHERE id = ?
                """, call);
        expect(() -> jdbc.update("UPDATE sports_private.turn_call_acknowledgements SET action = 'ARRIVED'"), "P0001", "turn_call_acknowledgements is append-only");
        expect(() -> jdbc.update("DELETE FROM sports_private.turn_call_acknowledgements"), "P0001", "turn_call_acknowledgements is append-only");
        expect(() -> jdbc.execute("TRUNCATE sports_private.turn_call_acknowledgements"), "P0001", "turn_call_acknowledgements is append-only");
        UUID unacknowledgedHistory = jdbc.queryForObject("SELECT id FROM sports_private.turn_calls WHERE id<>? ORDER BY id LIMIT 1",UUID.class,call);
        // PG18 reports restrict_violation (23001) for ON DELETE RESTRICT,
        // distinct from a missing referenced parent (23503).
        expect(() -> jdbc.update("DELETE FROM sports_private.turn_calls WHERE id = ?", unacknowledgedHistory), "23001", "fk_turn_call_notification_generations_call");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM sports_private.turn_calls WHERE id=?",Integer.class,unacknowledgedHistory)).isOne();
        expect(() -> jdbc.update("""
                INSERT INTO sports_private.turn_call_notification_generations
                    (turn_call_id,generation,reason,actor_type,idempotency_key,created_at)
                VALUES (?,1,'INITIAL_CALL','SYSTEM',gen_random_uuid(),now())
                """,UUID.randomUUID()),"23503","fk_turn_call_notification_generations_call");

        verifyReplacementAndDurableLedger(dataSource, jdbc, old);

    }

    private void verifyAtomicDdlRollback(DataSource source, JdbcTemplate jdbc) throws Exception {
        List<String> rowsBefore = snapshots(jdbc);
        List<Map<String,Object>> constraintsBefore = constraints(jdbc);
        List<Map<String,Object>> relationsBefore = relations(jdbc);
        String sql = new ClassPathResource("db/notify04/proposed-v19.sql").getContentAsString(StandardCharsets.UTF_8);
        String marker = "-- Existing TurnCalls are legacy post-PLAYING calls.";
        int boundary = sql.indexOf(marker);
        assertThat(boundary).isPositive();
        try (Connection connection = source.getConnection(); Statement statement = connection.createStatement()) {
            connection.setAutoCommit(false);
            statement.execute(sql.substring(0,boundary));
            try (var result = statement.executeQuery("""
                    SELECT to_regclass('sports_private.match_call_reservations') IS NOT NULL,
                        to_regclass('sports_private.idx_turn_call_notification_attempts_due') IS NOT NULL,
                        EXISTS(SELECT 1 FROM pg_constraint WHERE conname='uk_matches_call_reservation_identity'),
                        (SELECT count(*) FROM sports_private.turn_call_notification_generations)=0,
                        (SELECT count(*) FROM sports_private.turn_calls WHERE arrived_at IS NOT NULL AND acknowledged_at IS NULL)=0
                    """)) {
                assertThat(result.next()).isTrue();
                for (int column=1;column<=5;column++) assertThat(result.getBoolean(column)).isTrue();
            }
            expect(() -> statement.execute("DO $failure$ BEGIN RAISE EXCEPTION 'NOTIFY04 injected mid-migration failure'; END; $failure$;"),
                    "P0001", "NOTIFY04 injected mid-migration failure");
            connection.rollback();
        }
        assertThat(relations(jdbc)).isEqualTo(relationsBefore);
        assertThat(constraints(jdbc)).isEqualTo(constraintsBefore);
        assertThat(snapshots(jdbc)).isEqualTo(rowsBefore);
        assertThat(jdbc.queryForObject("SELECT version FROM flyway_schema_history WHERE success AND version IS NOT NULL ORDER BY installed_rank DESC LIMIT 1",String.class)).isEqualTo("18");
        assertThat(jdbc.queryForObject("SELECT to_regclass('sports_private.match_call_reservations') IS NULL",Boolean.class)).isTrue();
        assertThat(jdbc.queryForObject("SELECT to_regclass('sports_private.uk_turn_calls_active_match_participant') IS NULL",Boolean.class)).isTrue();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM pg_constraint WHERE conname='uk_turn_calls_match_participant'",Integer.class)).isOne();
        // Caller immediately reapplies the complete unmodified proposal.
    }

    private List<String> snapshots(JdbcTemplate jdbc) {
        return java.util.stream.Stream.of("public.matches","public.sessions","public.match_participants",
                "public.session_participants","public.session_courts","public.players","public.courts","public.venues",
                "sports_private.player_push_subscriptions","sports_private.turn_calls","public.flyway_schema_history")
                .map(table -> jdbc.queryForObject("SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb)::text FROM "+table+" t",String.class)).toList();
    }

    private List<Map<String,Object>> constraints(JdbcTemplate jdbc) {
        return jdbc.queryForList("""
                SELECT n.nspname,c.conname,pg_get_constraintdef(c.oid) AS definition
                FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace
                WHERE n.nspname IN ('public','sports_private') ORDER BY 1,2,3
                """);
    }

    private List<Map<String,Object>> relations(JdbcTemplate jdbc) {
        return jdbc.queryForList("""
                SELECT n.nspname,c.relname,c.relkind::text AS kind
                FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
                WHERE n.nspname IN ('public','sports_private') AND c.relkind IN ('r','i','S')
                ORDER BY 1,2,3
                """);
    }

    // Review-only schema: real application TurnCallRepository, no automatic migration.
    private void verifyReplacementAndDurableLedger(DataSource source, JdbcTemplate jdbc, TurnCall old) {
        TurnCallRepository repository = new TurnCallRepository(jdbc);
        TransactionTemplate tx = new TransactionTemplate(new DataSourceTransactionManager(source));
        UUID replacementPlayer = UUID.randomUUID();
        UUID replacementParticipant = UUID.randomUUID();
        UUID a = old.sessionParticipantId();
        UUID aToken = jdbc.queryForObject("SELECT personal_access_token FROM public.session_participants WHERE id = ?", UUID.class, a);
        UUID bToken = UUID.randomUUID();
        Instant t = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        jdbc.update("INSERT INTO public.players(id,display_name,created_at,updated_at) VALUES (?, 'Replacement', now(), now())", replacementPlayer);
        jdbc.update("""
                INSERT INTO public.session_participants
                    (id,session_id,player_id,status,joined_at,checked_in_at,waiting_since,
                     total_paused_seconds,version,created_at,updated_at,participant_code,personal_access_token)
                VALUES (?, ?, ?, 'WAITING', now(), now(), now(), 0, 0, now(), now(), 5, ?)
                """, replacementParticipant, old.sessionId(), replacementPlayer, bToken);

        UUID bCall = tx.execute(status -> {
            repository.cancelByMatchParticipant(old.matchId(), a, t);
            jdbc.update("UPDATE public.match_participants SET session_participant_id = ? WHERE match_id = ? AND session_participant_id = ?",
                    replacementParticipant, old.matchId(), a);
            assertThat(repository.insertForParticipant(old.matchId(), old.sessionId(), old.courtId(), replacementParticipant, t)).isOne();
            TurnCall b = activeCall(repository, old.matchId(), replacementParticipant);
            initializeGeneration(jdbc, b);
            return b.id();
        });
        UUID newA = tx.execute(status -> {
            repository.cancelByMatchParticipant(old.matchId(), replacementParticipant, t.plusSeconds(1));
            jdbc.update("UPDATE sports_private.turn_call_notification_attempts SET status='SUPPRESSED' WHERE turn_call_id=? AND status='PENDING'", bCall);
            jdbc.update("UPDATE public.match_participants SET session_participant_id = ? WHERE match_id = ? AND session_participant_id = ?",
                    a, old.matchId(), replacementParticipant);
            assertThat(repository.insertForParticipant(old.matchId(), old.sessionId(), old.courtId(), a, t.plusSeconds(1))).isOne();
            TurnCall current = activeCall(repository, old.matchId(), a);
            initializeGeneration(jdbc, current);
            assertThat(repository.insertForParticipant(old.matchId(), old.sessionId(), old.courtId(), a, t.plusSeconds(1))).isZero();
            return current.id();
        });
        assertThat(newA).isNotEqualTo(old.id()).isNotEqualTo(bCall);
        assertThat(repository.findActiveForMatch(old.matchId())).hasSize(4);
        assertThat(repository.findForMatch(old.matchId())).hasSize(6);
        assertThat(repository.findForToken(aToken, old.id()).acknowledgedAt()).isEqualTo(old.acknowledgedAt());
        assertThat(repository.findForToken(aToken, old.id()).cancelledAt()).isNotNull();
        assertThat(repository.findForToken(bToken, bCall).cancelledAt()).isNotNull();
        assertThat(repository.findForToken(aToken, newA).acknowledgedAt()).isNull();
        assertThat(repository.acknowledge(aToken, old.id(), t.plusSeconds(2))).isZero();
        assertThat(repository.acknowledge(bToken, bCall, t.plusSeconds(2))).isZero();

        // Simulate committed claim, lost process, fresh JDBC client. Never retry an
        // uncertain send; terminally consume the same slot, not a fourth slot.
        UUID claimToken = UUID.randomUUID();
        Instant claimTime = t.plusSeconds(1);
        Instant leaseEnd = claimTime.plusSeconds(1);
        expect(() -> jdbc.update("""
                UPDATE sports_private.turn_call_notification_attempts
                SET status='CLAIMED', claim_token=?, claimed_at=?
                WHERE turn_call_id=? AND generation=1 AND attempt_number=1
                """, claimToken, Timestamp.from(claimTime), newA), "23514", "chk_turn_call_notification_attempt_claim");
        assertThat(jdbc.update("""
                UPDATE sports_private.turn_call_notification_attempts
                SET status='CLAIMED', claim_token=?, claimed_at=?, claim_expires_at=?
                WHERE turn_call_id=? AND generation=1 AND attempt_number=1 AND status='PENDING'
                """, claimToken, Timestamp.from(claimTime), Timestamp.from(leaseEnd), newA)).isOne();
        JdbcTemplate restarted = new JdbcTemplate(source);
        assertThat(restarted.update("""
                UPDATE sports_private.turn_call_notification_attempts
                SET status='CLAIMED', claim_token=gen_random_uuid(), claimed_at=?, claim_expires_at=?
                WHERE turn_call_id=? AND generation=1 AND attempt_number=1 AND status='PENDING'
                """, Timestamp.from(claimTime), Timestamp.from(leaseEnd), newA)).isZero();
        String consumeExpired = """
                UPDATE sports_private.turn_call_notification_attempts
                SET status='FAILED', failed_at=?, failure_code='UNKNOWN_AFTER_CLAIM'
                WHERE turn_call_id=? AND generation=1 AND attempt_number=1 AND status='CLAIMED'
                  AND claim_token=? AND claim_expires_at<=?
                """;
        assertThat(restarted.update(consumeExpired, Timestamp.from(claimTime), newA, claimToken,
                Timestamp.from(claimTime))).isZero();
        assertThat(restarted.update(consumeExpired, Timestamp.from(leaseEnd), newA, claimToken,
                Timestamp.from(leaseEnd))).isOne();
        expect(() -> restarted.update("""
                UPDATE sports_private.turn_call_notification_attempts SET status='PENDING',
                    claim_token=NULL, claimed_at=NULL, claim_expires_at=NULL, failed_at=NULL, failure_code=NULL
                WHERE turn_call_id=? AND generation=1 AND attempt_number=1
                """, newA), "P0001", "notification attempt cannot be replayed");
        assertThat(restarted.queryForObject("""
                SELECT count(*) FROM sports_private.turn_call_notification_attempts
                WHERE turn_call_id=? AND generation=1
                """, Integer.class, newA)).isEqualTo(3);
        assertThat(restarted.queryForObject("""
                SELECT count(*) FROM sports_private.turn_call_notification_attempts
                WHERE turn_call_id=? AND status='SUPPRESSED'
                """, Integer.class, bCall)).isEqualTo(3);
        assertThat(repository.acknowledge(aToken, newA, t.plusSeconds(2))).isOne();
        assertThat(repository.findForToken(aToken, newA).acknowledgedAt()).isNotNull();
    }

    private TurnCall activeCall(TurnCallRepository repository, UUID match, UUID participant) {
        return repository.findActiveForMatch(match).stream()
                .filter(row -> row.sessionParticipantId().equals(participant)).findFirst().orElseThrow();
    }

    // Test-only proof of transactional generation/attempt initialization; the
    // production scheduler still uses V18 columns until PM approves V19.
    private void initializeGeneration(JdbcTemplate jdbc, TurnCall call) {
        jdbc.update("""
                INSERT INTO sports_private.turn_call_notification_generations
                    (turn_call_id,generation,reason,actor_type,idempotency_key,created_at)
                SELECT id,1,'INITIAL_CALL','SYSTEM',gen_random_uuid(),created_at
                FROM sports_private.turn_calls WHERE id=?
                """, call.id());
        jdbc.update("""
                INSERT INTO sports_private.turn_call_notification_attempts
                    (turn_call_id,generation,attempt_number,scheduled_at)
                SELECT tc.id,1,n,tc.created_at + ((n-1)*interval '10 seconds')
                FROM sports_private.turn_calls tc CROSS JOIN generate_series(1,3) n WHERE tc.id=?
                """, call.id());
    }

    private void executeScript(DataSource source, String path) throws Exception {
        // Pass the complete SQL through the PostgreSQL driver; do not split PL/pgSQL dollar quotes.
        String sql = new ClassPathResource(path).getContentAsString(StandardCharsets.UTF_8);
        try (Connection connection = source.getConnection();
             Statement statement = connection.createStatement()) {
            connection.setAutoCommit(false);
            statement.execute(sql);
            connection.commit();
        }
    }
}
