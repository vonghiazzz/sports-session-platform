package com.sportssession.platform.shared.api;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ApiErrorPathSanitizerTest {

    @Test
    void redactsPersonalCapabilityTokenFromRootAndNestedPaths() {
        assertThat(ApiErrorPathSanitizer.sanitize(
                "/api/player-session-access/550e8400-e29b-41d4-a716-446655440000"
        )).isEqualTo("/api/player-session-access/{token}");

        assertThat(ApiErrorPathSanitizer.sanitize(
                "/api/player-session-access/550e8400-e29b-41d4-a716-446655440000/snapshot"
        )).isEqualTo("/api/player-session-access/{token}/snapshot");
    }

    @Test
    void redactsMalformedCapabilitySegmentsToo() {
        assertThat(ApiErrorPathSanitizer.sanitize(
                "/api/player-session-access/not-a-uuid/turn-calls"
        )).isEqualTo("/api/player-session-access/{token}/turn-calls");
    }

    @Test
    void leavesNonCapabilityPathsUnchanged() {
        assertThat(ApiErrorPathSanitizer.sanitize("/api/sessions/session-1"))
                .isEqualTo("/api/sessions/session-1");
        assertThat(ApiErrorPathSanitizer.sanitize("/api/player-session-access"))
                .isEqualTo("/api/player-session-access");
    }
}
