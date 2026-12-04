package com.sportssession.platform.notification.push;

import com.sportssession.platform.notification.turncall.TurnCall;
import com.sportssession.platform.notification.turncall.TurnCallService;
import com.sportssession.platform.session.infrastructure.PlayerPushSubscriptionEntity;
import com.sportssession.platform.shared.observability.SportsPlatformMetrics;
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
    private final SportsPlatformMetrics metrics;

    public PlayerTurnPushDeliveryService(
            PlayerPushSubscriptionRepository subscriptions,
            CourtRepository courts,
            WebPushGateway gateway,
            TurnCallService turnCalls,
            Clock clock,
            SportsPlatformMetrics metrics
    ) {
        this.subscriptions = subscriptions;
        this.courts = courts;
        this.gateway = gateway;
        this.turnCalls = turnCalls;
        this.clock = clock;
        this.metrics = metrics;
    }

    // Worker thread. Repository calls finish their individual transactions before sending.
    public void deliver(TurnCall call) { deliverWithOutcome(call); }

    public String deliverWithOutcome(TurnCall call) {
        if (remainingTtl(call) <= 0 || !deliverable(call)) {
            return "SUPPRESSED_OR_EXPIRED";
        }
        List<PlayerPushSubscriptionEntity> targets =
                subscriptions.findAllBySessionParticipantIdIn(List.of(call.sessionParticipantId()));
        if (targets.isEmpty()) {
            return "NO_SUBSCRIPTIONS";
        }
        String courtName = call.courtName() != null
                ? call.courtName()
                : courts.findById(call.courtId()).map(CourtEntity::getName).orElse(null);

        boolean accepted = false;
        for (PlayerPushSubscriptionEntity subscription : targets) {
            int ttl = remainingTtl(call);
            if (ttl <= 0 || Thread.currentThread().isInterrupted() || !deliverable(call)) {
                return accepted ? "DELIVERED" : "SUPPRESSED_OR_EXPIRED";
            }
            PlayerTurnMessage message = PlayerTurnMessage.forCall(call, courtName);
            try {
                int status = gateway.send(new WebPushGateway.PushTarget(
                        subscription.getEndpoint(), subscription.getP256dh(), subscription.getAuth()
                ), message, ttl);
                if (status == 404 || status == 410) {
                    metrics.recordPushFailure();
                    subscriptions.deleteIfUnchanged(subscription.getId(), subscription.getUpdatedAt());
                    log.debug("Player turn endpoint expired: matchId={}, subscriptionId={}, status={}",
                            call.matchId(), subscription.getId(), status);
                } else if (status < 200 || status >= 300) {
                    metrics.recordPushFailure();
                    log.warn("Player turn push rejected: matchId={}, subscriptionId={}, status={}",
                            call.matchId(), subscription.getId(), status);
                } else {
                    accepted = true;
                    metrics.recordPushSuccess();
                    log.debug("Player turn push accepted: matchId={}, subscriptionId={}, status={}",
                            call.matchId(), subscription.getId(), status);
                }
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
                return accepted ? "DELIVERED" : "INTERRUPTED";
            } catch (Exception exception) {
                metrics.recordPushFailure();
                log.warn("Player turn push failed: matchId={}, subscriptionId={}, category={}",
                        call.matchId(), subscription.getId(), exception.getClass().getSimpleName());
            }
        }
        return accepted ? "DELIVERED" : "DELIVERY_FAILED";
    }

    private boolean deliverable(TurnCall call) {
        return turnCalls.usesDurableSchema() ? turnCalls.isAttemptDeliverable(call) : turnCalls.isDeliverable(call.id());
    }

    private int remainingTtl(TurnCall call) {
        long remaining = Duration.between(clock.instant(), call.expiresAt())
                .toSeconds();
        return (int) Math.min(TTL_SECONDS, Math.max(0, remaining));
    }
}
