package com.sportssession.platform.sessionfinance.catalog.domain;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

public record ShuttleCatalogPreset(
        UUID id,
        String name,
        long defaultTubePrice,
        int defaultPiecesPerTube,
        boolean active,
        Instant createdAt,
        Instant updatedAt
) {
    public ShuttleCatalogPreset {
        Objects.requireNonNull(id, "id is required");
        Objects.requireNonNull(name, "name is required");
        Objects.requireNonNull(createdAt, "createdAt is required");
        Objects.requireNonNull(updatedAt, "updatedAt is required");
        name = name.strip();
        if (name.isEmpty()) {
            throw new IllegalArgumentException("name must not be blank");
        }
        if (name.length() > 120) {
            throw new IllegalArgumentException("name must not exceed 120 characters");
        }
        if (defaultTubePrice < 0) {
            throw new IllegalArgumentException("defaultTubePrice must not be negative");
        }
        if (defaultPiecesPerTube <= 0) {
            throw new IllegalArgumentException("defaultPiecesPerTube must be positive");
        }
    }
}
