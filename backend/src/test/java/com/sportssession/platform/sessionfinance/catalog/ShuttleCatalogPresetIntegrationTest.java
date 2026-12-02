package com.sportssession.platform.sessionfinance.catalog;

import com.sportssession.platform.sessionfinance.catalog.application.SaveShuttleCatalogPresetCommand;
import com.sportssession.platform.sessionfinance.catalog.application.ShuttleCatalogPresetService;
import com.sportssession.platform.sessionfinance.catalog.domain.DuplicateShuttleCatalogPresetException;
import com.sportssession.platform.sessionfinance.catalog.domain.ShuttleCatalogPresetNotFoundException;
import com.sportssession.platform.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ShuttleCatalogPresetIntegrationTest extends PostgreSqlIntegrationTest {

    @Autowired
    private ShuttleCatalogPresetService service;

    @Test
    void createsListsUpdatesAndRejectsCaseInsensitiveDuplicateNames() {
        var first = service.create(new SaveShuttleCatalogPresetCommand(
                "Yonex AS-30", 270_000, 12, true
        ));
        var second = service.create(new SaveShuttleCatalogPresetCommand(
                "Victor Master Ace", 250_000, 12, true
        ));

        assertThat(service.list())
                .extracting(preset -> preset.id())
                .containsExactly(second.id(), first.id());

        var updated = service.update(
                first.id(),
                new SaveShuttleCatalogPresetCommand(
                        "Yonex AS-30", 280_000, 12, false
                )
        );
        assertThat(updated.defaultTubePrice()).isEqualTo(280_000);
        assertThat(updated.active()).isFalse();
        assertThat(service.list().getLast().id()).isEqualTo(first.id());

        assertThatThrownBy(() ->
                service.create(new SaveShuttleCatalogPresetCommand(
                        "victor master ace", 260_000, 12, true
                ))
        )
                .isInstanceOf(DuplicateShuttleCatalogPresetException.class)
                .hasMessageContaining("already exists");

        assertThatThrownBy(() ->
                service.update(
                        java.util.UUID.randomUUID(),
                        new SaveShuttleCatalogPresetCommand(
                                "Missing", 100_000, 12, true
                        )
                )
        )
                .isInstanceOf(ShuttleCatalogPresetNotFoundException.class)
                .hasMessageContaining("not found");
    }
}
