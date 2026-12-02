package com.sportssession.platform.support;

import com.sportssession.platform.player.domain.SkillLevel;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class ReconciledMigrationPathIntegrationTest extends PostgreSqlIntegrationTest {

    private static final List<String> THROUGH_V9_1 = List.of(
            "1", "2", "3", "4", "5", "6", "7", "8", "9", "9.1");
    private static final List<String> THROUGH_V10_1 = List.of(
            "1", "2", "3", "4", "5", "6", "7", "8", "9", "9.1", "10", "10.1");

    private static final List<String> THROUGH_V18 = List.of(
            "1", "2", "3", "4", "5", "6", "7", "8", "9", "9.1",
            "10", "10.1", "11", "12", "13", "14", "15", "16", "17", "18");

    @Test
    void freshDatabaseAppliesCanonicalRankAndPushLineage() throws Exception {
        String databaseName = databaseName("reconcile_fresh");
        String jdbcUrl = createDatabase(databaseName);

        try {
            Flyway.configure()
                    .dataSource(jdbcUrl, POSTGRESQL.getUsername(), POSTGRESQL.getPassword())
                    .locations("classpath:db/migration")
                    .load()
                    .migrate();

            assertThat(appliedVersions(jdbcUrl)).containsExactlyElementsOf(THROUGH_V18);
            assertRankSchema(jdbcUrl);
            assertPushSchema(jdbcUrl);
        } finally {
            dropDatabase(databaseName);
        }
    }

    @Test
    void productionV9_1DatabaseUpgradesThroughV10_1ThenV18() throws Exception {
        String databaseName = databaseName("reconcile_upgrade");
        String jdbcUrl = createDatabase(databaseName);

        try {
            Flyway.configure()
                    .dataSource(jdbcUrl, POSTGRESQL.getUsername(), POSTGRESQL.getPassword())
                    .locations("classpath:db/migration")
                    .target("9.1")
                    .load()
                    .migrate();

            assertThat(appliedVersions(jdbcUrl)).containsExactlyElementsOf(THROUGH_V9_1);
            assertRankSchema(jdbcUrl);
            assertThat(tableExists(jdbcUrl, "sports_private", "player_push_subscriptions")).isFalse();
            assertThat(tableExists(jdbcUrl, "sports_private", "turn_calls")).isFalse();

            Flyway.configure()
                    .dataSource(jdbcUrl, POSTGRESQL.getUsername(), POSTGRESQL.getPassword())
                    .locations("classpath:db/migration")
                    .target("10.1")
                    .load()
                    .migrate();

            assertThat(appliedVersions(jdbcUrl)).containsExactlyElementsOf(THROUGH_V10_1);
            assertPushSchema(jdbcUrl);

            Flyway.configure()
                    .dataSource(jdbcUrl, POSTGRESQL.getUsername(), POSTGRESQL.getPassword())
                    .locations("classpath:db/migration")
                    .load()
                    .migrate();

            assertThat(appliedVersions(jdbcUrl)).containsExactlyElementsOf(THROUGH_V18);
            assertRankSchema(jdbcUrl);
            assertPushSchema(jdbcUrl);
        } finally {
            dropDatabase(databaseName);
        }
    }

    private void assertRankSchema(String jdbcUrl) throws SQLException {
        assertThat(tableExists(jdbcUrl, "public", "rating_adjustments")).isTrue();
        assertThat(SkillLevel.values()).hasSize(14);

        String constraint = queryOne(jdbcUrl, """
                SELECT pg_get_constraintdef(oid)
                FROM pg_constraint
                WHERE conname = 'chk_player_sport_profiles_skill_level'
                """);
        assertThat(constraint).isNotNull();
        assertThat(constraint).contains(
                Arrays.stream(SkillLevel.values()).map(Enum::name).toArray(String[]::new));
    }

    private void assertPushSchema(String jdbcUrl) throws SQLException {
        assertThat(tableExists(jdbcUrl, "sports_private", "player_push_subscriptions")).isTrue();
        assertThat(tableExists(jdbcUrl, "sports_private", "turn_calls")).isTrue();
    }

    private List<String> appliedVersions(String jdbcUrl) throws SQLException {
        List<String> versions = new ArrayList<>();
        try (Connection connection = connection(jdbcUrl);
                Statement statement = connection.createStatement();
                ResultSet rows = statement.executeQuery("""
                        SELECT version
                        FROM flyway_schema_history
                        WHERE success AND version IS NOT NULL
                        ORDER BY installed_rank
                        """)) {
            while (rows.next()) {
                versions.add(rows.getString(1));
            }
        }
        return versions;
    }

    private boolean tableExists(String jdbcUrl, String schema, String table) throws SQLException {
        try (Connection connection = connection(jdbcUrl);
                var statement = connection.prepareStatement("""
                        SELECT EXISTS (
                            SELECT 1
                            FROM information_schema.tables
                            WHERE table_schema = ? AND table_name = ?
                        )
                        """)) {
            statement.setString(1, schema);
            statement.setString(2, table);
            try (ResultSet row = statement.executeQuery()) {
                row.next();
                return row.getBoolean(1);
            }
        }
    }

    private String queryOne(String jdbcUrl, String sql) throws SQLException {
        try (Connection connection = connection(jdbcUrl);
                Statement statement = connection.createStatement();
                ResultSet row = statement.executeQuery(sql)) {
            return row.next() ? row.getString(1) : null;
        }
    }

    private String createDatabase(String databaseName) throws SQLException {
        try (Connection connection = connection(POSTGRESQL.getJdbcUrl());
                Statement statement = connection.createStatement()) {
            statement.execute("CREATE DATABASE " + databaseName);
        }
        return jdbcUrl(databaseName);
    }

    private void dropDatabase(String databaseName) throws SQLException {
        try (Connection connection = connection(POSTGRESQL.getJdbcUrl());
                Statement statement = connection.createStatement()) {
            statement.execute("""
                    SELECT pg_terminate_backend(pid)
                    FROM pg_stat_activity
                    WHERE datname = '%s' AND pid <> pg_backend_pid()
                    """.formatted(databaseName));
            statement.execute("DROP DATABASE IF EXISTS " + databaseName);
        }
    }

    private Connection connection(String jdbcUrl) throws SQLException {
        return DriverManager.getConnection(
                jdbcUrl, POSTGRESQL.getUsername(), POSTGRESQL.getPassword());
    }

    private String jdbcUrl(String databaseName) {
        return "jdbc:postgresql://%s:%d/%s".formatted(
                POSTGRESQL.getHost(), POSTGRESQL.getMappedPort(5432), databaseName);
    }

    private String databaseName(String prefix) {
        return prefix + "_" + UUID.randomUUID().toString().replace("-", "");
    }
}
