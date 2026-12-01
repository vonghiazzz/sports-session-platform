package com.sportssession.platform.player.infrastructure;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface PlayerRepository extends JpaRepository<PlayerEntity, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from PlayerEntity p where p.id = :playerId")
    java.util.Optional<PlayerEntity> findByIdForUpdate(
            @Param("playerId") UUID playerId
    );

    List<PlayerEntity> findAllByOrderByCreatedAtAscIdAsc();

    List<PlayerEntity> findByDisplayNameContainingIgnoreCaseOrderByCreatedAtAscIdAsc(String name);

    List<PlayerEntity> findByPlayerCodeOrDisplayNameContainingIgnoreCaseOrderByCreatedAtAscIdAsc(
            long playerCode,
            String name
    );
}
