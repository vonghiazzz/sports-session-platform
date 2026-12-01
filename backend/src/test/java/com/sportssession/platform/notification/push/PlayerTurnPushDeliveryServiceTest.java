package com.sportssession.platform.notification.push;

import com.sportssession.platform.notification.turncall.TurnCall;
import com.sportssession.platform.notification.turncall.TurnCallService;
import com.sportssession.platform.session.infrastructure.PlayerPushSubscriptionEntity;
import com.sportssession.platform.session.infrastructure.PlayerPushSubscriptionRepository;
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
    private final CourtRepository courts = mock(CourtRepository.class);
    private final WebPushGateway gateway = mock(WebPushGateway.class);
    private final TurnCallService turnCalls = mock(TurnCallService.class);
    private final PlayerTurnPushDeliveryService service = new PlayerTurnPushDeliveryService(
            subscriptions, courts, gateway, turnCalls, Clock.fixed(NOW, ZoneOffset.UTC));
    private final UUID participantId = UUID.randomUUID();
    private final TurnCall call = call(NOW.plusSeconds(30));

    PlayerTurnPushDeliveryServiceTest() {
        when(turnCalls.isDeliverable(any())).thenReturn(true);
    }

    @Test
    void sendsOnlyToTheCalledParticipantsDevicesWithoutCredentialAndWithBounded...[truncated]