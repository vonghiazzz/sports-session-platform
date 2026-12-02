package com.sportssession.platform.shared.security;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class ApiSecurityHeadersFilterTest {

    private final ApiSecurityHeadersFilter filter = new ApiSecurityHeadersFilter();

    @Test
    void appliesBaselineSecurityHeadersToApiResponses() throws Exception {
        MockHttpServletResponse response = filter("GET", "/api/health");

        assertEquals("nosniff", response.getHeader("X-Content-Type-Options"));
        assertEquals("DENY", response.getHeader("X-Frame-Options"));
        assertEquals("no-referrer", response.getHeader("Referrer-Policy"));
        assertEquals("0", response.getHeader("X-XSS-Protection"));
        assertEquals(
                "geolocation=(), microphone=(), payment=(), usb=()",
                response.getHeader("Permissions-Policy")
        );
        assertNull(response.getHeader("Cache-Control"));
    }

    @Test
    void preventsStorageOfPlayerCapabilityResponses() throws Exception {
        MockHttpServletResponse response = filter(
                "GET",
                "/api/player-session-access/00000000-0000-0000-0000-000000000001/snapshot"
        );

        assertEquals("no-store", response.getHeader("Cache-Control"));
        assertEquals("no-cache", response.getHeader("Pragma"));
        assertEquals("0", response.getHeader("Expires"));
    }

    @Test
    void keepsPlayerSseUnbufferedByTransformingCaches() throws Exception {
        MockHttpServletResponse response = filter(
                "GET",
                "/api/player-session-access/00000000-0000-0000-0000-000000000001/events"
        );

        assertEquals(
                "no-cache, no-store, no-transform",
                response.getHeader("Cache-Control")
        );
    }

    @Test
    void leavesNonApiResponsesUntouched() throws Exception {
        MockHttpServletResponse response = filter("GET", "/swagger-ui/index.html");

        assertNull(response.getHeader("X-Content-Type-Options"));
        assertNull(response.getHeader("Cache-Control"));
    }

    private MockHttpServletResponse filter(String method, String uri) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest(method, uri);
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(request, response, (servletRequest, servletResponse) -> {
        });
        return response;
    }
}
