package com.sportssession.platform.notification.push;

import com.sportssession.platform.match.application.MatchStarted;
import com.sportssession.platform.session.infrastructure.PlayerPushSubscriptionEntity;
import com.sportssession.platform.session.infrastructure.PlayerPushSubscriptionRepository;
import com.sportssession.platform.session.infrastructure.SessionParticipantEntity;
import com.sportssession.platform.session.infrastructure.SessionParticipantRepository;
import com.sportssession.platform.venue.infrastructure.CourtEntity;
import com.sportssession.platform.venue.infrastructure.CourtRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.core.task.TaskExecutor;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.RejectedExecutionException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(OutputCaptureExtension.class)
class PlayerTurnPushDeliveryServiceTest {
    private static final Instant NOW = Instant.parse("2026-11-28T10:00:00Z");
    private final PlayerPushSubscriptionRepository subscriptions = mock(PlayerPushSubscriptionRepository.class);
    private final SessionParticipantRepository participants = mock(SessionParticipantRepository.class);
    private final CourtRepository courts = mock(CourtRepository.class);
    private final WebPushGateway gateway = mock(WebPushGateway.class);
    private final PlayerTurnPushDeliveryService service = new PlayerTurnPushDeliveryService(
            subscriptions, participants, courts, gateway, Clock.fixed(NOW, ZoneOffset.UTC)
    );
    private final MatchStarted event = new MatchStarted(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
            List.of(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID()), NOW);

    @Test
    void sendsToFourParticipantsWithExactPayloadAndTtl() throws Exception {
        var players = event.participantIds().stream().map(this::participant).toList();
        var devices = event.participantIds().stream().map(id -> device(id.toString(), id)).toList();
        when(participants.findAllBySessionIdAndIdIn(event.sessionId(), event.participantIds())).thenReturn(players);
        when(subscriptions.findAllBySessionParticipantIdIn(event.participantIds())).thenReturn(devices);
        CourtEntity court = mock(CourtEntity.class);
        when(court.getName()).thenReturn("Sân 2");
        when(courts.findById(event.courtId())).thenReturn(Optional.of(court));
        when(gateway.send(any(), any(), anyInt())).thenReturn(201);

        service.deliver(event);

        for (int i = 0; i < devices.size(); i++) {
            var device = devices.get(i);
            var expected = new PlayerTurnMessage("PLAYER_TURN", event.matchId(), "Tới lượt bạn!",
                    "Vui lòng vào Sân 2.", "Sân 2", "/player-session/" + players.get(i).getPersonalAccessToken());
            verify(gateway).send(target(device), expected, 90);
        }
        verify(participants).findAllBySessionIdAndIdIn(event.sessionId(), event.participantIds());
        verifyNoMoreInteractions(gateway);
    }

    @Test
    void skipsUnresolvedBindingsAndIsolatesTokensAcrossPlayersAndDevices(CapturedOutput output) throws Exception {
        var playerA = participant(event.participantIds().get(0));
        var playerB = participant(event.participantIds().get(1));
        var phone = device("phone", playerA.getId());
        var laptop = device("laptop", playerA.getId());
        var other = device("other-participant", playerB.getId());
        var missing = device("missing-participant", event.participantIds().get(2));
        var unrelated = device("outside-match", UUID.randomUUID());
        when(participants.findAllBySessionIdAndIdIn(event.sessionId(), event.participantIds()))
                .thenReturn(List.of(playerB, playerA));
        when(subscriptions.findAllBySessionParticipantIdIn(event.participantIds()))
                .thenReturn(List.of(phone, missing, other, unrelated, laptop));
        var messageA = PlayerTurnMessage.forMatch(event.matchId(), null, playerA.getPersonalAccessToken());
        var messageB = PlayerTurnMessage.forMatch(event.matchId(), null, playerB.getPersonalAccessToken());
        when(gateway.send(any(), any(), anyInt())).thenReturn(201);
        when(gateway.send(target(phone), messageA, 90))
                .thenThrow(new IllegalArgumentException("Simulated provider error with " + messageA.url()));

        service.deliver(event);

        verify(gateway).send(target(phone), messageA, 90);
        verify(gateway).send(target(laptop), messageA, 90);
        verify(gateway).send(target(other), messageB, 90);
        verifyNoMoreInteractions(gateway);
        assertThat(output.getAll()).contains("category=IllegalArgumentException")
                .doesNotContain("/player-session/", playerA.getPersonalAccessToken().toString(),
                        playerB.getPersonalAccessToken().toString());
        verify(subscriptions).findAllBySessionParticipantIdIn(event.participantIds());
        verifyNoMoreInteractions(subscriptions);
    }

    @ParameterizedTest
    @ValueSource(ints = {404, 410, 503})
    void permanentOnlyRemovesExactUnchangedSubscription(int status) throws Exception {
        var player = participant(event.participantIds().getFirst());
        var failed = device("failed", player.getId());
        var healthy = device("healthy", player.getId());
        when(participants.findAllBySessionIdAndIdIn(event.sessionId(), event.participantIds()))
                .thenReturn(List.of(player));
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

        verifyNoInteractions(gateway, courts, participants);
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

    private SessionParticipantEntity participant(UUID id) {
        SessionParticipantEntity participant = mock(SessionParticipantEntity.class);
        when(participant.getId()).thenReturn(id);
        when(participant.getPersonalAccessToken()).thenReturn(UUID.randomUUID());
        return participant;
    }

    private PlayerPushSubscriptionEntity device(String suffix, UUID participantId) {
        PlayerPushSubscriptionEntity entity = mock(PlayerPushSubscriptionEntity.class);
        when(entity.getSessionParticipantId()).thenReturn(participantId);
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
