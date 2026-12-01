package com.sportssession.platform.notification.push;

import com.sportssession.platform.notification.turncall.TurnCall;
import com.sportssession.platform.notification.turncall.TurnCallService;
import com.sportssession.platform.session.infrastructure.PlayerPushSubscriptionEntity;
import com.sportssession.platform.session.infrastructure.PlayerPushSubscriptionRepository;
import com.sportssession.platform.venue.infrastructure.CourtEntity;
import com.sportssession.platform.venue.infrastructure.CourtRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.util.List;

@Service
@ConditionalOnProperty(name = "app.web-push.enabled", havingValue = "true")
public class PlayerTurnPushDeliveryService {
    private static final Logger log = LoggerFactory.getLogger(PlayerTurnPushDeliveryService.class);
    static final int TTL_SECONDS = 30;

    private final PlayerPushSubscriptionRepository subscriptions;
    private final CourtRepository courts;
    private final WebPushGateway gateway;
    private final TurnCallService turnCalls;
    private final Clock clock;

    public PlayerTurnPushDeliveryService(
            PlayerPushSubscriptionRepository subscriptions,
            CourtRepository courts,
            WebPushGateway gateway, TurnCallService turnCalls, Clock clock
    ) {
        this.subscriptions = subscriptions;
        this.courts = courts;
        this.gateway = gateway;
        this.turnCalls = turnCalls;
        this.clock = clock;
    }

    // Worker thread. Repository calls finish their individual transactions before sending.
    public void deliver(TurnCall call) {
        if (remainingTtl(call) <= 0 || !turnCalls.isDeliverable(call.id())) {
            return;
        }
        List<PlayerPushSubscriptionEntity> targets =
                subscriptions.findAllByS...[truncated]