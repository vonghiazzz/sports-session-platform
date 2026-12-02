package com.sportssession.platform.shared.observability;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class FrontendRuntimeErrorMetricsTest {
    @Test
    void recordsOnlyBoundedKindAndRouteTags() {
        SimpleMeterRegistry registry = new SimpleMeterRegistry();
        FrontendRuntimeErrorMetrics metrics = new FrontendRuntimeErrorMetrics(registry);

        metrics.record(FrontendRuntimeErrorKind.WINDOW_ERROR, FrontendRouteGroup.PLAYER_CAPABILITY);
        metrics.record(FrontendRuntimeErrorKind.WINDOW_ERROR, FrontendRouteGroup.PLAYER_CAPABILITY);
        metrics.record(FrontendRuntimeErrorKind.UNHANDLED_REJECTION, FrontendRouteGroup.LIVE_SESSION);

        assertThat(metrics.totalCount()).isEqualTo(3);
        assertThat(registry.get("sports.frontend.runtime_errors")
                .tag("kind", "window_error")
                .tag("route_group", "player_capability")
                .counter().count()).isEqualTo(2.0);
        assertThat(registry.get("sports.frontend.runtime_errors")
                .tag("kind", "unhandled_rejection")
                .tag("route_group", "live_session")
                .counter().count()).isEqualTo(1.0);
    }
}
