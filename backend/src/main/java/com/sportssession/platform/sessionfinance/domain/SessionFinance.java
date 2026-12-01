package com.sportssession.platform.sessionfinance.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

public record SessionFinance(
        UUID sessionId,
        int maleCount,
        long maleFeePerPerson,
        int femaleCount,
        long femaleFeePerPerson,
        int courtCount,
        BigDecimal courtHours,
        long courtHourlyRate,
        List<SessionFinanceShuttleItem> shuttleItems,
        Instant createdAt,
        Instant updatedAt
) {
    public SessionFinance {
        Objects.requireNonNull(sessionId, "sessionId is required");
        Objects.requireNonNull(courtHours, "courtHours is required");
        Objects.requireNonNull(shuttleItems, "shuttleItems is required");
        if (maleCount < 0 || femaleCount < 0 || courtCount < 0) {
            throw new IllegalArgumentException("counts must not be negative");
        }
        if (maleFeePerPerson < 0 || femaleFeePerPerson < 0
                || courtHourlyRate < 0) {
            throw new IllegalArgumentException("money values must not be negative");
        }
        if (courtHours.signum() < 0) {
            throw new IllegalArgumentException("courtHours must not be negative");
        }
        courtHours = courtHours.setScale(2, RoundingMode.HALF_UP);
        shuttleItems = List.copyOf(shuttleItems);
    }

    public long maleRevenue() {
        return Math.multiplyExact(maleCount, maleFeePerPerson);
    }

    public long femaleRevenue() {
        return Math.multiplyExact(femaleCount, femaleFeePerPerson);
    }

    public long participantRevenue() {
        return Math.addExact(maleRevenue(), femaleRevenue());
    }

    public long courtCost() {
        BigDecimal total = BigDecimal.valueOf(courtHourlyRate)
                .multiply(BigDecimal.valueOf(courtCount))
                .multiply(courtHours)
                .setScale(0, RoundingMode.HALF_UP);
        return total.longValueExact();
    }

    public long shuttleCost() {
        long total = 0;
        for (SessionFinanceShuttleItem item : shuttleItems) {
            total = Math.addExact(total, item.totalCost());
        }
        return total;
    }

    public long totalExpense() {
        return Math.addExact(courtCost(), shuttleCost());
    }

    public long netAmount() {
        return Math.subtractExact(participantRevenue(), totalExpense());
    }
}
