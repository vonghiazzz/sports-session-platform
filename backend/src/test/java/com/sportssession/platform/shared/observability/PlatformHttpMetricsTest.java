package com.sportssession.platform.shared.observability;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;

import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

class PlatformHttpMetricsTest {
    @Test
    void recordsRequestLatencyAndStatusClasses() {
        SimpleMeterRegistry registry = new SimpleMeterRegistry();
        PlatformHttpMetrics metrics = new PlatformHttpMetrics(registry);

        metrics.record("GET", "/api/sessions/{sessionId}", 200,
                TimeUnit.MILLISECONDS.toNanos(10));
        metrics.record("GET", "/api/sessions/{sessionId}", 503,
                TimeUnit.MILLISECONDS.toNanos(30));

        PlatformHttpMetrics.Snapshot snapshot = metrics.snapshot();
        assertThat(snapshot.count()).isEqualTo(2);
        assertThat(snapshot.responses5xx()).isEqualTo(1.0);
        assertThat(registry.get("sports.http.route.requests")
                .tag("status_class", "2xx").timer().count()).isEqualTo(1);
        assertThat(registry.get("sports.http.route.requests")
                .tag("status_class", "5xx").timer().count()).isEqualTo(1);
    }
}
