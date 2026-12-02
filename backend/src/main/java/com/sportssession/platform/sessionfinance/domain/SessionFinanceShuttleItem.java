package com.sportssession.platform.sessionfinance.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;
import java.util.UUID;

public record SessionFinanceShuttleItem(
        UUID id,
        String name,
        int quantity,
        long unitPrice,
        Integer usedPieces,
        Integer piecesPerTube,
        Integer openingPieces,
        Integer closingPieces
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
        if ((usedPieces == null) != (piecesPerTube == null)) {
            throw new IllegalArgumentException(
                    "usedPieces and piecesPerTube must be provided together"
            );
        }
        if (usedPieces != null && usedPieces < 0) {
            throw new IllegalArgumentException("usedPieces must not be negative");
        }
        if (piecesPerTube != null && piecesPerTube <= 0) {
            throw new IllegalArgumentException("piecesPerTube must be positive");
        }
        if ((openingPieces == null) != (closingPieces == null)) {
            throw new IllegalArgumentException(
                    "openingPieces and closingPieces must be provided together"
            );
        }
        if (openingPieces != null) {
            if (openingPieces < 0 || closingPieces < 0) {
                throw new IllegalArgumentException(
                        "inventory pieces must not be negative"
                );
            }
            if (closingPieces > openingPieces) {
                throw new IllegalArgumentException(
                        "closingPieces must not exceed openingPieces"
                );
            }
            if (piecesPerTube == null) {
                throw new IllegalArgumentException(
                        "piecesPerTube is required when inventory is tracked"
                );
            }
            int inventoryUsed = openingPieces - closingPieces;
            if (usedPieces == null || usedPieces != inventoryUsed) {
                throw new IllegalArgumentException(
                        "usedPieces must equal openingPieces - closingPieces"
                );
            }
        }
    }

    public SessionFinanceShuttleItem(
            UUID id,
            String name,
            int quantity,
            long unitPrice,
            Integer usedPieces,
            Integer piecesPerTube
    ) {
        this(
                id,
                name,
                quantity,
                unitPrice,
                usedPieces,
                piecesPerTube,
                null,
                null
        );
    }

    public boolean inventoryTracked() {
        return openingPieces != null;
    }

    public boolean usesPartialTubePricing() {
        return usedPieces != null;
    }

    public long totalCost() {
        if (!usesPartialTubePricing()) {
            return Math.multiplyExact(quantity, unitPrice);
        }
        return BigDecimal.valueOf(unitPrice)
                .multiply(BigDecimal.valueOf(usedPieces))
                .divide(
                        BigDecimal.valueOf(piecesPerTube),
                        0,
                        RoundingMode.HALF_UP
                )
                .longValueExact();
    }
}
