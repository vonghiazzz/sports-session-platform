package com.sportssession.platform.sessionfinance.catalog.api;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record SaveShuttleCatalogPresetRequest(
        @NotBlank(message = "name is required")
        @Size(max = 120, message = "name must not exceed 120 characters")
        String name,

        @PositiveOrZero(message = "defaultTubePrice must not be negative")
        long defaultTubePrice,

        @Positive(message = "defaultPiecesPerTube must be positive")
        int defaultPiecesPerTube,

        Boolean active
) {
    public boolean activeOrDefault() {
        return active == null || active;
    }
}
