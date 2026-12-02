package com.sportssession.platform.shared.observability;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import io.micrometer.core.instrument.distribution.HistogramSnapshot;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

@Component
public class PlatformHttpMetrics {
    private final MeterRegistry registry;
    private final Timer allRequests;
    private final Map<String, Counter> statusCounters = new ConcurrentHashMap<>();

    public PlatformHttpMetrics(MeterRegistry registry) {
        this.registry = registry;
        this.allRequests = Timer.builder("sports.http.requests")
                .description("All application HTTP request durations")
                .publishPercentiles(0.50, 0.95, 0.99)
                .distributionStatisticExpiry(Duration.ofMinutes(10))
                .distributionStatisticBufferLength(3)
                .register(registry);
    }

    public void record(String method, String route, int status, long durationNanos) {
        String statusClass = statusClass(status);
        allRequests.record(durationNanos, TimeUnit.NANOSECONDS);
        Timer.builder("sports.http.route.requests")
                .tag("method", method)
                .tag("route", route)
                .tag("status_class", statusClass)
                .register(registry)
                .record(durationNanos, TimeUnit.NANOSECONDS);
        statusCounters.computeIfAbsent(statusClass, key ->
                Counter.builder("sports.http.responses")
                        .tag("status_class", key)
                        .register(registry)
        ).increment();
    }

    public Snapshot snapshot() {
        HistogramSnapshot histogram = allRequests.takeSnapshot();
        return new Snapshot(
                allRequests.count(),
                percentileMillis(histogram, 0.50),
                percentileMillis(histogram, 0.95),
                percentileMillis(histogram, 0.99),
                counterValue("4xx"),
                counterValue("5xx")
        );
    }

    private double counterValue(String statusClass) {
        Counter counter = statusCounters.get(statusClass);
        return counter == null ? 0.0 : counter.count();
    }

    private static double percentileMillis(HistogramSnapshot snapshot, double percentile) {
        for (var value : snapshot.percentileValues()) {
            if (Math.abs(value.percentile() - percentile) < 0.0001) {
                return value.value(TimeUnit.MILLISECONDS);
            }
        }
        return 0.0;
    }

    private static String statusClass(int status) {
        if (status >= 500) return "5xx";
        if (status >= 400) return "4xx";
        if (status >= 300) return "3xx";
        if (status >= 200) return "2xx";
        return "other";
    }

    public record Snapshot(
            long count,
            double p50Ms,
            double p95Ms,
            double p99Ms,
            double responses4xx,
            double responses5xx
    ) {
    }
}
