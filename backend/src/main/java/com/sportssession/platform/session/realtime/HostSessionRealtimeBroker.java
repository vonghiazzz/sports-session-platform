package com.sportssession.platform.session.realtime;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.LongFunction;

@Component
public class HostSessionRealtimeBroker {
    static final long EMITTER_TIMEOUT_MS = 30L * 60L * 1000L;
    static final int MAX_CONNECTIONS = 200;
    static final int MAX_CONNECTIONS_PER_SESSION = 5;

    private final ConcurrentMap<UUID, Subscription> subscriptions =
            new ConcurrentHashMap<>();
    private final AtomicLong eventSequence = new AtomicLong();
    private final AtomicLong acceptedConnections = new AtomicLong();
    private final AtomicLong rejectedConnections = new AtomicLong();
    private final Clock clock;
    private final LongFunction<SseEmitter> emitterFactory;

    @Autowired
    public HostSessionRealtimeBroker(Clock clock) {
        this(clock, SseEmitter::new);
    }

    HostSessionRealtimeBroker(Clock clock, LongFunction<SseEmitter> emitterFactory) {
        this.clock = clock;
        this.emitterFactory = emitterFactory;
    }

    public SseEmitter subscribe(UUID sessionId) {
        UUID id = UUID.randomUUID();
        SseEmitter emitter = emitterFactory.apply(EMITTER_TIMEOUT_MS);
        synchronized (subscriptions) {
            long sessionConnections = subscriptions.values().stream()
                    .filter(subscription -> subscription.sessionId().equals(sessionId))
                    .count();
            if (subscriptions.size() >= MAX_CONNECTIONS
                    || sessionConnections >= MAX_CONNECTIONS_PER_SESSION) {
                rejectedConnections.incrementAndGet();
                throw new HostSessionRealtimeConnectionLimitException();
            }
            subscriptions.put(id, new Subscription(id, sessionId, emitter));
        }
        Runnable cleanup = () -> subscriptions.remove(id);
        emitter.onCompletion(cleanup);
        emitter.onTimeout(() -> {
            cleanup.run();
            emitter.complete();
        });
        emitter.onError(error -> cleanup.run());
        try {
            emitter.send(SseEmitter.event()
                    .id(nextEventId())
                    .name("connected")
                    .reconnectTime(3_000L)
                    .data(new PlayerSessionRealtimeEventResponse(null, clock.instant())));
            acceptedConnections.incrementAndGet();
        } catch (IOException exception) {
            cleanup.run();
            emitter.completeWithError(exception);
        }
        return emitter;
    }

    public void publish(PlayerSessionSnapshotChanged event) {
        for (Subscription subscription : new ArrayList<>(subscriptions.values())) {
            if (!subscription.sessionId().equals(event.sessionId())) continue;
            try {
                subscription.emitter().send(SseEmitter.event()
                        .id(nextEventId())
                        .name("session-invalidated")
                        .data(new PlayerSessionRealtimeEventResponse(
                                event.reason(), event.occurredAt())));
            } catch (IOException exception) {
                subscriptions.remove(subscription.id());
                subscription.emitter().completeWithError(exception);
            }
        }
    }

    @Scheduled(fixedDelayString = "${app.host-sse.heartbeat-ms:20000}")
    public void heartbeat() {
        Instant now = clock.instant();
        for (Subscription subscription : new ArrayList<>(subscriptions.values())) {
            try {
                subscription.emitter().send(SseEmitter.event()
                        .id(nextEventId())
                        .name("heartbeat")
                        .data(now));
            } catch (IOException exception) {
                subscriptions.remove(subscription.id());
                subscription.emitter().completeWithError(exception);
            }
        }
    }

    public int connectionCount() {
        return subscriptions.size();
    }

    private String nextEventId() {
        return Long.toString(eventSequence.incrementAndGet());
    }

    public long acceptedConnectionCount() {
        return acceptedConnections.get();
    }

    public long rejectedConnectionCount() {
        return rejectedConnections.get();
    }

    private record Subscription(UUID id, UUID sessionId, SseEmitter emitter) {}
}
