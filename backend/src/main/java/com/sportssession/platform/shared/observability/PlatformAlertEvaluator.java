package com.sportssession.platform.shared.observability;

import java.util.ArrayList;
import java.util.List;

public final class PlatformAlertEvaluator {
    private PlatformAlertEvaluator() {
    }

    public static List<String> evaluate(Input input, Thresholds thresholds) {
        List<String> reasons = new ArrayList<>();
        if (input.intervalRequests() >= thresholds.minimumRequestSample()) {
            double rate = input.intervalRequests() == 0
                    ? 0.0
                    : (double) input.interval5xx() / input.intervalRequests();
            if (rate >= thresholds.max5xxRate()) {
                reasons.add("HTTP_5XX_RATE");
            }
            if (input.httpP95Ms() >= thresholds.maxP95Ms()) {
                reasons.add("HTTP_P95_LATENCY");
            }
        }
        if (input.dbPending() > 0) reasons.add("DB_POOL_PENDING");
        if (input.intervalPushFailures() >= thresholds.maxPushFailures()) {
            reasons.add("PUSH_FAILURE_SPIKE");
        }
        if (input.intervalSseRejected() > 0) reasons.add("SSE_CONNECTION_REJECTED");
        if (input.turnCallOverdue() > 0) reasons.add("TURN_CALL_OVERDUE");
        if (input.intervalFrontendRuntimeErrors() >= thresholds.maxFrontendRuntimeErrors()) {
            reasons.add("FRONTEND_RUNTIME_ERROR_SPIKE");
        }
        return List.copyOf(reasons);
    }

    public record Input(
            long intervalRequests,
            long interval5xx,
            double httpP95Ms,
            double dbPending,
            long intervalPushFailures,
            long intervalSseRejected,
            double turnCallOverdue,
            long intervalFrontendRuntimeErrors
    ) {
    }

    public record Thresholds(
            int minimumRequestSample,
            double max5xxRate,
            double maxP95Ms,
            long maxPushFailures,
            long maxFrontendRuntimeErrors
    ) {
    }
}
