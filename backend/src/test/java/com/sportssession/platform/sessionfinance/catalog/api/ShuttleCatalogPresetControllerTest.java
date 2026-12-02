package com.sportssession.platform.sessionfinance.catalog.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.sportssession.platform.sessionfinance.catalog.application.ShuttleCatalogPresetService;
import com.sportssession.platform.sessionfinance.catalog.domain.DuplicateShuttleCatalogPresetException;
import com.sportssession.platform.sessionfinance.catalog.domain.ShuttleCatalogPreset;
import com.sportssession.platform.sessionfinance.catalog.domain.ShuttleCatalogPresetNotFoundException;
import com.sportssession.platform.shared.api.GlobalExceptionHandler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.http.converter.json.Jackson2ObjectMapperBuilder;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ShuttleCatalogPresetControllerTest {

    private static final UUID PRESET_ID =
            UUID.fromString("00000000-0000-0000-0000-000000000017");
    private static final Instant NOW =
            Instant.parse("2026-12-02T08:00:00Z");

    private ShuttleCatalogPresetService service;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        service = mock(ShuttleCatalogPresetService.class);
        ObjectMapper objectMapper = Jackson2ObjectMapperBuilder.json()
                .featuresToDisable(
                        SerializationFeature.WRITE_DATES_AS_TIMESTAMPS
                )
                .build();
        mockMvc = MockMvcBuilders.standaloneSetup(
                        new ShuttleCatalogPresetController(service)
                )
                .setControllerAdvice(new GlobalExceptionHandler())
                .setMessageConverters(
                        new MappingJackson2HttpMessageConverter(objectMapper)
                )
                .build();
    }

    @Test
    void listsAndCreatesPresetWithStableResponseContract() throws Exception {
        when(service.list()).thenReturn(List.of(preset(true)));
        when(service.create(any())).thenReturn(preset(true));

        mockMvc.perform(get("/api/shuttle-presets"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(PRESET_ID.toString()))
                .andExpect(jsonPath("$[0].name").value("Yonex AS-30"))
                .andExpect(jsonPath("$[0].defaultTubePrice").value(270000))
                .andExpect(jsonPath("$[0].defaultPiecesPerTube").value(12))
                .andExpect(jsonPath("$[0].active").value(true));

        mockMvc.perform(post("/api/shuttle-presets")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Yonex AS-30",
                                  "defaultTubePrice": 270000,
                                  "defaultPiecesPerTube": 12
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(header().string(
                        "Location",
                        "http://localhost/api/shuttle-presets/" + PRESET_ID
                ))
                .andExpect(jsonPath("$.id").value(PRESET_ID.toString()))
                .andExpect(jsonPath("$.active").value(true));
    }

    @Test
    void mapsDuplicateAndMissingPresetToStableHttpStatuses() throws Exception {
        when(service.create(any())).thenThrow(
                new DuplicateShuttleCatalogPresetException("Yonex AS-30")
        );
        when(service.update(eq(PRESET_ID), any())).thenThrow(
                new ShuttleCatalogPresetNotFoundException(PRESET_ID)
        );

        mockMvc.perform(post("/api/shuttle-presets")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Yonex AS-30",
                                  "defaultTubePrice": 270000,
                                  "defaultPiecesPerTube": 12
                                }
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message")
                        .value("A shuttle preset with this name already exists: Yonex AS-30"));

        mockMvc.perform(put("/api/shuttle-presets/{presetId}", PRESET_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Yonex AS-30",
                                  "defaultTubePrice": 280000,
                                  "defaultPiecesPerTube": 12,
                                  "active": false
                                }
                                """))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message")
                        .value("Shuttle preset not found: " + PRESET_ID));
    }

    @Test
    void rejectsInvalidPiecesPerTubeBeforeService() throws Exception {
        mockMvc.perform(post("/api/shuttle-presets")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Yonex AS-30",
                                  "defaultTubePrice": 270000,
                                  "defaultPiecesPerTube": 0
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.defaultPiecesPerTube")
                        .value("defaultPiecesPerTube must be positive"));
    }

    private ShuttleCatalogPreset preset(boolean active) {
        return new ShuttleCatalogPreset(
                PRESET_ID,
                "Yonex AS-30",
                270_000,
                12,
                active,
                NOW,
                NOW
        );
    }
}
