package com.sportssession.platform.notification.turncall;

import com.sportssession.platform.match.application.MatchCancelled;
import com.sportssession.platform.match.application.MatchCompleted;
import com.sportssession.platform.session.application.SessionCancelled;
import org.springframework.stereotype.Component;
import org.springframework.context.event.EventListener;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class TurnCallLifecycleListener {
    private final TurnCallService service;

    public TurnCallLifecycleListener(TurnCallService service) {
        this.service = service;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onCancelled(MatchCancelled event) {
        if (!service.usesDurableSchema()) service.cancelAfterCommit(event);
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onCompleted(MatchCompleted event) {
        if (!service.usesDurableSchema()) service.cancelAfterCommit(event.matchId(), event.occurredAt());
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onSessionCancelled(SessionCancelled event) {
        if (!service.usesDurableSchema()) service.cancelBySessionIdAfterCommit(event.sessionId(), event.occurredAt());
    }
    @EventListener
    public void onDurableCancelled(MatchCancelled event) {
        if (service.usesDurableSchema()) service.cancelInTransaction(event.matchId(), event.occurredAt(), "CANCELLED");
    }

    @EventListener
    public void onDurableCompleted(MatchCompleted event) {
        if (service.usesDurableSchema()) service.cancelInTransaction(event.matchId(), event.occurredAt(), "COMPLETED");
    }

    @EventListener
    public void onDurableSessionCancelled(SessionCancelled event) {
        if (service.usesDurableSchema()) service.cancelSessionInTransaction(event.sessionId(), event.occurredAt());
    }
}
