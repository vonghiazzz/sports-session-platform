package com.sportssession.platform.notification.turncall;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Isolated notification worker. No application JPA repositories or owner fallback. */
public final class DurableNotificationWorker {
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(DurableNotificationWorker.class);
    private final JdbcTemplate jdbc;
    private final TurnCallRepository repository;
    private final TransactionTemplate transactions;
    private final Clock clock;

    private DurableNotificationWorker(DataSource source, Clock clock) {
        jdbc = new JdbcTemplate(source);
        repository = new TurnCallRepository(jdbc, true);
        transactions = new TransactionTemplate(new DataSourceTransactionManager(source));
        transactions.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.clock = clock;
    }

    public static DurableNotificationWorker connect(String url, String username, String password,
                                                     DataSource runtimeSource, Clock clock) {
        if (url == null || !url.startsWith("jdbc:postgresql:") ||
                username == null || username.isBlank() || password == null || password.isBlank()) {
            throw new IllegalStateException("Dedicated notification worker database configuration is required");
        }
        // Log only a fixed check stage and SQLSTATE; never URLs, credentials or driver text.
        String check = "connection";
        try {
            DriverManagerDataSource workerSource = new DriverManagerDataSource(url, username, password);
            JdbcTemplate worker = new JdbcTemplate(workerSource);
            JdbcTemplate runtime = new JdbcTemplate(runtimeSource);
            String fingerprint = """
                    SELECT current_database() || ':' || coalesce(inet_server_addr()::text,'local')
                        || ':' || coalesce(inet_server_port()::text,'local')
                    """;
            if (!java.util.Objects.equals(runtime.queryForObject(fingerprint, String.class),
                    worker.queryForObject(fingerprint, String.class))) {
                throw new IllegalStateException("Worker database differs from runtime database");
            }
            check = "login-privileges";
            String safeLogin = """
                    SELECT session_user = current_user AND r.rolcanlogin
                      AND NOT (r.rolsuper OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication OR r.rolbypassrls)
                      AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members WHERE member=r.oid)
                      AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_database WHERE datname=current_database() AND datdba=r.oid)
                      AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n
                          ON n.oid=c.relnamespace WHERE c.relowner=r.oid AND n.nspname IN ('public','sports_private'))
                      AND NOT has_database_privilege(current_user,current_database(),'CREATE')
                      AND NOT has_database_privilege(current_user,current_database(),'TEMPORARY')
                      AND NOT has_schema_privilege(current_user,'public','CREATE')
                      AND NOT has_schema_privilege(current_user,'sports_private','CREATE')
                    FROM pg_catalog.pg_roles r WHERE r.rolname=current_user
                    """;
            if (!Boolean.TRUE.equals(worker.queryForObject(safeLogin, Boolean.class)) ||
                    !Boolean.TRUE.equals(runtime.queryForObject(safeLogin, Boolean.class)) ||
                    !username.equals(worker.queryForObject("SELECT current_user::text", String.class)) ||
                    username.equals(runtime.queryForObject("SELECT current_user::text", String.class))) {
                throw new IllegalStateException("Worker and runtime must use distinct restricted LOGIN principals");
            }
            check = "protected-table-grants";
            for (String table : List.of("public.matches", "public.sessions",
                    "sports_private.match_call_reservations", "sports_private.match_call_reservation_participants",
                    "sports_private.turn_call_acknowledgements")) {
                if (Boolean.TRUE.equals(worker.queryForObject("""
                        SELECT has_any_column_privilege(current_user,?,'INSERT,UPDATE')
                            OR has_table_privilege(current_user,?,'DELETE,TRUNCATE,TRIGGER')
                        """, Boolean.class, table, table))) {
                    throw new IllegalStateException("Worker has forbidden business-table grants");
                }
            }
            check = "ledger-grants";
            if (!Boolean.TRUE.equals(worker.queryForObject("""
                    SELECT has_table_privilege(current_user,'sports_private.turn_calls','SELECT')
                      AND has_table_privilege(current_user,'sports_private.turn_call_notification_attempts','SELECT')
                      AND has_table_privilege(current_user,'sports_private.turn_call_notification_generations','SELECT')
                      AND has_column_privilege(current_user,'sports_private.turn_calls','reminder_count','UPDATE')
                      AND has_column_privilege(current_user,'sports_private.turn_call_notification_attempts','status','UPDATE')
                      AND has_column_privilege(current_user,'sports_private.player_push_subscriptions','endpoint','SELECT')
                      AND NOT has_column_privilege(current_user,'sports_private.turn_calls','acknowledged_at','UPDATE')
                      AND NOT has_column_privilege(current_user,'sports_private.turn_calls','arrived_at','UPDATE')
                      AND NOT has_table_privilege(current_user,'sports_private.turn_calls','INSERT,DELETE,TRUNCATE,TRIGGER')
                      AND NOT has_table_privilege(current_user,'sports_private.turn_call_notification_attempts','INSERT,DELETE,TRUNCATE,TRIGGER')
                      AND NOT has_table_privilege(current_user,'sports_private.turn_call_notification_generations','INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER')
                    """, Boolean.class))) {
                throw new IllegalStateException("Worker has missing or forbidden ledger grants");
            }
            return new DurableNotificationWorker(workerSource, clock);
        } catch (org.springframework.dao.DataAccessException exception) {
            Throwable cause = exception;
            while (cause != null && !(cause instanceof java.sql.SQLException)) cause = cause.getCause();
            String state = cause instanceof java.sql.SQLException sql ? sql.getSQLState() : null;
            log.warn("Notification worker startup rejected: check={}, SQLSTATE={}", check,
                    state != null && state.matches("[A-Z0-9]{5}") ? state : "UNKNOWN");
            throw new IllegalStateException("Dedicated notification worker database connection or grants are invalid");
        }
    }

