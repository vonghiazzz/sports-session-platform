package com.sportssession.platform.shared.security;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class FrontendRuntimeErrorRateLimitFilterTest {
    private static final Clock CLOCK =
            Clock.fixed(Instant.parse("2026-12-02T13:30:10Z"), ZoneOffset.UTC);

    @Test
    void boundsPublicTelemetryPerClientWithoutEchoingClientIdentity() throws Exception {
        SimpleMeterRegistry registry = new SimpleMeterRegistry();
        FrontendRuntimeErrorRateLimitFilter filter =
                new FrontendRuntimeErrorRateLimitFilter(registry, true, false, 2, 100, CLOCK);

        assertEquals(204, execute(filter, "203.0.113.10").getStatus());
        assertEquals(204, execute(filter, "203.0.113.10").getStatus());

        MockHttpServletResponse rejected = execute(filter, "203.0.113.10");
        assertEquals(429, rejected.getStatus());
        assertEquals("50", rejected.getHeader("Retry-After"));
        assertTrue(rejected.getContentAsString().contains(FrontendRuntimeErrorRateLimitFilter.PATH));
        assertFalse(rejected.getContentAsString().contains("203.0.113.10"));
        assertEquals(1.0, registry.get("sports.security.rate_limit.rejected")
                .tag("bucket", "frontend_error").counter().count());
    }

    @Test
    void leavesOtherRoutesAndPreflightUntouched() throws Exception {
        FrontendRuntimeErrorRateLimitFilter filter =
                new FrontendRuntimeErrorRateLimitFilter(new SimpleMeterRegistry(), true, false, 1, 100, CLOCK);

        MockHttpServletRequest other = new MockHttpServletRequest("POST", "/api/health");
        MockHttpServletResponse otherResponse = new MockHttpServletResponse();
        filter.doFilter(other, otherResponse, (req, res) ->
                ((MockHttpServletResponse) res).setStatus(204));
        assertEquals(204, otherResponse.getStatus());

        MockHttpServletRequest options =
                new MockHttpServletRequest("OPTIONS", FrontendRuntimeErrorRateLimitFilter.PATH);
        MockHttpServletResponse optionsResponse = new MockHttpServletResponse();
        filter.doFilter(options, optionsResponse, (req, res) ->
                ((MockHttpServletResponse) res).setStatus(204));
        assertEquals(204, optionsResponse.getStatus());
    }

    private static MockHttpServletResponse execute(
            FrontendRuntimeErrorRateLimitFilter filter,
            String remoteAddress
    ) throws Exception {
        MockHttpServletRequest request =
                new MockHttpServletRequest("POST", FrontendRuntimeErrorRateLimitFilter.PATH);
        request.setRemoteAddr(remoteAddress);
        MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request, response, (req, res) ->
                ((MockHttpServletResponse) res).setStatus(204));
        return response;
    }
}
