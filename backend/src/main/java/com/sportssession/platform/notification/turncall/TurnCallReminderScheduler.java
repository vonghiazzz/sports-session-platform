package com.sportssession.platform.notification.turncall;

import com.sportssession.platform.notification.push.PlayerTurnPushDeliveryService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskExecutor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.web-push.enabled", havingValue = "true")
public class TurnCallReminderScheduler {
    private static final Logger log = LoggerFactory.getLogger(TurnCallReminderScheduler.class);
    private final TurnCallService service;
    private final PlayerTurnPushDeliveryService delivery;
    private final TaskExecutor executor;

    public TurnCallReminderScheduler(
            TurnCallService service,
            PlayerTurnPushDeliveryService delivery,
            @Qualifier("playerTurnPushExecutor") TaskExecutor executor
    ) {
        this.service = service;
        this.delivery = delivery;
        this.executor = executor;
    }

    @Scheduled(fixedDelayString = "${app.web-push.turn-call-poll-delay:500}")
    public void deliverDue() {
        try {
            service.recoverAttempts();
            service.claimDue().forEach(call -> {
                try {
                    executor.execute(() -> {
                        try {
                            service.finishAttempt(call, delivery.deliverWithOutcome(call));
                        } catch (RuntimeException exception) {
                            service.finishAttempt(call, "WORKER_FAILURE");
                        }
                    });
                } catch (RuntimeException exception) {
                    service.finishAttempt(call, "QUEUE_REJECTED");
                    log.warn("Turn call delivery not queued: callId={}, category={}",
                            call.id(), exception.getClass().getSimpleName());
                }
            });
        } catch (RuntimeException exception) {
            log.warn("Turn call reminder batch failed: category={}", exception.getClass().getSimpleName());
        }
    }
}
