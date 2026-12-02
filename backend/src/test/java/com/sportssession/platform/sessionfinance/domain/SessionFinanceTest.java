package com.sportssession.platform.sessionfinance.domain;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class SessionFinanceTest {

    @Test
    void calculatesRevenueExpensesAndNetAmount() {
        SessionFinance finance = new SessionFinance(
                UUID.randomUUID(),
                20,
                100_000,
                10,
                80_000,
                4,
                new BigDecimal("3.50"),
                150_000,
                List.of(
                        new SessionFinanceShuttleItem(
                                UUID.randomUUID(),
                                "Yonex AS-30",
                                2,
                                450_000,
                                null,
                                null
                        ),
                        new SessionFinanceShuttleItem(
                                UUID.randomUUID(),
                                "Victor Gold",
                                1,
                                300_000,
                                null,
                                null
                        )
                ),
                Instant.parse("2026-12-01T10:00:00Z"),
                Instant.parse("2026-12-01T10:00:00Z")
        );

        assertThat(finance.maleRevenue()).isEqualTo(2_000_000);
        assertThat(finance.femaleRevenue()).isEqualTo(800_000);
        assertThat(finance.participantRevenue()).isEqualTo(2_800_000);
        assertThat(finance.courtCost()).isEqualTo(2_100_000);
        assertThat(finance.shuttleCost()).isEqualTo(1_200_000);
        assertThat(finance.totalExpense()).isEqualTo(3_300_000);
        assertThat(finance.netAmount()).isEqualTo(-500_000);
    }

    @Test
    void calculatesPartialTubeCostFromUsedPieces() {
        SessionFinanceShuttleItem item = new SessionFinanceShuttleItem(
                UUID.randomUUID(),
                "Yonex AS-30",
                0,
                270_000,
                8,
                12
        );

        assertThat(item.usesPartialTubePricing()).isTrue();
        assertThat(item.totalCost()).isEqualTo(180_000);
    }
    @Test
    void roundsCourtCostHalfUpToWholeCurrencyUnit() {
        SessionFinance finance = new SessionFinance(
                UUID.randomUUID(),
                0,
                0,
                0,
                0,
                1,
                new BigDecimal("1.50"),
                150_001,
                List.of(),
                Instant.parse("2026-12-02T08:00:00Z"),
                Instant.parse("2026-12-02T08:00:00Z")
        );

        assertThat(finance.courtCost()).isEqualTo(225_002);
    }

    @Test
    void roundsPartialShuttleCostHalfUpToWholeCurrencyUnit() {
        SessionFinanceShuttleItem item = new SessionFinanceShuttleItem(
                UUID.randomUUID(),
                "Rounding shuttle",
                0,
                10,
                1,
                4
        );

        assertThat(item.totalCost()).isEqualTo(3);
    }

}
