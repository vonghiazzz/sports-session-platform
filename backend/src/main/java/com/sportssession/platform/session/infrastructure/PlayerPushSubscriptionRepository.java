package com.sportssession.platform.session.infrastructure;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface PlayerPushSubscriptionRepository
        extends JpaRepository<PlayerPushSubscriptionEntity, UUID> {

    List<PlayerPushSubscriptionEntity> findAllBySessionParticipantId(UUID sessionParticipantId);

    @Transactional(readOnly = true)
    List<PlayerPushSubscriptionEntity> findAllBySessionParticipantIdIn(List<UUID> participantIds);

    @Transactional
    @Modifying
    @Query("""
            DELETE FROM PlayerPushSubscriptionEntity subscription
            WHERE subscription.id = :id AND subscription.updatedAt = :updatedAt
            """)
    int deleteIfUnchanged(@Param("id") UUID id, @Param("updatedAt") Instant updatedAt);

    // Endpoint ownership is checked by PostgreSQL while it holds the conflicting row lock.
    @Modifying
    @Query(value = """
            INSERT INTO sports_private.player_push_subscriptions AS owned
                (id, session_participant_id, endpoint, p256dh, auth, created_at, updated_at)
            VALUES (:id, :participantId, :endpoint, :p256dh, :auth, :now, :now)
            ON CONFLICT (endpoint) DO UPDATE
            SET p256dh = EXCLUDED.p256dh,
                auth = EXCLUDED.auth,
                updated_at = GREATEST(owned.updated_at, EXCLUDED.updated_at)
            WHERE owned.session_participant_id = EXCLUDED.session_participant_id
            """, nativeQuery = true)
    int upsertForParticipant(
            @Param("id") UUID id,
            @Param("participantId") UUID participantId,
            @Param("endpoint") String endpoint,
            @Param("p256dh") String p256dh,
            @Param("auth") String auth,
            @Param("now") Instant now
    );
}
