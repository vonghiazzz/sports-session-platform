package com.sportssession.platform.shared.observability;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

@Component
public class FrontendRuntimeErrorMetrics {
    private final MeterRegistry registry;
    private final AtomicLong total = new AtomicLong();
    private final Map<String, Counter> counters = new ConcurrentHashMap<>();

    public FrontendRuntimeErrorMetrics(MeterRegistry registry) {
        this.registry = registry;
    }

    public void record(FrontendRuntimeErrorKind kind, FrontendRouteGroup routeGroup) {
        total.incrementAndGet();
        String key = kind.name() + ":" + routeGroup.name();
        counters.computeIfAbsent(key, ignored ->
                Counter.builder("sports.frontend.runtime_errors")
                        .tag("kind", kind.name().toLowerCase())
                        .tag("route_group", routeGroup.name().toLowerCase())
                        .description("Sanitized frontend runtime error reports")
                        .register(registry)
        ).increment();
    }

    public long totalCount() {
        return total.get();
    }
}
