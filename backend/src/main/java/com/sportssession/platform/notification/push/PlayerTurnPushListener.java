package com.sportssession.platform.notification.push;

import com.sportssession.platform.match.application.MatchStarted;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.task.TaskExecutor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
@ConditionalOnProperty(name = "app.web-push.enabled", havingValue = "true")
public class PlayerTurnPushListener {
    private static final Logger log = LoggerFactory.getLogger(PlayerTurnPushListener.class);
    private final TaskExecutor executor;
    private final PlayerTurnPushDeliveryService delivery;

    public PlayerTurnPushListener(
            @Qualifier("playerTurnPushExecutor") TaskExecutor executor,
            PlayerTurnPushDeliveryService delivery
    ) {
        this.executor = executor;
        this.delivery = delivery;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onMatchStarted(MatchStarted event) {
        try {
            executor.execute(() -> {
                try {
                    delivery.deliver(event);
                } catch (RuntimeException exception) {
                    log.warn("Player turn delivery failed: matchId={}, category={}",
                            event.matchId(), exception.getClass().getSimpleName());
                }
            });
        } catch (RuntimeException exception) {
            log.warn("Player turn delivery not queued: matchId={}, category={}",
                    event.matchId(), exception.getClass().getSimpleName());
        }
    }
}
