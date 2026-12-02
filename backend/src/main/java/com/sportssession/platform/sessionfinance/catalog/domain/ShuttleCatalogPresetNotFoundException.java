package com.sportssession.platform.sessionfinance.catalog.domain;

import java.util.UUID;

public class ShuttleCatalogPresetNotFoundException extends RuntimeException {

    public ShuttleCatalogPresetNotFoundException(UUID id) {
        super("Shuttle preset not found: " + id);
    }
}
