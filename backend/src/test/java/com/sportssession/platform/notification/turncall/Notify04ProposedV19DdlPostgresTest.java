package com.sportssession.platform.notification.turncall;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import javax.sql.DataSource;

import static org.assertj.core.api.Assertions.assertThat;

@Testcontainers
class Notify04ProposedV19DdlPostgresTest {

    @Container
    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>("postgres:18-alpine");

    @Test
    void proposedDdlAppliesToDisposableV18SchemaWithoutCreatingFlywayV19() {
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
        Integer migrationHead = jdbc.queryForObject("""
                SELECT version
                FROM flyway_schema_history
                WHERE success = TRUE AND version IS NOT NULL
                ORDER BY installed_rank DESC
                LIMIT 1
                """, Integer.class);
        assertThat(migrationHead).isEqualTo("18");

        new ResourceDatabasePopulator(
                new ClassPathResource("db/notify04/proposed-v19.sql")
        ).execute(dataSource);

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
                """, Integer.class)).isEqualTo(5);
    }
}
