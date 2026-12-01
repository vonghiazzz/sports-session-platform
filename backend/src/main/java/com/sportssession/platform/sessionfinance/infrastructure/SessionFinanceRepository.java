package com.sportssession.platform.sessionfinance.infrastructure;

import com.sportssession.platform.sessionfinance.application.SaveSessionFinanceCommand;
import com.sportssession.platform.sessionfinance.domain.SessionFinance;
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
                       created_at, updated_at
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
                       used_pieces, pieces_per_tube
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
                        rs.getObject("pieces_per_tube", Integer.class)
                ),
                sessionId
        );
        return Optional.of(row.toDomain(shuttleItems));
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

        int sortOrder = 0;
        for (SaveSessionFinanceCommand.ShuttleItemInput item : command.shuttleItems()) {
            jdbc.update(
                    """
                    INSERT INTO session_finance_shuttle_items (
                        id, session_id, name, quantity, unit_price,
                        used_pieces, pieces_per_tube, sort_order
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    UUID.randomUUID(),
                    command.sessionId(),
                    item.name().strip(),
                    item.quantity(),
                    item.unitPrice(),
                    item.usedPieces(),
                    item.piecesPerTube(),
                    sortOrder++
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
            Instant createdAt,
            Instant updatedAt
    ) {
        SessionFinance toDomain(List<SessionFinanceShuttleItem> shuttleItems) {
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
                    createdAt,
                    updatedAt
            );
        }
    }
}
