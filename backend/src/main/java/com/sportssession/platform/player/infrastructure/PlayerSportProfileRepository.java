package com.sportssession.platform.player.infrastructure;

import com.sportssession.platform.shared.domain.SportCode;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PlayerSportProfileRepository
        extends JpaRepository<PlayerSportProfileEntity, UUID> {

    List<PlayerSportProfileEntity> findAllByPlayerIdOrderByCreatedAtAsc(UUID playerId);

    List<PlayerSportProfileEntity> findAllByPlayerIdInOrderByCreatedAtAsc(
            Collection<UUID> playerIds);

    List<PlayerSportProfileEntity> findAllByPlayerIdInAndSportCode(
            Collection<UUID> playerIds,
            SportCode sportCode);

    Optional<PlayerSportProfileEntity> findByPlayerIdAndSportCode(
            UUID playerId,
            SportCode sportCode);

    boolean existsByPlayerIdAndSportCode(UUID playerId, SportCode sportCode);

    // Absence is valid only for an existing Player with neither profile nor persisted
    // Rating for this sport. Check all match formats; do not hide orphan Ratings.
    @Query(value = """
            SELECT count(*) FROM players p
            WHERE p.id IN (:playerIds)
              AND NOT EXISTS (
                  SELECT 1 FROM player_sport_profiles s
                  WHERE s.player_id = p.id AND s.sport_code = :sportCode
              )
              AND NOT EXISTS (
                  SELECT 1 FROM player_ratings r
                  WHERE r.player_id = p.id AND r.sport_code = :sportCode
              )
            """, nativeQuery = true)
    long countVerifiedUnassessed(
            @Param("playerIds") Collection<UUID> playerIds,
            @Param("sportCode") String sportCode
    );
}
