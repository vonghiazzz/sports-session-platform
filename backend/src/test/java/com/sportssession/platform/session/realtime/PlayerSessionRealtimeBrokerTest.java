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

class PlayerSessionRealtimeBrokerTest {
    private static final Instant NOW = Instant.parse("2026-12-02T01:00:00Z");

    @Test
    void routesParticipantAndSessionInvalidationsWithoutCrossSessionLeakage() {
        List<CapturingEmitter> emitters = new ArrayList<>();
        PlayerSessionRealtimeBroker broker = new PlayerSessionRealtimeBroker(
                Clock.fixed(NOW, ZoneOffset.UTC),
                timeout -> {
                    CapturingEmitter emitter = new CapturingEmitter(timeout);
                    emitters.add(emitter);
                    return emitter;
                }
        );
        UUID sessionA = UUID.randomUUID();
        UUID sessionB = UUID.randomUUID();
        UUID participantA = UUID.randomUUID();
        UUID participantB = UUID.randomUUID();
        UUID participantC = UUID.randomUUID();

        broker.subscribe(sessionA, participantA);
        broker.subscribe(sessionA, participantB);
        broker.subscribe(sessionB, participantC);

        assertThat(emitters).extracting(CapturingEmitter::sendCount)
                .containsExactly(1, 1, 1);

        broker.publish(PlayerSessionSnapshotChanged.participants(
                sessionA,
                Set.of(participantA),
                PlayerSessionRealtimeReason.PARTICIPANT_UPDATED,
                NOW
        ));
        assertThat(emitters).extracting(CapturingEmitter::sendCount)
                .containsExactly(2, 1, 1);

        broker.publish(PlayerSessionSnapshotChanged.sessionWide(
                sessionA,
                PlayerSessionRealtimeReason.MATCH_PLAN_UPDATED,
                NOW.plusSeconds(1)
        ));
        assertThat(emitters).extracting(CapturingEmitter::sendCount)
                .containsExactly(3, 2, 1);

        broker.heartbeat();
        assertThat(emitters).extracting(CapturingEmitter::sendCount)
                .containsExactly(4, 3, 2);
        assertThat(broker.connectionCount()).isEqualTo(3);
    }

    @Test
    void fansOutSessionInvalidationToFiveHundredPlayerConnections() {
        List<CapturingEmitter> emitters = new ArrayList<>();
        PlayerSessionRealtimeBroker broker = new PlayerSessionRealtimeBroker(
                Clock.fixed(NOW, ZoneOffset.UTC),
                timeout -> {
                    CapturingEmitter emitter = new CapturingEmitter(timeout);
                    emitters.add(emitter);
                    return emitter;
                }
        );
        UUID sessionId = UUID.randomUUID();

        for (int index = 0; index < 500; index++) {
            broker.subscribe(sessionId, UUID.randomUUID());
        }
        assertThat(broker.connectionCount()).isEqualTo(500);
        assertThat(emitters).allSatisfy(emitter ->
                assertThat(emitter.sendCount()).isEqualTo(1)
        );

        broker.publish(PlayerSessionSnapshotChanged.sessionWide(
                sessionId,
                PlayerSessionRealtimeReason.MATCH_PLAN_UPDATED,
                NOW.plusSeconds(1)
        ));

        assertThat(emitters).allSatisfy(emitter ->
                assertThat(emitter.sendCount()).isEqualTo(2)
        );
    }

    @Test
    void capsConcurrentConnectionsPerParticipant() {
        PlayerSessionRealtimeBroker broker = new PlayerSessionRealtimeBroker(
                Clock.fixed(NOW, ZoneOffset.UTC),
                CapturingEmitter::new
        );
        UUID sessionId = UUID.randomUUID();
        UUID participantId = UUID.randomUUID();

        broker.subscribe(sessionId, participantId);
        broker.subscribe(sessionId, participantId);
        broker.subscribe(sessionId, participantId);

        assertThatThrownBy(() -> broker.subscribe(sessionId, participantId))
                .isInstanceOf(PlayerSessionRealtimeConnectionLimitException.class);
        assertThat(broker.connectionCount()).isEqualTo(3);
        assertThat(broker.acceptedConnectionCount()).isEqualTo(3);
        assertThat(broker.rejectedConnectionCount()).isEqualTo(1);
    }


    @Test
    void releasesPerParticipantAdmissionCountWhenConnectionCompletes() {
        List<CapturingEmitter> emitters = new ArrayList<>();
        PlayerSessionRealtimeBroker broker = new PlayerSessionRealtimeBroker(
                Clock.fixed(NOW, ZoneOffset.UTC),
                timeout -> {
                    CapturingEmitter emitter = new CapturingEmitter(timeout);
                    emitters.add(emitter);
                    return emitter;
                }
        );
        UUID sessionId = UUID.randomUUID();
        UUID participantId = UUID.randomUUID();

        broker.subscribe(sessionId, participantId);
        broker.subscribe(sessionId, participantId);
        broker.subscribe(sessionId, participantId);

        assertThatThrownBy(() -> broker.subscribe(sessionId, participantId))
                .isInstanceOf(PlayerSessionRealtimeConnectionLimitException.class);

        emitters.getFirst().triggerCompletion();

        broker.subscribe(sessionId, participantId);

        assertThat(broker.connectionCount()).isEqualTo(3);
        assertThat(broker.acceptedConnectionCount()).isEqualTo(4);
    }

    private static final class CapturingEmitter extends SseEmitter {
        private int sendCount;
        private Runnable completion;

        private CapturingEmitter(long timeout) {
            super(timeout);
        }

        @Override
        public void onCompletion(Runnable callback) {
            this.completion = callback;
            super.onCompletion(callback);
        }

        void triggerCompletion() {
            completion.run();
        }

        @Override
        public synchronized void send(SseEventBuilder builder) throws IOException {
            builder.build();
            sendCount++;
        }

        int sendCount() {
            return sendCount;
        }
    }
}
