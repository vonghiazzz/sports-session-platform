package com.sportssession.platform.sessionfinance.domain;

import java.util.Objects;
import java.util.UUID;

public record SessionFinanceShuttleItem(
        UUID id,
        String name,
        int quantity,
        long unitPrice
) {
    public SessionFinanceShuttleItem {
        Objects.requireNonNull(id, "id is required");
        Objects.requireNonNull(name, "name is required");
        name = name.strip();
        if (name.isEmpty()) {
            throw new IllegalArgumentException("name must not be blank");
        }
        if (name.length() > 120) {
            throw new IllegalArgumentException("name must not exceed 120 characters");
        }
        if (quantity < 0) {
            throw new IllegalArgumentException("quantity must not be negative");
        }
        if (unitPrice < 0) {
            throw new IllegalArgumentException("unitPrice must not be negative");
        }
    }

    public long totalCost() {
        return Math.multiplyExact(quantity, unitPrice);
    }
}
