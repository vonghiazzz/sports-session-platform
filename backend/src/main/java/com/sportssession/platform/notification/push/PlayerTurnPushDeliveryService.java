package com.sportssession.platform.notification.push;

import com.sportssession.platform.match.application.MatchStarted;
import com.sportssession.platform.session.infrastructure.PlayerPushSubscriptionEntity;
import com.sportssession.platform.session.infrastructure.PlayerPushSubscriptionRepository;
import com.sportssession.platform.session.infrastructure.SessionParticipantEntity;
import com.sportssession.platform.session.infrastructure.SessionParticipantRepository;
import com.sportssession.platform.venue.infrastructure.CourtEntity;
import com.sportssession.platform.venue.infrastructure.CourtRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@ConditionalOnProperty(name = "app.web-push.enabled", havingValue = "true")
public class PlayerTurnPushDeliveryService {
    private static final Logger log = LoggerFactory.getLogger(PlayerTurnPushDeliveryService.class);
    static final int TTL_SECONDS = 90;

    private final PlayerPushSubscriptionRepository subscriptions;
    private final SessionParticipantRepository participants;
    private final CourtRepository courts;
    private final WebPushGateway gateway;
    private final Clock clock;

    public PlayerTurnPushDeliveryService(
            PlayerPushSubscriptionRepository subscriptions, SessionParticipantRepository participants,
            CourtRepository courts,
            WebPushGateway gateway, Clock clock
    ) {
        this.subscriptions = subscriptions;
        this.participants = participants;
        this.courts = courts;
        this.gateway = gateway;
        this.clock = clock;
    }

    // Worker thread. Repository calls finish their individual transactions before sending.
    public void deliver(MatchStarted event) {
        if (remainingTtl(event) <= 0) {
            return;
        }
        List<PlayerPushSubscriptionEntity> targets =
                subscriptions.findAllBySessionParticipantIdIn(event.participantIds());
        if (targets.isEmpty()) {
            return;
        }
        Map<UUID, UUID> tokens = participants.findAllBySessionIdAndIdIn(event.sessionId(), event.participantIds())
                .stream().collect(Collectors.toMap(
                        SessionParticipantEntity::getId, SessionParticipantEntity::getPersonalAccessToken
                ));
        String courtName = courts.findById(event.courtId()).map(CourtEntity::getName).orElse(null);

        for (PlayerPushSubscriptionEntity subscription : targets) {
            int ttl = remainingTtl(event);
            if (ttl <= 0 || Thread.currentThread().isInterrupted()) {
                return;
            }
            UUID token = tokens.get(subscription.getSessionParticipantId());
            if (token == null) {
                continue;
            }
            PlayerTurnMessage message = PlayerTurnMessage.forMatch(event.matchId(), courtName, token);
            try {
                int status = gateway.send(new WebPushGateway.PushTarget(
                        subscription.getEndpoint(), subscription.getP256dh(), subscription.getAuth()
                ), message, ttl);
                if (status == 404 || status == 410) {
                    subscriptions.deleteIfUnchanged(subscription.getId(), subscription.getUpdatedAt());
                    log.debug("Player turn endpoint expired: matchId={}, subscriptionId={}, status={}",
                            event.matchId(), subscription.getId(), status);
                } else if (status < 200 || status >= 300) {
                    log.warn("Player turn push rejected: matchId={}, subscriptionId={}, status={}",
                            event.matchId(), subscription.getId(), status);
                } else {
                    log.debug("Player turn push accepted: matchId={}, subscriptionId={}, status={}",
                            event.matchId(), subscription.getId(), status);
                }
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
                return;
            } catch (Exception exception) {
                log.warn("Player turn push failed: matchId={}, subscriptionId={}, category={}",
                        event.matchId(), subscription.getId(), exception.getClass().getSimpleName());
            }
        }
    }

    private int remainingTtl(MatchStarted event) {
        long remaining = Duration.between(clock.instant(), event.occurredAt().plusSeconds(TTL_SECONDS))
                .toSeconds();
        return (int) Math.min(TTL_SECONDS, Math.max(0, remaining));
    }
}
