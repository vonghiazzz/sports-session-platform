package com.sportssession.platform.notification.turncall;

import com.sportssession.platform.notification.push.PlayerTurnPushDeliveryService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskExecutor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.turn-call.scheduler-enabled", havingValue = "true", matchIfMissing = true)
public class TurnCallReminderScheduler {
    private static final Logger log = LoggerFactory.getLogger(TurnCallReminderScheduler.class);
    private final TurnCallService service;
    private final ObjectProvider<PlayerTurnPushDeliveryService> delivery;
    private final ObjectProvider<TaskExecutor> executor;

    public TurnCallReminderScheduler(
            TurnCallService service,
            ObjectProvider<PlayerTurnPushDeliveryService> delivery,
            @Qualifier("playerTurnPushExecutor") ObjectProvider<TaskExecutor> executor
    ) {
        this.service = service;
        this.delivery = delivery;
        this.executor = executor;
    }

    @Scheduled(fixedDelayString = "${app.web-push.turn-call-poll-delay:500}")
    public void deliverDue() {
        try {
            var claimed = service.claimDue();
            // Claim and publish in-app slots even with Web Push disabled.
            var worker = delivery.getIfAvailable();
            var pool = executor.getIfAvailable();
            if (worker == null || pool == null) return;
            claimed.forEach(call -> {
                try {
                    pool.execute(() -> worker.deliver(call));
                } catch (RuntimeException exception) {
                    log.warn("Turn call delivery not queued: callId={}, category={}",
                            call.id(), exception.getClass().getSimpleName());
                }
            });
        } catch (RuntimeException exception) {
            log.warn("Turn call reminder batch failed: category={}", exception.getClass().getSimpleName());
        }
    }
}
