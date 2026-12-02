package com.sportssession.platform.sessionfinance.infrastructure;

import com.sportssession.platform.sessionfinance.application.SaveSessionFinanceCommand;
import com.sportssession.platform.sessionfinance.domain.SessionFinance;
import com.sportssession.platform.sessionfinance.domain.SessionFinanceParticipantPayment;
import com.sportssession.platform.sessionfinance.domain.SessionFinanceShuttleItem;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public class SessionFinanceRepository {

    private final JdbcTemplate jdbc;

    public SessionFinanceRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<SessionFinance> findBySessionId(UUID sessionId) {
        List<FinanceRow> rows = jdbc.query(
                """
                SELECT session_id, male_count, male_fee_per_person,
                       female_count, female_fee_per_person,
                       court_count, court_hours, court_hourly_rate,
                       closed_at, created_at, updated_at
                FROM session_finances
                WHERE session_id = ?
                """,
                (rs, rowNum) -> new FinanceRow(
                        rs.getObject("session_id", UUID.class),
                        rs.getInt("male_count"),
                        rs.getLong("male_fee_per_person"),
                        rs.getInt("female_count"),
                        rs.getLong("female_fee_per_person"),
                        rs.getInt("court_count"),
                        rs.getBigDecimal("court_hours"),
                        rs.getLong("court_hourly_rate"),
                        rs.getTimestamp("closed_at") == null
                                ? null
                                : rs.getTimestamp("closed_at").toInstant(),
                        rs.getTimestamp("created_at").toInstant(),
                        rs.getTimestamp("updated_at").toInstant()
                ),
                sessionId
        );
        if (rows.isEmpty()) {
            return Optional.empty();
        }

        FinanceRow row = rows.getFirst();
        List<SessionFinanceShuttleItem> shuttleItems = jdbc.query(
                """
                SELECT id, name, quantity, unit_price,
                       used_pieces, pieces_per_tube,
                       opening_pieces, closing_pieces
                FROM session_finance_shuttle_items
                WHERE session_id = ?
                ORDER BY sort_order ASC, id ASC
                """,
                (rs, rowNum) -> new SessionFinanceShuttleItem(
                        rs.getObject("id", UUID.class),
                        rs.getString("name"),
                        rs.getInt("quantity"),
                        rs.getLong("unit_price"),
                        rs.getObject("used_pieces", Integer.class),
                        rs.getObject("pieces_per_tube", Integer.class),
                        rs.getObject("opening_pieces", Integer.class),
                        rs.getObject("closing_pieces", Integer.class)
                ),
                sessionId
        );
        List<SessionFinanceParticipantPayment> participantPayments = jdbc.query(
                """
                SELECT payment.session_participant_id,
                       participant.participant_code,
                       player.display_name,
                       payment.amount_owed,
                       payment.amount_paid
                FROM session_finance_participant_payments payment
                JOIN session_participants participant
                  ON participant.id = payment.session_participant_id
                JOIN players player
                  ON player.id = participant.player_id
                WHERE payment.session_id = ?
                ORDER BY participant.participant_code ASC, participant.id ASC
                """,
                (rs, rowNum) -> new SessionFinanceParticipantPayment(
                        rs.getObject("session_participant_id", UUID.class),
                        rs.getInt("participant_code"),
                        rs.getString("display_name"),
                        rs.getLong("amount_owed"),
                        rs.getLong("amount_paid")
                ),
                sessionId
        );
        return Optional.of(row.toDomain(shuttleItems, participantPayments));
    }

    public void lockSession(UUID sessionId) {
        jdbc.queryForObject(
                "SELECT id FROM sessions WHERE id = ? FOR UPDATE",
                UUID.class,
                sessionId
        );
    }

    public boolean isClosed(UUID sessionId) {
        List<Boolean> rows = jdbc.query(
                "SELECT closed_at IS NOT NULL AS closed FROM session_finances WHERE session_id = ?",
                (rs, rowNum) -> rs.getBoolean("closed"),
                sessionId
        );
        return !rows.isEmpty() && rows.getFirst();
    }

    public void save(SaveSessionFinanceCommand command, Instant now) {
        jdbc.update(
                """
                INSERT INTO session_finances (
                    session_id,
                    male_count, male_fee_per_person,
                    female_count, female_fee_per_person,
                    court_count, court_hours, court_hourly_rate,
                    created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (session_id) DO UPDATE SET
                    male_count = EXCLUDED.male_count,
                    male_fee_per_person = EXCLUDED.male_fee_per_person,
                    female_count = EXCLUDED.female_count,
                    female_fee_per_person = EXCLUDED.female_fee_per_person,
                    court_count = EXCLUDED.court_count,
                    court_hours = EXCLUDED.court_hours,
                    court_hourly_rate = EXCLUDED.court_hourly_rate,
                    updated_at = EXCLUDED.updated_at
                """,
                command.sessionId(),
                command.maleCount(),
                command.maleFeePerPerson(),
                command.femaleCount(),
                command.femaleFeePerPerson(),
                command.courtCount(),
                command.courtHours(),
                command.courtHourlyRate(),
                Timestamp.from(now),
                Timestamp.from(now)
        );

        jdbc.update(
                "DELETE FROM session_finance_shuttle_items WHERE session_id = ?",
                command.sessionId()
        );

        if (command.participantPayments() != null) {
            jdbc.update(
                    "DELETE FROM session_finance_participant_payments WHERE session_id = ?",
                    command.sessionId()
            );
            for (SaveSessionFinanceCommand.ParticipantPaymentInput payment
                    : command.participantPayments()) {
                jdbc.update(
                        """
                        INSERT INTO session_finance_participant_payments (
                            session_id, session_participant_id,
                            amount_owed, amount_paid, updated_at
                        ) VALUES (?, ?, ?, ?, ?)
                        """,
                        command.sessionId(),
                        payment.sessionParticipantId(),
                        payment.amountOwed(),
                        payment.amountPaid(),
                        Timestamp.from(now)
                );
            }
        }

        int sortOrder = 0;
        for (SaveSessionFinanceCommand.ShuttleItemInput item : command.shuttleItems()) {
            jdbc.update(
                    """
                    INSERT INTO session_finance_shuttle_items (
                        id, session_id, name, quantity, unit_price,
                        used_pieces, pieces_per_tube,
                        opening_pieces, closing_pieces, sort_order
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    UUID.randomUUID(),
                    command.sessionId(),
                    item.name().strip(),
                    item.quantity(),
                    item.unitPrice(),
                    item.effectiveUsedPieces(),
                    item.piecesPerTube(),
                    item.openingPieces(),
                    item.closingPieces(),
                    sortOrder++
            );
        }
    }

    public void close(UUID sessionId, Instant now) {
        int updated = jdbc.update(
                """
                UPDATE session_finances
                SET closed_at = COALESCE(closed_at, ?), updated_at = ?
                WHERE session_id = ?
                """,
                Timestamp.from(now),
                Timestamp.from(now),
                sessionId
        );
        if (updated == 0) {
            jdbc.update(
                    """
                    INSERT INTO session_finances (
                        session_id,
                        male_count, male_fee_per_person,
                        female_count, female_fee_per_person,
                        court_count, court_hours, court_hourly_rate,
                        closed_at, created_at, updated_at
                    ) VALUES (?, 0, 0, 0, 0, 0, 0, 0, ?, ?, ?)
                    """,
                    sessionId,
                    Timestamp.from(now),
                    Timestamp.from(now),
                    Timestamp.from(now)
            );
        }
    }

    private record FinanceRow(
            UUID sessionId,
            int maleCount,
            long maleFeePerPerson,
            int femaleCount,
            long femaleFeePerPerson,
            int courtCount,
            BigDecimal courtHours,
            long courtHourlyRate,
            Instant closedAt,
            Instant createdAt,
            Instant updatedAt
    ) {
        SessionFinance toDomain(
                List<SessionFinanceShuttleItem> shuttleItems,
                List<SessionFinanceParticipantPayment> participantPayments
        ) {
            return new SessionFinance(
                    sessionId,
                    maleCount,
                    maleFeePerPerson,
                    femaleCount,
                    femaleFeePerPerson,
                    courtCount,
                    courtHours,
                    courtHourlyRate,
                    shuttleItems,
                    participantPayments,
                    closedAt,
                    createdAt,
                    updatedAt
            );
        }
    }
}
