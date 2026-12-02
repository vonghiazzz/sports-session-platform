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

class PlayerCapabilityRateLimitFilterTest {
    private static final String TOKEN = "00000000-0000-0000-0000-000000000001";
    private static final Clock CLOCK =
            Clock.fixed(Instant.parse("2026-12-02T12:00:10Z"), ZoneOffset.UTC);

    @Test
    void rejectsReadTrafficAfterPerTokenLimitWithoutLeakingToken() throws Exception {
        SimpleMeterRegistry registry = new SimpleMeterRegistry();
        PlayerCapabilityRateLimitFilter filter = filter(registry, true, false, 100, 2, 10, 10, 100);

        assertEquals(200, execute(filter, "GET", path("/snapshot"), "203.0.113.10", null).getStatus());
        assertEquals(200, execute(filter, "GET", path("/snapshot"), "203.0.113.10", null).getStatus());

        MockHttpServletResponse rejected =
                execute(filter, "GET", path("/snapshot"), "203.0.113.10", null);

        assertEquals(429, rejected.getStatus());
        assertEquals("50", rejected.getHeader("Retry-After"));
        assertTrue(rejected.getContentAsString().contains("/api/player-session-access/{token}"));
        assertFalse(rejected.getContentAsString().contains(TOKEN));
        assertEquals(1.0, registry.get("sports.security.rate_limit.rejected")
                .tag("bucket", "read").counter().count());
    }

    @Test
    void usesSeparateMutationAndSseBuckets() throws Exception {
        PlayerCapabilityRateLimitFilter filter =
                filter(new SimpleMeterRegistry(), true, false, 100, 100, 1, 1, 100);

        assertEquals(200, execute(filter, "POST", path("/push-subscriptions"), "203.0.113.10", null).getStatus());
        assertEquals(429, execute(filter, "PUT", path("/phone-number"), "203.0.113.10", null).getStatus());

        assertEquals(200, execute(filter, "GET", path("/events"), "203.0.113.10", null).getStatus());
        assertEquals(429, execute(filter, "GET", path("/events"), "203.0.113.10", null).getStatus());

        assertEquals(200, execute(filter, "GET", path("/snapshot"), "203.0.113.10", null).getStatus());
    }

    @Test
    void appliesClientCeilingEvenWhenTokenIsMalformed() throws Exception {
        PlayerCapabilityRateLimitFilter filter =
                filter(new SimpleMeterRegistry(), true, false, 2, 100, 100, 100, 100);
        String malformed = "/api/player-session-access/not-a-token/snapshot";

        assertEquals(200, execute(filter, "GET", malformed, "203.0.113.10", null).getStatus());
        assertEquals(200, execute(filter, "GET", malformed, "203.0.113.10", null).getStatus());
        assertEquals(429, execute(filter, "GET", malformed, "203.0.113.10", null).getStatus());
    }

    @Test
    void trustsFirstForwardedAddressWhenConfigured() throws Exception {
        PlayerCapabilityRateLimitFilter filter =
                filter(new SimpleMeterRegistry(), true, true, 1, 100, 100, 100, 100);

        assertEquals(200, execute(filter, "GET", path("/snapshot"), "10.0.0.1",
                "203.0.113.99, 198.51.100.1").getStatus());
        assertEquals(429, execute(filter, "GET", path("/snapshot"), "10.0.0.2",
                "203.0.113.99, 198.51.100.222").getStatus());
    }

    @Test
    void leavesCorsPreflightOutsideRateAccounting() throws Exception {
        PlayerCapabilityRateLimitFilter filter =
                filter(new SimpleMeterRegistry(), true, false, 1, 1, 1, 1, 100);

        assertEquals(200, execute(filter, "OPTIONS", path("/push-subscriptions"), "203.0.113.10", null).getStatus());
        assertEquals(200, execute(filter, "OPTIONS", path("/push-subscriptions"), "203.0.113.10", null).getStatus());
        assertEquals(200, execute(filter, "GET", path("/snapshot"), "203.0.113.10", null).getStatus());
    }

    @Test
    void leavesOtherApiRoutesAndDisabledLimiterUntouched() throws Exception {
        PlayerCapabilityRateLimitFilter enabled =
                filter(new SimpleMeterRegistry(), true, false, 1, 1, 1, 1, 100);
        assertEquals(200, execute(enabled, "GET", "/api/health", "203.0.113.10", null).getStatus());

        PlayerCapabilityRateLimitFilter disabled =
                filter(new SimpleMeterRegistry(), false, false, 1, 1, 1, 1, 100);
        assertEquals(200, execute(disabled, "GET", path("/snapshot"), "203.0.113.10", null).getStatus());
        assertEquals(200, execute(disabled, "GET", path("/snapshot"), "203.0.113.10", null).getStatus());
    }

    @Test
    void failsClosedForNewKeysWhenLimiterCapacityIsExhausted() throws Exception {
        SimpleMeterRegistry registry = new SimpleMeterRegistry();
        PlayerCapabilityRateLimitFilter filter =
                filter(registry, true, false, 100, 100, 100, 100, 2);

        assertEquals(200, execute(filter, "GET", path("/snapshot"), "203.0.113.10", null).getStatus());
        MockHttpServletResponse rejected = execute(
                filter, "GET",
                "/api/player-session-access/00000000-0000-0000-0000-000000000002/snapshot",
                "203.0.113.10", null
        );

        assertEquals(429, rejected.getStatus());
        assertEquals(1.0, registry.get("sports.security.rate_limit.rejected")
                .tag("bucket", "capacity").counter().count());
    }

    private static PlayerCapabilityRateLimitFilter filter(
            SimpleMeterRegistry registry,
            boolean enabled,
            boolean trustForwardedFor,
            int clientLimit,
            int readLimit,
            int mutationLimit,
            int sseLimit,
            int maxKeys
    ) {
        return new PlayerCapabilityRateLimitFilter(
                registry, enabled, trustForwardedFor, clientLimit, readLimit,
                mutationLimit, sseLimit, maxKeys, CLOCK
        );
    }

    private static MockHttpServletResponse execute(
            PlayerCapabilityRateLimitFilter filter,
            String method,
            String uri,
            String remoteAddress,
            String forwardedFor
    ) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest(method, uri);
        request.setRemoteAddr(remoteAddress);
        if (forwardedFor != null) request.addHeader("X-Forwarded-For", forwardedFor);
        MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request, response, (servletRequest, servletResponse) ->
                ((MockHttpServletResponse) servletResponse).setStatus(200));
        return response;
    }

    private static String path(String suffix) {
        return "/api/player-session-access/" + TOKEN + suffix;
    }
}
