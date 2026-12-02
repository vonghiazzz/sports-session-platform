package com.sportssession.platform.session.realtime;

import org.junit.jupiter.api.Test;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class HostSessionRealtimeBrokerTest {
    private static final Clock CLOCK = Clock.fixed(
            Instant.parse("2026-12-02T03:00:00Z"), ZoneOffset.UTC
    );

    @Test
    void supportsConfiguredCapacityAcrossSessions() {
        List<RecordingEmitter> emitters = new ArrayList<>();
        HostSessionRealtimeBroker broker = new HostSessionRealtimeBroker(
                CLOCK,
                timeout -> {
                    RecordingEmitter emitter = new RecordingEmitter(timeout);
                    emitters.add(emitter);
                    return emitter;
                }
        );

        for (int session = 0; session < 40; session++) {
            UUID sessionId = UUID.randomUUID();
            for (int connection = 0; connection < 5; connection++) {
                broker.subscribe(sessionId);
            }
        }

        assertThat(broker.connectionCount()).isEqualTo(200);
        assertThat(emitters).hasSize(200);
    }

    @Test
    void rejectsSixthConnectionForOneSession() {
        HostSessionRealtimeBroker broker = new HostSessionRealtimeBroker(
                CLOCK,
                RecordingEmitter::new
        );
        UUID sessionId = UUID.randomUUID();
        for (int connection = 0; connection < 5; connection++) {
            broker.subscribe(sessionId);
        }

        assertThatThrownBy(() -> broker.subscribe(sessionId))
                .isInstanceOf(HostSessionRealtimeConnectionLimitException.class);
        assertThat(broker.acceptedConnectionCount()).isEqualTo(5);
        assertThat(broker.rejectedConnectionCount()).isEqualTo(1);
    }

    @Test
    void broadcastsOnlyToMatchingSession() {
        List<RecordingEmitter> emitters = new ArrayList<>();
        HostSessionRealtimeBroker broker = new HostSessionRealtimeBroker(
                CLOCK,
                timeout -> {
                    RecordingEmitter emitter = new RecordingEmitter(timeout);
                    emitters.add(emitter);
                    return emitter;
                }
        );
        UUID targetSession = UUID.randomUUID();
        broker.subscribe(targetSession);
        broker.subscribe(UUID.randomUUID());
        int targetBefore = emitters.get(0).events.size();
        int otherBefore = emitters.get(1).events.size();

        broker.publish(PlayerSessionSnapshotChanged.participants(
                targetSession,
                Set.of(UUID.randomUUID()),
                PlayerSessionRealtimeReason.MATCH_STARTED,
                CLOCK.instant()
        ));

        assertThat(emitters.get(0).events).hasSize(targetBefore + 1);
        assertThat(emitters.get(1).events).hasSize(otherBefore);
    }

    private static final class RecordingEmitter extends SseEmitter {
        private final List<SseEventBuilder> events = new ArrayList<>();

        private RecordingEmitter(long timeout) {
            super(timeout);
        }

        @Override
        public synchronized void send(SseEventBuilder builder) throws IOException {
            events.add(builder);
        }
    }
}
