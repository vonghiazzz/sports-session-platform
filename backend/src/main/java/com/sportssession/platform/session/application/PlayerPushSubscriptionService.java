package com.sportssession.platform.session.application;

import com.sportssession.platform.session.domain.SessionResourceConflictException;
import com.sportssession.platform.session.infrastructure.PlayerPushSubscriptionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.UUID;

@Service
public class PlayerPushSubscriptionService {
    private final SessionService sessionService;
    private final PlayerPushSubscriptionRepository subscriptions;
    private final Clock clock;

    public PlayerPushSubscriptionService(
            SessionService sessionService,
            PlayerPushSubscriptionRepository subscriptions,
            Clock clock
    ) {
        this.sessionService = sessionService;
        this.subscriptions = subscriptions;
        this.clock = clock;
    }

    @Transactional
    public void register(UUID token, String endpoint, String p256dh, String auth) {
        UUID participantId = sessionService.resolvePlayerSessionAccess(token).id();
        int affectedRows = subscriptions.upsertForParticipant(
                UUID.randomUUID(), participantId, endpoint, p256dh, auth, clock.instant()
        );
        if (affectedRows == 0) {
            throw new SessionResourceConflictException(
                    "This browser subscription is already registered to another participant"
            );
        }
    }
}
