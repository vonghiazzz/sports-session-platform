package com.sportssession.platform.shared.observability;

import com.sportssession.platform.session.realtime.HostSessionRealtimeBroker;
import com.sportssession.platform.session.realtime.PlayerSessionRealtimeBroker;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.FunctionCounter;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.TimeUnit;
import java.util.function.LongSupplier;

@Component
public class SportsPlatformMetrics {
    private static final Logger log = LoggerFactory.getLogger(SportsPlatformMetrics.class);

    private final JdbcTemplate jdbc;
    private final Counter pushSuccess;
    private final Counter pushFailure;
    private final Counter turnCallCreated;
    private final Counter turnCallAcknowledged;
    private final Timer turnCallAckSeconds;

    public SportsPlatformMetrics(
            MeterRegistry registry,
            JdbcTemplate jdbc,
            PlayerSessionRealtimeBroker playerSse,
            HostSessionRealtimeBroker hostSse
    ) {
        this.jdbc = jdbc;
        this.pushSuccess = Counter.builder("sports.push.delivery.success")
                .description("Accepted Web Push deliveries")
                .register(registry);
        this.pushFailure = Counter.builder("sports.push.delivery.failure")
                .description("Rejected or failed Web Push deliveries")
                .register(registry);
        this.turnCallCreated = Counter.builder("sports.turn_call.created")
                .description("TurnCalls created")
                .register(registry);
        this.turnCallAcknowledged = Counter.builder("sports.turn_call.acknowledged")
                .description("TurnCalls acknowledged")
                .register(registry);
        this.turnCallAckSeconds = Timer.builder("sports.turn_call.ack_seconds")
                .description("Time from TurnCall creation to acknowledgement")
                .publishPercentiles(0.5, 0.95, 0.99)
                .register(registry);

        registerCountGauge(registry, "sports.sessions.active", "Active sessions", () -> count("""
                SELECT count(*) FROM sessions WHERE status = 'IN_PROGRESS'
                """));
        registerCountGauge(registry, "sports.participants.active", "Active participants", () -> count("""
                SELECT count(*)
                FROM session_participants sp
                JOIN sessions s ON s.id = sp.session_id
                WHERE s.status = 'IN_PROGRESS' AND sp.status <> 'LEFT'
                """));
        registerCountGauge(registry, "sports.matches.active", "Playing matches", () -> count("""
                SELECT count(*) FROM matches WHERE status = 'PLAYING'
                """));
        registerCountGauge(registry, "sports.match_plans.queued", "Queued match plans", () -> count("""
                SELECT count(*) FROM match_plans WHERE status = 'QUEUED'
                """));
        registerCountGauge(registry, "sports.push.subscriptions", "Stored push subscriptions", () -> count("""
                SELECT count(*) FROM sports_private.player_push_subscriptions
                """));
        registerCountGauge(registry, "sports.turn_call.overdue", "Unacknowledged expired TurnCalls", this::countOverdueTurnCalls);

        Gauge.builder("sports.sse.connected", playerSse, PlayerSessionRealtimeBroker::connectionCount)
                .tag("scope", "player")
                .description("Connected Player SSE clients")
                .register(registry);
        Gauge.builder("sports.sse.connected", hostSse, HostSessionRealtimeBroker::connectionCount)
                .tag("scope", "host")
                .description("Connected Host SSE clients")
                .register(registry);
        FunctionCounter.builder("sports.sse.connections", playerSse, PlayerSessionRealtimeBroker::acceptedConnectionCount)
                .tag("scope", "player")
                .description("Accepted Player SSE connections, including reconnects")
                .register(registry);
        FunctionCounter.builder("sports.sse.connections", hostSse, HostSessionRealtimeBroker::acceptedConnectionCount)
                .tag("scope", "host")
                .description("Accepted Host SSE connections, including reconnects")
                .register(registry);
        FunctionCounter.builder("sports.sse.rejected", playerSse, PlayerSessionRealtimeBroker::rejectedConnectionCount)
                .tag("scope", "player")
                .description("Rejected Player SSE connection attempts")
                .register(registry);
        FunctionCounter.builder("sports.sse.rejected", hostSse, HostSessionRealtimeBroker::rejectedConnectionCount)
                .tag("scope", "host")
                .description("Rejected Host SSE connection attempts")
                .register(registry);
    }

    public void recordPushSuccess() {
        pushSuccess.increment();
    }

    public void recordPushFailure() {
        pushFailure.increment();
    }

    public void recordTurnCallsCreated(int count) {
        if (count > 0) turnCallCreated.increment(count);
    }

    public void recordTurnCallAcknowledged(Instant createdAt, Instant acknowledgedAt) {
        turnCallAcknowledged.increment();
        Duration duration = Duration.between(createdAt, acknowledgedAt);
        if (!duration.isNegative()) {
            turnCallAckSeconds.record(duration.toMillis(), TimeUnit.MILLISECONDS);
        }
    }

    private void registerCountGauge(
            MeterRegistry registry,
            String name,
            String description,
            LongSupplier supplier
    ) {
        Gauge.builder(name, supplier, value -> safeValue(value))
                .description(description)
                .strongReference(true)
                .register(registry);
    }

    private double safeValue(LongSupplier supplier) {
        try {
            return supplier.getAsLong();
        } catch (DataAccessException exception) {
            log.warn("Observability gauge query failed: category={}", exception.getClass().getSimpleName());
            return Double.NaN;
        }
    }

    private long count(String sql) {
        Long value = jdbc.queryForObject(sql, Long.class);
        return value == null ? 0L : value;
    }

    private long countOverdueTurnCalls() {
        return count("""
                SELECT count(*)
                FROM sports_private.turn_calls tc
                JOIN matches m ON m.id = tc.match_id
                JOIN sessions s ON s.id = tc.session_id
                WHERE tc.acknowledged_at IS NULL
                  AND tc.arrived_at IS NULL
                  AND tc.cancelled_at IS NULL
                  AND tc.expires_at <= CURRENT_TIMESTAMP
                  AND m.status = 'PLAYING'
                  AND s.status = 'IN_PROGRESS'
                """);
    }
}
