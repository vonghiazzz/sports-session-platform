package com.sportssession.platform.sessionfinance.catalog.application;

public record SaveShuttleCatalogPresetCommand(
        String name,
        long defaultTubePrice,
        int defaultPiecesPerTube,
        boolean active
) {
}
