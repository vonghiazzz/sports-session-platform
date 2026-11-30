package com.sportssession.platform.rating.infrastructure;

import com.sportssession.platform.player.domain.SkillLevel;
import com.sportssession.platform.rating.domain.RatingNumericNormalizer;
import com.sportssession.platform.rating.domain.RatingState;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "rating_adjustments")
public class PlayerRatingAdjustmentEntity {

    public static final String MANUAL_SKILL_RECALIBRATION =
            "MANUAL_SKILL_RECALIBRATION";

    @Id
    private UUID id;

    @Column(name = "player_rating_id", nullable = false)
    private UUID playerRatingId;

    @Enumerated(EnumType.STRING)
    @Column(name = "previous_skill_level", nullable = false, length = 32)
    private SkillLevel previousSkillLevel;

    @Enumerated(EnumType.STRING)
    @Column(name = "new_skill_level", nullable = false, length = 32)
    private SkillLevel newSkillLevel;

    @Column(name = "before_rating", nullable = false, precision = 18, scale = 9)
    private BigDecimal beforeRating;

    @Column(name = "after_rating", nullable = false, precision = 18, scale = 9)
    private BigDecimal afterRating;

    @Column(name = "before_uncertainty", nullable = false, precision = 18, scale = 9)
    private BigDecimal beforeUncertainty;

    @Column(name = "after_uncertainty", nullable = false, precision = 18, scale = 9)
    private BigDecimal afterUncertainty;

    @Column(name = "rated_matches", nullable = false)
    private int ratedMatches;

    @Column(name = "reason", nullable = false, length = 64)
    private String reason;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected PlayerRatingAdjustmentEntity() {
    }

    private PlayerRatingAdjustmentEntity(
            UUID id,
            UUID playerRatingId,
            SkillLevel previousSkillLevel,
            SkillLevel newSkillLevel,
            BigDecimal beforeRating,
            BigDecimal afterRating,
            BigDecimal beforeUncertainty,
            BigDecimal afterUncertainty,
            int ratedMatches,
            String reason,
            Instant createdAt
    ) {
        this.id = id;
        this.playerRatingId = playerRatingId;
        this.previousSkillLevel = previousSkillLevel;
        this.newSkillLevel = newSkillLevel;
        this.beforeRating = beforeRating;
        this.afterRating = afterRating;
        this.beforeUncertainty = beforeUncertainty;
        this.afterUncertainty = afterUncertainty;
        this.ratedMatches = ratedMatches;
        this.reason = reason;
        this.createdAt = createdAt;
    }

    public static PlayerRatingAdjustmentEntity create(
            PlayerRatingEntity rating,
            SkillLevel previousSkillLevel,
            SkillLevel newSkillLevel,
            RatingState before,
            RatingState after,
            Instant createdAt
    ) {
        return new PlayerRatingAdjustmentEntity(
                UUID.randomUUID(),
                rating.getId(),
                previousSkillLevel,
                newSkillLevel,
                RatingNumericNormalizer.normalizeToDecimal(before.mu()),
                RatingNumericNormalizer.normalizeToDecimal(after.mu()),
                RatingNumericNormalizer.normalizeToDecimal(before.sigma()),
                RatingNumericNormalizer.normalizeToDecimal(after.sigma()),
                rating.getRatedMatches(),
                MANUAL_SKILL_RECALIBRATION,
                createdAt
        );
    }
}
