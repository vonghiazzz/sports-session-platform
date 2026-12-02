package com.sportssession.platform.session.realtime;

import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class PlayerSessionRealtimeListener {
    private final PlayerSessionRealtimeBroker broker;

    public PlayerSessionRealtimeListener(PlayerSessionRealtimeBroker broker) {
        this.broker = broker;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onSnapshotChanged(PlayerSessionSnapshotChanged event) {
        broker.publish(event);
    }
}
