package com.sportssession.platform.sessionfinance;

import com.sportssession.platform.session.domain.SessionResourceConflictException;
import com.sportssession.platform.sessionfinance.application.SaveSessionFinanceCommand;
import com.sportssession.platform.sessionfinance.application.SessionFinanceService;
import com.sportssession.platform.sessionfinance.domain.SessionFinance;
import com.sportssession.platform.sessionfinance.domain.SessionFinancePaymentStatus;
import com.sportssession.platform.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.PreparedStatement;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SessionFinanceSettlementIntegrationTest extends PostgreSqlIntegrationTest {
    @Autowired JdbcTemplate jdbc;
    @Autowired SessionFinanceService service;
    @Autowired DataSource dataSource;

    @Test
    void persistsParticipantSettlementAndClosesOnlyWhenFullyPaid() {
        Fixture fixture = fixture();
        SessionFinance partial = service.save(command(fixture, 100_000, 40_000));

        assertThat(partial.totalOwed()).isEqualTo(180_000);
        assertThat(partial.totalPaid()).isEqualTo(120_000);
        assertThat(partial.outstandingAmount()).isEqualTo(60_000);
        assertThat(partial.participantPayments())
                .extracting(payment -> payment.status())
                .containsExactly(SessionFinancePaymentStatus.PARTIAL, SessionFinancePaymentStatus.PAID);

        assertThatThrownBy(() -> service.close(fixture.sessionId()))
                .isInstanceOf(SessionResourceConflictException.class)
                .hasMessageContaining("outstanding participant payments");

        SessionFinance settled = service.save(command(fixture, 100_000, 100_000));
        assertThat(settled.outstandingAmount()).isZero();

        SessionFinance closed = service.close(fixture.sessionId());
        assertThat(closed.closed()).isTrue();
        assertThat(closed.closedAt()).isNotNull();

        assertThatThrownBy(() -> service.save(command(fixture, 100_000, 100_000)))
                .isInstanceOf(SessionResourceConflictException.class)
                .hasMessageContaining("already closed");
    }

    @Test
    void preservesParticipantSettlementWhenLegacySaveOmitsPayments() {
        Fixture fixture = fixture();

        SessionFinance settled = service.save(command(fixture, 100_000, 100_000));
        assertThat(settled.totalOwed()).isEqualTo(180_000);
        assertThat(settled.totalPaid()).isEqualTo(180_000);

        SessionFinance updated = service.save(new SaveSessionFinanceCommand(
                fixture.sessionId(),
                2,
                110_000,
                0,
                0,
                2,
                new BigDecimal("1.50"),
                140_000,
                List.of(),
                null
        ));

        assertThat(updated.maleCount()).isEqualTo(2);
        assertThat(updated.maleFeePerPerson()).isEqualTo(110_000);
        assertThat(updated.participantPayments()).hasSize(2);
        assertThat(updated.totalOwed()).isEqualTo(180_000);
        assertThat(updated.totalPaid()).isEqualTo(180_000);
        assertThat(updated.outstandingAmount()).isZero();
    }

    @Test
    void databaseRejectsParticipantOverpaymentEvenOutsideApplicationValidation() {
        Fixture fixture = fixture();

        service.save(new SaveSessionFinanceCommand(
                fixture.sessionId(),
                0,
                0,
                0,
                0,
                0,
                BigDecimal.ZERO,
                0,
                List.of(),
                List.of()
        ));

        assertThatThrownBy(() -> jdbc.update(
                """
                INSERT INTO session_finance_participant_payments (
                    session_id,
                    session_participant_id,
                    amount_owed,
                    amount_paid,
                    updated_at
                ) VALUES (?, ?, ?, ?, ?)
                """,
                fixture.sessionId(),
                fixture.firstParticipantId(),
                50_000,
                60_000,
                Timestamp.from(Instant.parse("2026-12-02T08:30:00Z"))
        )).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void saveWaitsForSessionLockAndRejectsFinanceClosedByConcurrentTransaction() throws Exception {
        Fixture fixture = fixture();
        service.save(command(fixture, 100_000, 100_000));

        ExecutorService executor = Executors.newSingleThreadExecutor();
        try (Connection owner = dataSource.getConnection()) {
            owner.setAutoCommit(false);
            try (PreparedStatement lock = owner.prepareStatement(
                    "SELECT id FROM sessions WHERE id = ? FOR UPDATE"
            )) {
                lock.setObject(1, fixture.sessionId());
                lock.executeQuery().close();
            }

            Future<SessionFinance> pendingSave = executor.submit(
                    () -> service.save(command(fixture, 100_000, 100_000))
            );
            awaitBlockedSessionLock();

            try (PreparedStatement close = owner.prepareStatement(
                    """
                    UPDATE session_finances
                    SET closed_at = ?, updated_at = ?
                    WHERE session_id = ?
                    """
            )) {
                Timestamp closedAt = Timestamp.from(
                        Instant.parse("2026-12-02T08:45:00Z")
                );
                close.setTimestamp(1, closedAt);
                close.setTimestamp(2, closedAt);
                close.setObject(3, fixture.sessionId());
                assertThat(close.executeUpdate()).isEqualTo(1);
            }
            owner.commit();

            assertThatThrownBy(() -> pendingSave.get(5, TimeUnit.SECONDS))
                    .isInstanceOf(ExecutionException.class)
                    .satisfies(error -> assertThat(error.getCause())
                            .isInstanceOf(SessionResourceConflictException.class)
                            .hasMessageContaining("already closed"));
        } finally {
            executor.shutdownNow();
            assertThat(executor.awaitTermination(5, TimeUnit.SECONDS)).isTrue();
        }
    }

    private void awaitBlockedSessionLock() throws InterruptedException {
        for (int attempt = 0; attempt < 100; attempt++) {
            Integer blocked = jdbc.queryForObject(
                    """
                    SELECT COUNT(*)
                    FROM pg_stat_activity
                    WHERE datname = current_database()
                      AND wait_event_type = 'Lock'
                      AND query LIKE '%SELECT id FROM sessions WHERE id = %FOR UPDATE%'
                    """,
                    Integer.class
            );
            if (blocked != null && blocked > 0) {
                return;
            }
            Thread.sleep(50);
        }
        throw new AssertionError("Timed out waiting for finance save to block on Session row lock");
    }

    private SaveSessionFinanceCommand command(Fixture fixture, long firstOwed, long firstPaid) {
        return new SaveSessionFinanceCommand(
                fixture.sessionId(), 1, 100_000, 1, 80_000, 1,
                new BigDecimal("2.00"), 120_000, List.of(),
                List.of(
                        new SaveSessionFinanceCommand.ParticipantPaymentInput(
                                fixture.firstParticipantId(), firstOwed, firstPaid),
                        new SaveSessionFinanceCommand.ParticipantPaymentInput(
                                fixture.secondParticipantId(), 80_000, 80_000)
                )
        );
    }

    private Fixture fixture() {
        Instant now = Instant.parse("2026-12-02T08:00:00Z");
        UUID venueId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        UUID firstPlayerId = UUID.randomUUID();
        UUID secondPlayerId = UUID.randomUUID();
        UUID firstParticipantId = UUID.randomUUID();
        UUID secondParticipantId = UUID.randomUUID();

        jdbc.update("INSERT INTO venues (id, name, active, created_at, updated_at) VALUES (?, 'Finance Venue', TRUE, ?, ?)",
                venueId, Timestamp.from(now), Timestamp.from(now));
        jdbc.update("""
                INSERT INTO sessions (
                    id, venue_id, title, sport_code, match_format,
                    planned_start_at, planned_end_at, status, started_at,
                    completed_at, cancelled_at, version, created_at, updated_at
                ) VALUES (?, ?, 'Finance Session', 'BADMINTON', 'DOUBLES', ?, ?,
                          'IN_PROGRESS', ?, NULL, NULL, 0, ?, ?)
                """,
                sessionId, venueId, Timestamp.from(now), Timestamp.from(now.plusSeconds(7200)),
                Timestamp.from(now), Timestamp.from(now), Timestamp.from(now));
        insertPlayer(firstPlayerId, "Player One", now);
        insertPlayer(secondPlayerId, "Player Two", now);
        insertParticipant(firstParticipantId, sessionId, firstPlayerId, 1, now);
        insertParticipant(secondParticipantId, sessionId, secondPlayerId, 2, now);
        return new Fixture(sessionId, firstParticipantId, secondParticipantId);
    }

    private void insertPlayer(UUID id, String name, Instant now) {
        jdbc.update("INSERT INTO players (id, display_name, created_at, updated_at) VALUES (?, ?, ?, ?)",
                id, name, Timestamp.from(now), Timestamp.from(now));
    }

    private void insertParticipant(UUID id, UUID sessionId, UUID playerId, int code, Instant now) {
        jdbc.update("""
                INSERT INTO session_participants (
                    id, session_id, player_id, status, joined_at,
                    checked_in_at, waiting_since, paused_at,
                    total_paused_seconds, left_at, version,
                    created_at, updated_at, buddy_pair_id,
                    participant_code, personal_access_token
                ) VALUES (?, ?, ?, 'REGISTERED', ?, NULL, NULL, NULL, 0, NULL, 0,
                          ?, ?, NULL, ?, ?)
                """,
                id, sessionId, playerId, Timestamp.from(now), Timestamp.from(now),
                Timestamp.from(now), code, UUID.randomUUID());
    }

    private record Fixture(UUID sessionId, UUID firstParticipantId, UUID secondParticipantId) {}
}
