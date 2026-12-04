package com.sportssession.platform.notification.turncall;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.Statement;
import java.util.UUID;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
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
        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO sports_private.turn_call_notification_attempts
                    (turn_call_id, generation, attempt_number, scheduled_at, status)
                VALUES (?, 1, 4, CURRENT_TIMESTAMP, 'PENDING')
                """, call)).isInstanceOf(org.springframework.dao.DataAccessException.class);
        assertThatThrownBy(() -> jdbc.update("""
                UPDATE sports_private.turn_call_notification_attempts
                SET status = 'CLAIMED', claim_token = gen_random_uuid(), claimed_at = CURRENT_TIMESTAMP
                WHERE turn_call_id = ? AND attempt_number = 1
                """, call)).isInstanceOf(org.springframework.dao.DataAccessException.class);
        jdbc.update("""
                INSERT INTO sports_private.turn_call_acknowledgements
                    (id, turn_call_id, match_id, session_id, session_participant_id,
                    actor_type, actor_ref, action, idempotency_key, occurred_at)
                SELECT gen_random_uuid(), id, match_id, session_id, session_participant_id,
                    'PLAYER', session_participant_id, 'ACKNOWLEDGED', gen_random_uuid(), CURRENT_TIMESTAMP
                FROM sports_private.turn_calls WHERE id = ?
                """, call);
        assertThatThrownBy(() -> jdbc.update("UPDATE sports_private.turn_call_acknowledgements SET action = 'ARRIVED'"))
                .isInstanceOf(org.springframework.dao.DataAccessException.class);
        assertThatThrownBy(() -> jdbc.update("DELETE FROM sports_private.turn_call_acknowledgements"))
                .isInstanceOf(org.springframework.dao.DataAccessException.class);
        assertThatThrownBy(() -> jdbc.execute("TRUNCATE sports_private.turn_call_acknowledgements"))
                .isInstanceOf(org.springframework.dao.DataAccessException.class);
        assertThatThrownBy(() -> jdbc.update("DELETE FROM sports_private.turn_calls WHERE id = ?", call))
                .isInstanceOf(org.springframework.dao.DataAccessException.class);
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
