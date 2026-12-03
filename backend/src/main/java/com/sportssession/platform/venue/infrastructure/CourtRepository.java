package com.sportssession.platform.venue.infrastructure;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface CourtRepository extends JpaRepository<CourtEntity, UUID> {

    boolean existsByVenueIdAndName(UUID venueId, String name);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select court from CourtEntity court where court.id = :courtId")
    java.util.Optional<CourtEntity> findByIdForUpdate(@Param("courtId") UUID courtId);

    List<CourtEntity> findAllByVenueIdOrderByCreatedAtAscIdAsc(UUID venueId);
}
