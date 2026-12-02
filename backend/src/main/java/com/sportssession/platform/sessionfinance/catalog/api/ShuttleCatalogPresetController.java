package com.sportssession.platform.sessionfinance.catalog.api;

import com.sportssession.platform.sessionfinance.catalog.application.SaveShuttleCatalogPresetCommand;
import com.sportssession.platform.sessionfinance.catalog.application.ShuttleCatalogPresetService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/shuttle-presets")
public class ShuttleCatalogPresetController {

    private final ShuttleCatalogPresetService service;

    public ShuttleCatalogPresetController(
            ShuttleCatalogPresetService service
    ) {
        this.service = service;
    }

    @GetMapping
    public List<ShuttleCatalogPresetResponse> list() {
        return service.list().stream()
                .map(ShuttleCatalogPresetResponse::from)
                .toList();
    }

    @PostMapping
    public ResponseEntity<ShuttleCatalogPresetResponse> create(
            @Valid @RequestBody SaveShuttleCatalogPresetRequest request
    ) {
        var created = service.create(command(request));
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(created.id())
                .toUri();
        return ResponseEntity.created(location)
                .body(ShuttleCatalogPresetResponse.from(created));
    }

    @PutMapping("/{presetId}")
    public ShuttleCatalogPresetResponse update(
            @PathVariable UUID presetId,
            @Valid @RequestBody SaveShuttleCatalogPresetRequest request
    ) {
        return ShuttleCatalogPresetResponse.from(
                service.update(presetId, command(request))
        );
    }

    private SaveShuttleCatalogPresetCommand command(
            SaveShuttleCatalogPresetRequest request
    ) {
        return new SaveShuttleCatalogPresetCommand(
                request.name(),
                request.defaultTubePrice(),
                request.defaultPiecesPerTube(),
                request.activeOrDefault()
        );
    }
}
