package com.sportssession.platform.shared.observability;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class PlatformAlertEvaluatorTest {
    private static final PlatformAlertEvaluator.Thresholds THRESHOLDS =
            new PlatformAlertEvaluator.Thresholds(20, 0.05, 1500, 3, 5);

    @Test
    void returnsNoAlertForHealthyWindow() {
        assertThat(PlatformAlertEvaluator.evaluate(
                new PlatformAlertEvaluator.Input(100, 1, 450, 0, 0, 0, 0, 0),
                THRESHOLDS
        )).isEmpty();
    }

    @Test
    void flagsEveryOperationalFailureCategory() {
        assertThat(PlatformAlertEvaluator.evaluate(
                new PlatformAlertEvaluator.Input(100, 5, 1600, 1, 3, 1, 2, 5),
                THRESHOLDS
        )).containsExactly(
                "HTTP_5XX_RATE",
                "HTTP_P95_LATENCY",
                "DB_POOL_PENDING",
                "PUSH_FAILURE_SPIKE",
                "SSE_CONNECTION_REJECTED",
                "TURN_CALL_OVERDUE",
                "FRONTEND_RUNTIME_ERROR_SPIKE"
        );
    }
}
