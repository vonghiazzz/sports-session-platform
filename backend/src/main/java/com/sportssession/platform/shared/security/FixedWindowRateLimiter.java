package com.sportssession.platform.shared.security;

import java.time.Clock;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;

final class FixedWindowRateLimiter {
    private static final long WINDOW_SECONDS = 60L;

    private final Clock clock;
    private final int maxKeys;
    private final Map<String, WindowCounter> counters = new HashMap<>();
    private long lastCleanupWindow = Long.MIN_VALUE;

    FixedWindowRateLimiter(Clock clock, int maxKeys) {
        if (maxKeys < 1) {
            throw new IllegalArgumentException("maxKeys must be positive");
        }
        this.clock = clock;
        this.maxKeys = maxKeys;
    }

    synchronized Decision tryAcquire(String key, int limit) {
        if (limit < 1) {
            throw new IllegalArgumentException("limit must be positive");
        }
        long epochSecond = clock.instant().getEpochSecond();
        long window = Math.floorDiv(epochSecond, WINDOW_SECONDS);
        cleanup(window);

        WindowCounter counter = counters.get(key);
        if (counter == null || counter.window() != window) {
            if (counter == null && counters.size() >= maxKeys) {
                return Decision.rejected(retryAfterSeconds(epochSecond), true);
            }
            counters.put(key, new WindowCounter(window, 1));
            return Decision.allowed(limit - 1);
        }
        if (counter.count() >= limit) {
            return Decision.rejected(retryAfterSeconds(epochSecond), false);
        }
        int nextCount = counter.count() + 1;
        counters.put(key, new WindowCounter(window, nextCount));
        return Decision.allowed(limit - nextCount);
    }

    private void cleanup(long currentWindow) {
        if (lastCleanupWindow == currentWindow) return;
        Iterator<Map.Entry<String, WindowCounter>> iterator = counters.entrySet().iterator();
        while (iterator.hasNext()) {
            if (iterator.next().getValue().window() < currentWindow) iterator.remove();
        }
        lastCleanupWindow = currentWindow;
    }

    private static int retryAfterSeconds(long epochSecond) {
        return Math.toIntExact(WINDOW_SECONDS - Math.floorMod(epochSecond, WINDOW_SECONDS));
    }

    private record WindowCounter(long window, int count) {}

    record Decision(boolean allowed, int remaining, int retryAfterSeconds, boolean capacityRejected) {
        static Decision allowed(int remaining) {
            return new Decision(true, Math.max(0, remaining), 0, false);
        }
        static Decision rejected(int retryAfterSeconds, boolean capacityRejected) {
            return new Decision(false, 0, retryAfterSeconds, capacityRejected);
        }
    }
}
