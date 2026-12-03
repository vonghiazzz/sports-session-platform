package com.sportssession.platform.session.realtime;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.LongFunction;

@Component
public class PlayerSessionRealtimeBroker {
    static final long EMITTER_TIMEOUT_MS = 30L * 60L * 1000L;
    static final int MAX_CONNECTIONS = 1_000;
    static final int MAX_CONNECTIONS_PER_PARTICIPANT = 3;

    private final ConcurrentMap<UUID, Subscription> subscriptions =
            new ConcurrentHashMap<>();
    // Guarded by synchronized (subscriptions), together with admission/removal.
    // Keeping this count avoids scanning every existing subscription on each
    // new SSE connection.
    private final Map<UUID, Integer> participantConnectionCounts =
            new HashMap<>();
    private final AtomicLong eventSequence = new AtomicLong();
    private final AtomicLong acceptedConnections = new AtomicLong();
    private final AtomicLong rejectedConnections = new AtomicLong();
    private final Clock clock;
    private final LongFunction<SseEmitter> emitterFactory;

    @Autowired
    public PlayerSessionRealtimeBroker(Clock clock) {
        this(clock, SseEmitter::new);
    }

    PlayerSessionRealtimeBroker(
            Clock clock,
            LongFunction<SseEmitter> emitterFactory
    ) {
        this.clock = clock;
        this.emitterFactory = emitterFactory;
    }

    public SseEmitter subscribe(UUID sessionId, UUID participantId) {
        UUID subscriptionId = UUID.randomUUID();
        SseEmitter emitter = emitterFactory.apply(EMITTER_TIMEOUT_MS);

        synchronized (subscriptions) {
            int participantConnections =
                    participantConnectionCounts.getOrDefault(participantId, 0);
            if (subscriptions.size() >= MAX_CONNECTIONS
                    || participantConnections >= MAX_CONNECTIONS_PER_PARTICIPANT) {
                rejectedConnections.incrementAndGet();
                throw new PlayerSessionRealtimeConnectionLimitException();
            }
            subscriptions.put(
                    subscriptionId,
                    new Subscription(
                            subscriptionId,
                            sessionId,
                            participantId,
                            emitter
                    )
            );
            participantConnectionCounts.put(
                    participantId,
                    participantConnections + 1
            );
        }

        Runnable cleanup = () -> removeSubscription(subscriptionId, participantId);
        emitter.onCompletion(cleanup);
        emitter.onTimeout(() -> {
            cleanup.run();
            emitter.complete();
        });
        emitter.onError(error -> cleanup.run());

        try {
            emitter.send(
                    SseEmitter.event()
                            .id(nextEventId())
                            .name("connected")
                            .reconnectTime(3_000L)
                            .data(new PlayerSessionRealtimeEventResponse(
                                    null,
                                    clock.instant()
                            ))
            );
            acceptedConnections.incrementAndGet();
        } catch (IOException exception) {
            cleanup.run();
            emitter.completeWithError(exception);
        }
        return emitter;
    }

    public void publish(PlayerSessionSnapshotChanged event) {
        Collection<Subscription> candidates = new ArrayList<>(
                subscriptions.values()
        );
        for (Subscription subscription : candidates) {
            if (!subscription.sessionId().equals(event.sessionId())) {
                continue;
            }
            if (!event.sessionWide()
                    && !event.participantIds().contains(
                    subscription.participantId()
            )) {
                continue;
            }
            sendInvalidation(subscription, event);
        }
    }

    @Scheduled(fixedDelayString = "${app.player-sse.heartbeat-ms:20000}")
    public void heartbeat() {
        Instant now = clock.instant();
        for (Subscription subscription : new ArrayList<>(subscriptions.values())) {
            try {
                subscription.emitter().send(
                        SseEmitter.event()
                                .id(nextEventId())
                                .name("heartbeat")
                                .data(now)
                );
            } catch (IOException exception) {
                removeFailed(subscription, exception);
            }
        }
    }

    public int connectionCount() {
        return subscriptions.size();
    }

    private void removeSubscription(UUID subscriptionId, UUID participantId) {
        synchronized (subscriptions) {
            if (subscriptions.remove(subscriptionId) == null) {
                return;
            }
            int remaining = participantConnectionCounts.getOrDefault(
                    participantId,
                    0
            ) - 1;
            if (remaining <= 0) {
                participantConnectionCounts.remove(participantId);
            } else {
                participantConnectionCounts.put(participantId, remaining);
            }
        }
    }

    private void sendInvalidation(
            Subscription subscription,
            PlayerSessionSnapshotChanged event
    ) {
        try {
            subscription.emitter().send(
                    SseEmitter.event()
                            .id(nextEventId())
                            .name("snapshot-invalidated")
                            .data(new PlayerSessionRealtimeEventResponse(
                                    event.reason(),
                                    event.occurredAt()
                            ))
            );
        } catch (IOException exception) {
            removeFailed(subscription, exception);
        }
    }

    private void removeFailed(
            Subscription subscription,
            IOException exception
    ) {
        removeSubscription(subscription.id(), subscription.participantId());
        subscription.emitter().completeWithError(exception);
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

    private record Subscription(
            UUID id,
            UUID sessionId,
            UUID participantId,
            SseEmitter emitter
    ) {
    }
}
