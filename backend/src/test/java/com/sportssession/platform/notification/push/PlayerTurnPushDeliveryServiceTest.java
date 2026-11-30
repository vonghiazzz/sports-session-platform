package com.sportssession.platform.notification.push;

import com.sportssession.platform.notification.turncall.TurnCall;
import com.sportssession.platform.notification.turncall.TurnCallService;
import com.sportssession.platform.session.infrastructure.PlayerPushSubscriptionEntity;
import com.sportssession.platform.session.infrastructure.PlayerPushSubscriptionRepository;
import com.sportssession.platform.session.infrastructure.SessionParticipantEntity;
import com.sportssession.platform.session.infrastructure.SessionParticipantRepository;
import com.sportssession.platform.venue.infrastructure.CourtRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

class PlayerTurnPushDeliveryServiceTest {
    private static final Instant NOW = Instant.parse("2026-11-28T10:00:00Z");
    private final PlayerPushSubscriptionRepository subscriptions = mock(PlayerPushSubscriptionRepository.class);
    private final SessionParticipantRepository participants = mock(SessionParticipantRepository.class);
    private final CourtRepository courts = mock(CourtRepository.class);
    private final WebPushGateway gateway = mock(WebPushGateway.class);
    private final TurnCallService turnCalls = mock(TurnCallService.class);
    private final PlayerTurnPushDeliveryService service = new PlayerTurnPushDeliveryService(
            subscriptions, participants, courts, gateway, turnCalls, Clock.fixed(NOW, ZoneOffset.UTC));
    private final UUID participantId = UUID.randomUUID();
    private final UUID token = UUID.randomUUID();
    private final TurnCall call = call(NOW.plusSeconds(30));

    PlayerTurnPushDeliveryServiceTest() {
        when(turnCalls.isDeliverable(any())).thenReturn(true);
    }

    @Test
    void sendsOnlyToTheCalledParticipantsDevicesWithExactRouteAndBoundedTtl() throws Exception {
        SessionParticipantEntity participant = participant();
        PlayerPushSubscriptionEntity phone = device("phone");
        PlayerPushSubscriptionEntity laptop = device("laptop");
        when(participants.findAllBySessionIdAndIdIn(call.sessionId(), List.of(participantId)))
                .thenReturn(List.of(participant));
        when(subscriptions.findAllBySessionParticipantIdIn(List.of(participantId)))
                .thenReturn(List.of(phone, laptop));
        when(gateway.send(any(), any(), eq(30))).thenReturn(201);

        service.deliver(call);

        PlayerTurnMessage expected = new PlayerTurnMessage("PLAYER_TURN", call.matchId(), "Tới lượt bạn!",
                "Vui lòng vào Sân 2 — hãy xác nhận đã thấy.", "Sân 2", "/player-session/" + token);
        verify(gateway).send(target(phone), expected, 30);
        verify(gateway).send(target(laptop), expected, 30);
        verify(subscriptions).findAllBySessionParticipantIdIn(List.of(participantId));
        verifyNoMoreInteractions(gateway, subscriptions);
    }

    @ParameterizedTest
    @ValueSource(ints = {404, 410, 503})
    void deadEndpointsAreRemovedButTemporaryFailuresAreNotRetried(int status) throws Exception {
        SessionParticipantEntity participant = participant();
        PlayerPushSubscriptionEntity failed = device("failed");
        when(participants.findAllBySessionIdAndIdIn(call.sessionId(), List.of(participantId)))
                .thenReturn(List.of(participant));
        when(subscriptions.findAllBySessionParticipantIdIn(List.of(participantId)))
                .thenReturn(List.of(failed));
        when(gateway.send(any(), any(), eq(30))).thenReturn(status);

        service.deliver(call);

        verify(gateway).send(any(), any(), eq(30));
        if (status == 404 || status == 410) {
            verify(subscriptions).deleteIfUnchanged(failed.getId(), failed.getUpdatedAt());
        }
        verifyNoMoreInteractions(gateway);
    }

    @Test
    void expiredCallDoesNotResolveRecipientsOrSend() {
        service.deliver(call(NOW));
        verifyNoInteractions(subscriptions, participants, courts, gateway);
    }

    @Test
    void acknowledgementOrArrivalObservedAfterClaimSuppressesQueuedDelivery() {
        when(turnCalls.isDeliverable(call.id())).thenReturn(false);

        service.deliver(call);

        verifyNoInteractions(subscriptions, participants, courts, gateway);
    }

    private TurnCall call(Instant expiresAt) {
        return new TurnCall(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), participantId,
                UUID.randomUUID(), UUID.randomUUID(), "Sân 2", "Player A", NOW, null, null,
                expiresAt, NOW, 0, null, null, NOW);
    }

    private SessionParticipantEntity participant() {
        SessionParticipantEntity participant = mock(SessionParticipantEntity.class);
        when(participant.getId()).thenReturn(participantId);
        when(participant.getPersonalAccessToken()).thenReturn(token);
        return participant;
    }

    private PlayerPushSubscriptionEntity device(String suffix) {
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
