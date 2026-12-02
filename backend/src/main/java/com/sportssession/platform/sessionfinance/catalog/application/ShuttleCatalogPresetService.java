package com.sportssession.platform.sessionfinance.catalog.application;

import com.sportssession.platform.sessionfinance.catalog.domain.DuplicateShuttleCatalogPresetException;
import com.sportssession.platform.sessionfinance.catalog.domain.ShuttleCatalogPreset;
import com.sportssession.platform.sessionfinance.catalog.domain.ShuttleCatalogPresetNotFoundException;
import com.sportssession.platform.sessionfinance.catalog.infrastructure.ShuttleCatalogPresetRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class ShuttleCatalogPresetService {

    private final ShuttleCatalogPresetRepository repository;
    private final Clock clock;

    public ShuttleCatalogPresetService(
            ShuttleCatalogPresetRepository repository,
            Clock clock
    ) {
        this.repository = repository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<ShuttleCatalogPreset> list() {
        return repository.findAll();
    }

    @Transactional
    public ShuttleCatalogPreset create(
            SaveShuttleCatalogPresetCommand command
    ) {
        Instant now = clock.instant();
        ShuttleCatalogPreset preset = new ShuttleCatalogPreset(
                UUID.randomUUID(),
                command.name(),
                command.defaultTubePrice(),
                command.defaultPiecesPerTube(),
                command.active(),
                now,
                now
        );
        try {
            return repository.insert(preset);
        } catch (DataIntegrityViolationException exception) {
            throw new DuplicateShuttleCatalogPresetException(preset.name());
        }
    }

    @Transactional
    public ShuttleCatalogPreset update(
            UUID id,
            SaveShuttleCatalogPresetCommand command
    ) {
        ShuttleCatalogPreset current = repository.findById(id)
                .orElseThrow(() -> new ShuttleCatalogPresetNotFoundException(id));
        ShuttleCatalogPreset updated = new ShuttleCatalogPreset(
                current.id(),
                command.name(),
                command.defaultTubePrice(),
                command.defaultPiecesPerTube(),
                command.active(),
                current.createdAt(),
                clock.instant()
        );
        try {
            if (!repository.update(updated)) {
                throw new ShuttleCatalogPresetNotFoundException(id);
            }
            return updated;
        } catch (DataIntegrityViolationException exception) {
            throw new DuplicateShuttleCatalogPresetException(updated.name());
        }
    }
}
