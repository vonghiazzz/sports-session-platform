CREATE TABLE shuttle_catalog_presets (
    id UUID PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    default_tube_price BIGINT NOT NULL CHECK (default_tube_price >= 0),
    default_pieces_per_tube INTEGER NOT NULL CHECK (default_pieces_per_tube > 0),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE UNIQUE INDEX uk_shuttle_catalog_presets_name_ci
    ON shuttle_catalog_presets (LOWER(name));
