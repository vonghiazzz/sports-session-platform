package com.sportssession.platform.sessionfinance.catalog.infrastructure;

import com.sportssession.platform.sessionfinance.catalog.domain.ShuttleCatalogPreset;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public class ShuttleCatalogPresetRepository {

    private final JdbcTemplate jdbc;

    public ShuttleCatalogPresetRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<ShuttleCatalogPreset> findAll() {
        return jdbc.query(
                """
                SELECT id, name, default_tube_price, default_pieces_per_tube,
                       active, created_at, updated_at
                FROM shuttle_catalog_presets
                ORDER BY active DESC, LOWER(name) ASC, id ASC
                """,
                (rs, rowNum) -> map(
                        rs.getObject("id", UUID.class),
                        rs.getString("name"),
                        rs.getLong("default_tube_price"),
                        rs.getInt("default_pieces_per_tube"),
                        rs.getBoolean("active"),
                        rs.getTimestamp("created_at").toInstant(),
                        rs.getTimestamp("updated_at").toInstant()
                )
        );
    }

    public Optional<ShuttleCatalogPreset> findById(UUID id) {
        return jdbc.query(
                """
                SELECT id, name, default_tube_price, default_pieces_per_tube,
                       active, created_at, updated_at
                FROM shuttle_catalog_presets
                WHERE id = ?
                """,
                (rs, rowNum) -> map(
                        rs.getObject("id", UUID.class),
                        rs.getString("name"),
                        rs.getLong("default_tube_price"),
                        rs.getInt("default_pieces_per_tube"),
                        rs.getBoolean("active"),
                        rs.getTimestamp("created_at").toInstant(),
                        rs.getTimestamp("updated_at").toInstant()
                ),
                id
        ).stream().findFirst();
    }

    public ShuttleCatalogPreset insert(
            ShuttleCatalogPreset preset
    ) {
        jdbc.update(
                """
                INSERT INTO shuttle_catalog_presets (
                    id, name, default_tube_price, default_pieces_per_tube,
                    active, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                preset.id(),
                preset.name(),
                preset.defaultTubePrice(),
                preset.defaultPiecesPerTube(),
                preset.active(),
                Timestamp.from(preset.createdAt()),
                Timestamp.from(preset.updatedAt())
        );
        return preset;
    }

    public boolean update(
            ShuttleCatalogPreset preset
    ) {
        return jdbc.update(
                """
                UPDATE shuttle_catalog_presets
                SET name = ?,
                    default_tube_price = ?,
                    default_pieces_per_tube = ?,
                    active = ?,
                    updated_at = ?
                WHERE id = ?
                """,
                preset.name(),
                preset.defaultTubePrice(),
                preset.defaultPiecesPerTube(),
                preset.active(),
                Timestamp.from(preset.updatedAt()),
                preset.id()
        ) == 1;
    }

    private ShuttleCatalogPreset map(
            UUID id,
            String name,
            long price,
            int pieces,
            boolean active,
            Instant createdAt,
            Instant updatedAt
    ) {
        return new ShuttleCatalogPreset(
                id, name, price, pieces, active, createdAt, updatedAt
        );
    }
}
