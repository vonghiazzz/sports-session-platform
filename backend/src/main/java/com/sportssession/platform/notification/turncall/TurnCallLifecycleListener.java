package com.sportssession.platform.notification.turncall;

import com.sportssession.platform.match.application.MatchCancelled;
import com.sportssession.platform.match.application.MatchCompleted;
import com.sportssession.platform.session.application.SessionCancelled;
import org.springframework.stereotype.Component;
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
        service.cancelAfterCommit(event);
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onCompleted(MatchCompleted event) {
        service.cancelAfterCommit(event.matchId(), event.occurredAt());
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onSessionCancelled(SessionCancelled event) {
        service.cancelBySessionIdAfterCommit(event.sessionId(), event.occurredAt());
    }
}
