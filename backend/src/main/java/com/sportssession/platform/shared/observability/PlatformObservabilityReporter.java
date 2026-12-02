package com.sportssession.platform.shared.observability;

import com.sportssession.platform.session.realtime.HostSessionRealtimeBroker;
import com.sportssession.platform.session.realtime.PlayerSessionRealtimeBroker;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.concurrent.TimeUnit;

@Component
public class PlatformObservabilityReporter {
    private static final Logger log = LoggerFactory.getLogger(PlatformObservabilityReporter.class);

    private final PlatformHttpMetrics http;
    private final MeterRegistry registry;
    private final PlayerSessionRealtimeBroker playerRealtime;
    private final HostSessionRealtimeBroker hostRealtime;
    private final FrontendRuntimeErrorMetrics frontendRuntimeErrors;
    private final PlatformAlertEvaluator.Thresholds thresholds;

    private long previousHttpCount;
    private long previous5xxCount;
    private long previousPushFailures;
    private long previousSseRejected;
    private long previousFrontendRuntimeErrors;

    public PlatformObservabilityReporter(
            PlatformHttpMetrics http,
            MeterRegistry registry,
            PlayerSessionRealtimeBroker playerRealtime,
            HostSessionRealtimeBroker hostRealtime,
            FrontendRuntimeErrorMetrics frontendRuntimeErrors,
            @Value("${app.observability.alert.min-requests:20}") int minimumRequestSample,
            @Value("${app.observability.alert.max-5xx-rate:0.05}") double max5xxRate,
            @Value("${app.observability.alert.max-p95-ms:1500}") double maxP95Ms,
            @Value("${app.observability.alert.max-push-failures:3}") long maxPushFailures,
            @Value("${app.observability.alert.max-frontend-runtime-errors:5}") long maxFrontendRuntimeErrors
    ) {
        this.http = http;
        this.registry = registry;
        this.playerRealtime = playerRealtime;
        this.hostRealtime = hostRealtime;
        this.frontendRuntimeErrors = frontendRuntimeErrors;
        this.thresholds = new PlatformAlertEvaluator.Thresholds(
                minimumRequestSample,
                max5xxRate,
                maxP95Ms,
                maxPushFailures,
                maxFrontendRuntimeErrors
        );
    }

    @Scheduled(fixedDelayString = "${app.observability.report-ms:60000}")
    public void report() {
        PlatformHttpMetrics.Snapshot snapshot = http.snapshot();
        long httpCount = snapshot.count();
        long fiveXx = Math.round(snapshot.responses5xx());
        long pushFailures = Math.round(counter("sports.push.delivery.failure"));
        long sseRejected = playerRealtime.rejectedConnectionCount()
                + hostRealtime.rejectedConnectionCount();
        long frontendErrors = frontendRuntimeErrors.totalCount();
        double dbPending = value(gauge("hikaricp.connections.pending"));
        double overdue = value(gauge("sports.turn_call.overdue"));

        long intervalRequests = delta(httpCount, previousHttpCount);
        long interval5xx = delta(fiveXx, previous5xxCount);
        long intervalPushFailures = delta(pushFailures, previousPushFailures);
        long intervalSseRejected = delta(sseRejected, previousSseRejected);
        long intervalFrontendErrors = delta(frontendErrors, previousFrontendRuntimeErrors);

        log.info(
                "OBSERVABILITY http_count={} http_p50_ms={} http_p95_ms={} http_p99_ms={} "
                        + "http_4xx={} http_5xx={} db_active={} db_idle={} db_pending={} "
                        + "sessions_active={} participants_active={} matches_active={} match_plans_queued={} "
                        + "push_subscriptions={} push_success={} push_failure={} turn_call_created={} "
                        + "turn_call_ack={} turn_call_overdue={} turn_call_ack_p95_s={} "
                        + "player_sse_active={} player_sse_rejected={} host_sse_active={} host_sse_rejected={} "
                        + "frontend_runtime_errors={}",
                httpCount,
                round(snapshot.p50Ms()),
                round(snapshot.p95Ms()),
                round(snapshot.p99Ms()),
                snapshot.responses4xx(),
                snapshot.responses5xx(),
                value(gauge("hikaricp.connections.active")),
                value(gauge("hikaricp.connections.idle")),
                dbPending,
                value(gauge("sports.sessions.active")),
                value(gauge("sports.participants.active")),
                value(gauge("sports.matches.active")),
                value(gauge("sports.match_plans.queued")),
                value(gauge("sports.push.subscriptions")),
                counter("sports.push.delivery.success"),
                pushFailures,
                counter("sports.turn_call.created"),
                counter("sports.turn_call.acknowledged"),
                overdue,
                timerP95Seconds("sports.turn_call.ack_seconds"),
                playerRealtime.connectionCount(),
                playerRealtime.rejectedConnectionCount(),
                hostRealtime.connectionCount(),
                hostRealtime.rejectedConnectionCount(),
                frontendErrors
        );

        List<String> alerts = PlatformAlertEvaluator.evaluate(
                new PlatformAlertEvaluator.Input(
                        intervalRequests,
                        interval5xx,
                        snapshot.p95Ms(),
                        dbPending,
                        intervalPushFailures,
                        intervalSseRejected,
                        overdue,
                        intervalFrontendErrors
                ),
                thresholds
        );
        if (!alerts.isEmpty()) {
            log.warn(
                    "OBSERVABILITY_ALERT reasons={} interval_requests={} interval_5xx={} "
                            + "http_p95_ms={} db_pending={} push_failures={} sse_rejected={} turn_call_overdue={} "
                            + "frontend_runtime_errors={}",
                    alerts,
                    intervalRequests,
                    interval5xx,
                    round(snapshot.p95Ms()),
                    dbPending,
                    intervalPushFailures,
                    intervalSseRejected,
                    overdue,
                    intervalFrontendErrors
            );
        }

        previousHttpCount = httpCount;
        previous5xxCount = fiveXx;
        previousPushFailures = pushFailures;
        previousSseRejected = sseRejected;
        previousFrontendRuntimeErrors = frontendErrors;
    }

    private double counter(String name) {
        var counter = registry.find(name).counter();
        return counter == null ? 0.0 : counter.count();
    }

    private double gauge(String name) {
        var gauge = registry.find(name).gauge();
        return gauge == null ? 0.0 : gauge.value();
    }

    private double timerP95Seconds(String name) {
        Timer timer = registry.find(name).timer();
        if (timer == null) return 0.0;
        for (var value : timer.takeSnapshot().percentileValues()) {
            if (Math.abs(value.percentile() - 0.95) < 0.0001) {
                return value.value(TimeUnit.SECONDS);
            }
        }
        return 0.0;
    }

    private static double value(double raw) {
        return Double.isFinite(raw) ? raw : 0.0;
    }

    private static double round(double value) {
        if (!Double.isFinite(value)) return 0.0;
        return Math.round(value * 10.0) / 10.0;
    }

    private static long delta(long current, long previous) {
        return Math.max(0L, current - previous);
    }
}