    public List<TurnCall> claimDue() {
        return transactions.execute(status -> {
            Instant now = clock.instant();
            List<TurnCall> due = repository.lockDue(now, 32);
            due.forEach(call -> repository.markClaimed(call.id(), now, call.reminderCount()));
            return due;
        });
    }

    public void recoverAttempts() {
        transactions.executeWithoutResult(status -> repository.recoverAttempts(clock.instant()));
    }

    public boolean isDeliverable(TurnCall call) {
        return Boolean.TRUE.equals(transactions.execute(status ->
                repository.isAttemptDeliverable(call.id(), call.reminderCount()+1, clock.instant())));
    }

    public void finishAttempt(TurnCall call, String outcome) {
        transactions.executeWithoutResult(status ->
                repository.finishAttempt(call.id(), call.reminderCount()+1, outcome, clock.instant()));
    }

    public record Recipient(UUID id, String endpoint, String p256dh, String auth, Instant updatedAt) {
        @Override public String toString() { return "Recipient[redacted]"; }
    }

    public List<Recipient> recipients(UUID participant) {
        return transactions.execute(status -> jdbc.query("""
                SELECT id,endpoint,p256dh,auth,updated_at FROM sports_private.player_push_subscriptions
                WHERE session_participant_id=? ORDER BY id
                """, (rs,n) -> new Recipient(rs.getObject("id", UUID.class), rs.getString("endpoint"),
                rs.getString("p256dh"), rs.getString("auth"), rs.getTimestamp("updated_at").toInstant()), participant));
    }

    public String courtName(UUID court) {
        return transactions.execute(status -> jdbc.query("SELECT name FROM public.courts WHERE id=?",
                (rs,n) -> rs.getString(1), court).stream().findFirst().orElse(null));
    }

    public void deleteExpired(Recipient recipient) {
        transactions.executeWithoutResult(status -> jdbc.update("""
                DELETE FROM sports_private.player_push_subscriptions WHERE id=? AND updated_at=?
                """, recipient.id(), Timestamp.from(recipient.updatedAt())));
    }
}
