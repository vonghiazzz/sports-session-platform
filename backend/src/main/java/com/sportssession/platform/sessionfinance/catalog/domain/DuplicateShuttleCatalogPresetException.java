package com.sportssession.platform.sessionfinance.catalog.domain;

public class DuplicateShuttleCatalogPresetException extends RuntimeException {

    public DuplicateShuttleCatalogPresetException(String name) {
        super("A shuttle preset with this name already exists: " + name);
    }
}
