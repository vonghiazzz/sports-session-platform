package com.sportssession.platform.shared.observability;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = FrontendRuntimeErrorController.class)
@AutoConfigureMockMvc(addFilters = false)
class FrontendRuntimeErrorControllerTest {
    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private FrontendRuntimeErrorMetrics metrics;

    @MockitoBean
    private PlatformHttpMetrics platformHttpMetrics;

    @Test
    void acceptsOnlyBoundedEnumsAndReturnsNoContent() throws Exception {
        mockMvc.perform(post("/api/observability/frontend-errors")
                        .contentType("application/json")
                        .content("""
                                {"kind":"WINDOW_ERROR","routeGroup":"PLAYER_SESSION"}
                                """))
                .andExpect(status().isNoContent());

        verify(metrics).record(
                FrontendRuntimeErrorKind.WINDOW_ERROR,
                FrontendRouteGroup.PLAYER_SESSION
        );
    }

    @Test
    void rejectsUnknownKindsWithoutRecordingMetrics() throws Exception {
        mockMvc.perform(post("/api/observability/frontend-errors")
                        .contentType("application/json")
                        .content("""
                                {"kind":"RAW_STACK","routeGroup":"PLAYER_SESSION"}
                                """))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(metrics);
    }
}
