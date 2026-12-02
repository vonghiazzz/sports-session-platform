package com.sportssession.platform.shared.security;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class FixedWindowRateLimiterTest {

    @Test
    void releasesExpiredCapacityAtTheNextWindow() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-02T12:00:10Z"));
        FixedWindowRateLimiter limiter = new FixedWindowRateLimiter(clock, 1);

        assertTrue(limiter.tryAcquire("first", 10).allowed());

        FixedWindowRateLimiter.Decision capacityRejected =
                limiter.tryAcquire("second", 10);
        assertFalse(capacityRejected.allowed());
        assertTrue(capacityRejected.capacityRejected());

        clock.set(Instant.parse("2026-12-02T12:01:00Z"));

        assertTrue(limiter.tryAcquire("second", 10).allowed());
    }

    @Test
    void doesNotOversubscribeUnderConcurrentAcquisition() throws Exception {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-02T12:00:10Z"));
        FixedWindowRateLimiter limiter = new FixedWindowRateLimiter(clock, 10);
        ExecutorService executor = Executors.newFixedThreadPool(12);
        try {
            List<Callable<Boolean>> tasks = new ArrayList<>();
            for (int index = 0; index < 100; index++) {
                tasks.add(() -> limiter.tryAcquire("shared", 50).allowed());
            }

            long allowed = executor.invokeAll(tasks).stream()
                    .filter(future -> {
                        try {
                            return future.get();
                        } catch (Exception exception) {
                            throw new RuntimeException(exception);
                        }
                    })
                    .count();

            assertTrue(allowed == 50);
        } finally {
            executor.shutdownNow();
        }
    }

    private static final class MutableClock extends Clock {
        private Instant instant;

        private MutableClock(Instant instant) {
            this.instant = instant;
        }

        void set(Instant instant) {
            this.instant = instant;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return instant;
        }
    }
}
