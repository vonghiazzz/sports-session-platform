package com.sportssession.platform.sessionfinance;

import com.sportssession.platform.sessionfinance.application.SaveSessionFinanceCommand;
import com.sportssession.platform.sessionfinance.application.SessionFinanceService;
import com.sportssession.platform.sessionfinance.catalog.application.SaveShuttleCatalogPresetCommand;
import com.sportssession.platform.sessionfinance.catalog.application.ShuttleCatalogPresetService;
import com.sportssession.platform.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SessionFinanceInventoryIntegrationTest extends PostgreSqlIntegrationTest {

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private SessionFinanceService service;

    @Autowired
    private ShuttleCatalogPresetService presetService;

    @Test
    void persistsInventorySnapshotAndDerivesExistingUsedPiecesCost() {
        UUID sessionId = createSession();

        var finance = service.save(new SaveSessionFinanceCommand(
                sessionId,
                0,
                0,
                0,
                0,
                0,
                BigDecimal.ZERO,
                0,
                List.of(new SaveSessionFinanceCommand.ShuttleItemInput(
                        "Yonex AS-30",
                        0,
                        270_000,
                        null,
                        12,
                        20,
                        12
                )),
                null
        ));

        var item = finance.shuttleItems().getFirst();
        assertThat(item.openingPieces()).isEqualTo(20);
        assertThat(item.closingPieces()).isEqualTo(12);
        assertThat(item.usedPieces()).isEqualTo(8);
        assertThat(item.inventoryTracked()).isTrue();
        assertThat(item.totalCost()).isEqualTo(180_000);
        assertThat(finance.shuttleCost()).isEqualTo(180_000);
    }

    @Test
    void presetChangesDoNotRewriteHistoricalSessionFinanceSnapshot() {
        UUID sessionId = createSession();
        var preset = presetService.create(new SaveShuttleCatalogPresetCommand(
                "Historical AS-30", 270_000, 12, true
        ));

        service.save(new SaveSessionFinanceCommand(
                sessionId,
                0,
                0,
                0,
                0,
                0,
                BigDecimal.ZERO,
                0,
                List.of(new SaveSessionFinanceCommand.ShuttleItemInput(
                        preset.name(),
                        0,
                        preset.defaultTubePrice(),
                        6,
                        preset.defaultPiecesPerTube()
                )),
                null
        ));

        presetService.update(
                preset.id(),
                new SaveShuttleCatalogPresetCommand(
                        "Historical AS-30 Updated", 300_000, 10, false
                )
        );

        var historicalItem = service.get(sessionId).shuttleItems().getFirst();
        assertThat(historicalItem.name()).isEqualTo("Historical AS-30");
        assertThat(historicalItem.unitPrice()).isEqualTo(270_000);
        assertThat(historicalItem.piecesPerTube()).isEqualTo(12);
        assertThat(historicalItem.usedPieces()).isEqualTo(6);
        assertThat(historicalItem.totalCost()).isEqualTo(135_000);
    }

    @Test
    void rejectsMismatchedOrImpossibleInventoryBeforePersistence() {
        UUID sessionId = createSession();

        assertThatThrownBy(() -> service.save(new SaveSessionFinanceCommand(
                sessionId,
                0,
                0,
                0,
                0,
                0,
                BigDecimal.ZERO,
                0,
                List.of(new SaveSessionFinanceCommand.ShuttleItemInput(
                        "Victor",
                        0,
                        240_000,
                        7,
                        12,
                        20,
                        12
                )),
                null
        )))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining(
                        "usedPieces must equal openingPieces - closingPieces"
                );

        assertThatThrownBy(() -> service.save(new SaveSessionFinanceCommand(
                sessionId,
                0,
                0,
                0,
                0,
                0,
                BigDecimal.ZERO,
                0,
                List.of(new SaveSessionFinanceCommand.ShuttleItemInput(
                        "Victor",
                        0,
                        240_000,
                        null,
                        12,
                        5,
                        6
                )),
                null
        )))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining(
                        "closingPieces must not exceed openingPieces"
                );
    }

    @Test
    void databaseConstraintRejectsInventoryDeltaMismatch() {
        UUID sessionId = createSession();
        Instant now = Instant.parse("2026-12-02T08:00:00Z");
        jdbc.update(
                """
                INSERT INTO session_finances (
                    session_id,
                    male_count, male_fee_per_person,
                    female_count, female_fee_per_person,
                    court_count, court_hours, court_hourly_rate,
                    created_at, updated_at
                ) VALUES (?, 0, 0, 0, 0, 0, 0, 0, ?, ?)
                """,
                sessionId,
                Timestamp.from(now),
                Timestamp.from(now)
        );

        assertThatThrownBy(() -> jdbc.update(
                """
                INSERT INTO session_finance_shuttle_items (
                    id, session_id, name, quantity, unit_price,
                    used_pieces, pieces_per_tube,
                    opening_pieces, closing_pieces, sort_order
                ) VALUES (?, ?, 'Mismatch', 0, 120000, 7, 12, 20, 12, 0)
                """,
                UUID.randomUUID(),
                sessionId
        )).isInstanceOf(DataIntegrityViolationException.class);
    }

    private UUID createSession() {
        Instant now = Instant.parse("2026-12-02T08:00:00Z");
        UUID venueId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();

        jdbc.update(
                """
                INSERT INTO venues (
                    id, name, active, created_at, updated_at
                ) VALUES (?, 'Inventory Venue', TRUE, ?, ?)
                """,
                venueId,
                Timestamp.from(now),
                Timestamp.from(now)
        );
        jdbc.update(
                """
                INSERT INTO sessions (
                    id, venue_id, title, sport_code, match_format,
                    planned_start_at, planned_end_at, status, started_at,
                    completed_at, cancelled_at, version, created_at, updated_at
                ) VALUES (?, ?, 'Inventory Session', 'BADMINTON', 'DOUBLES',
                          ?, ?, 'IN_PROGRESS', ?, NULL, NULL, 0, ?, ?)
                """,
                sessionId,
                venueId,
                Timestamp.from(now),
                Timestamp.from(now.plusSeconds(7200)),
                Timestamp.from(now),
                Timestamp.from(now),
                Timestamp.from(now)
        );
        return sessionId;
    }
}
