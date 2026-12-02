package com.sportssession.platform.sessionfinance.catalog.api;

import com.sportssession.platform.sessionfinance.catalog.domain.ShuttleCatalogPreset;

import java.time.Instant;
import java.util.UUID;

public record ShuttleCatalogPresetResponse(
        UUID id,
        String name,
        long defaultTubePrice,
        int defaultPiecesPerTube,
        boolean active,
        Instant createdAt,
        Instant updatedAt
) {
    static ShuttleCatalogPresetResponse from(
            ShuttleCatalogPreset preset
    ) {
        return new ShuttleCatalogPresetResponse(
                preset.id(),
                preset.name(),
                preset.defaultTubePrice(),
                preset.defaultPiecesPerTube(),
                preset.active(),
                preset.createdAt(),
                preset.updatedAt()
        );
    }
}
