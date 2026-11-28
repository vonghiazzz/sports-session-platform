package com.sportssession.platform.notification.push;

import com.sportssession.platform.match.application.MatchStarted;
import com.sportssession.platform.session.infrastructure.PlayerPushSubscriptionEntity;
import com.sportssession.platform.session.infrastructure.PlayerPushSubscriptionRepository;
import com.sportssession.platform.venue.infrastructure.CourtEntity;
import com.sportssession.platform.venue.infrastructure.CourtRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.core.task.TaskExecutor;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.RejectedExecutionException;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

class PlayerTurnPushDeliveryServiceTest {
    private static final Instant NOW = Instant.parse("2026-11-28T10:00:00Z");
    private final PlayerPushSubscriptionRepository subscriptions = mock(PlayerPushSubscriptionRepository.class);
    private final CourtRepository courts = mock(CourtRepository.class);
    private final WebPushGateway gateway = mock(WebPushGateway.class);
    private final PlayerTurnPushDeliveryService service = new PlayerTurnPushDeliveryService(
            subscriptions, courts, gateway, Clock.fixed(NOW, ZoneOffset.UTC)
    );
    private final MatchStarted event = new MatchStarted(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
            List.of(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID()), NOW);

    @Test
    void sendsToFourParticipantsWithExactPayloadAndTtl() throws Exception {
        var devices = event.participantIds().stream().map(id -> device(id.toString())).toList();
        when(subscriptions.findAllBySessionParticipantIdIn(event.participantIds())).thenReturn(devices);
        CourtEntity court = mock(CourtEntity.class);
        when(court.getName()).thenReturn("Sân 2");
        when(courts.findById(event.courtId())).thenReturn(Optional.of(court));
        when(gateway.send(any(), any(), anyInt())).thenReturn(201);

        service.deliver(event);

        var expected = new PlayerTurnMessage("PLAYER_TURN", event.matchId(), "Tới lượt bạn!",
                "Vui lòng vào Sân 2.", "Sân 2");
        for (var device : devices) {
            verify(gateway).send(target(device), expected, 90);
        }
        verifyNoMoreInteractions(gateway);
    }

    @Test
    void skipsMissingParticipantsAndSendsToBothDevicesOfOneParticipant() throws Exception {
        var phone = device("phone");
        var laptop = device("laptop");
        var other = device("other-participant");
        when(subscriptions.findAllBySessionParticipantIdIn(event.participantIds()))
                .thenReturn(List.of(phone, laptop, other));
        when(gateway.send(any(), any(), anyInt())).thenReturn(201);
        when(gateway.send(eq(target(phone)), any(), anyInt()))
                .thenThrow(new IllegalArgumentException("Malformed subscription"));

        service.deliver(event);

        verify(gateway).send(eq(target(laptop)), any(), eq(90));
        verify(gateway).send(eq(target(other)), any(), eq(90));
        verify(gateway, times(3)).send(any(), any(), anyInt());
        verify(subscriptions).findAllBySessionParticipantIdIn(event.participantIds());
        verifyNoMoreInteractions(subscriptions);
    }

    @ParameterizedTest
    @ValueSource(ints = {404, 410, 503})
    void permanentOnlyRemovesExactUnchangedSubscription(int status) throws Exception {
        var failed = device("failed");
        var healthy = device("healthy");
        when(subscriptions.findAllBySessionParticipantIdIn(event.participantIds()))
                .thenReturn(List.of(failed, healthy));
        when(gateway.send(eq(target(failed)), any(), anyInt())).thenReturn(status);
        when(gateway.send(eq(target(healthy)), any(), anyInt())).thenReturn(201);

        service.deliver(event);

        verify(subscriptions).findAllBySessionParticipantIdIn(event.participantIds());
        if (status != 503) {
            verify(subscriptions).deleteIfUnchanged(failed.getId(), NOW);
        }
        verify(gateway).send(eq(target(healthy)), any(), eq(90));
        verifyNoMoreInteractions(subscriptions);
    }

    @Test
    void noDevicesAndExpiredStartsMakeNoGatewayCalls() {
        service.deliver(event);
        verify(subscriptions).findAllBySessionParticipantIdIn(event.participantIds());
        service.deliver(new MatchStarted(event.matchId(), event.sessionId(), event.courtId(),
                event.participantIds(), NOW.minusSeconds(90)));

        verifyNoInteractions(gateway, courts);
        verifyNoMoreInteractions(subscriptions);
    }

    @Test
    void executorRejectionIsContained() {
        TaskExecutor executor = mock(TaskExecutor.class);
        doThrow(new RejectedExecutionException()).when(executor).execute(any(Runnable.class));
        var listener = new PlayerTurnPushListener(executor, service);

        assertThatCode(() -> listener.onMatchStarted(event)).doesNotThrowAnyException();
        verifyNoInteractions(subscriptions, gateway);
    }

    private PlayerPushSubscriptionEntity device(String suffix) {
        PlayerPushSubscriptionEntity entity = mock(PlayerPushSubscriptionEntity.class);
        when(entity.getId()).thenReturn(UUID.randomUUID());
        when(entity.getUpdatedAt()).thenReturn(NOW);
        when(entity.getEndpoint()).thenReturn("https://fcm.googleapis.com/wp/" + suffix);
        when(entity.getP256dh()).thenReturn("key");
        when(entity.getAuth()).thenReturn("auth");
        return entity;
    }

    private WebPushGateway.PushTarget target(PlayerPushSubscriptionEntity entity) {
        return new WebPushGateway.PushTarget(entity.getEndpoint(), entity.getP256dh(), entity.getAuth());
    }
}
