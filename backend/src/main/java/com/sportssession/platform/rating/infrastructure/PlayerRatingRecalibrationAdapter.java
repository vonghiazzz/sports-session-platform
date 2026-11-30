package com.sportssession.platform.rating.infrastructure;

import com.sportssession.platform.player.application.PlayerRatingRecalibrator;
import com.sportssession.platform.player.domain.SkillLevel;
import com.sportssession.platform.rating.domain.RatingInitializer;
import com.sportssession.platform.rating.domain.RatingState;
import com.sportssession.platform.shared.domain.MatchFormat;
import com.sportssession.platform.shared.domain.SportCode;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Component
public class PlayerRatingRecalibrationAdapter
        implements PlayerRatingRecalibrator {

    private final PlayerRatingRepository ratingRepository;
    private final PlayerRatingAdjustmentRepository adjustmentRepository;

    public PlayerRatingRecalibrationAdapter(
            PlayerRatingRepository ratingRepository,
            PlayerRatingAdjustmentRepository adjustmentRepository
    ) {
        this.ratingRepository = ratingRepository;
        this.adjustmentRepository = adjustmentRepository;
    }

    @Override
    public void recalibrate(
            UUID playerId,
            SportCode sportCode,
            MatchFormat matchFormat,
            SkillLevel previousSkillLevel,
            SkillLevel newSkillLevel,
            Instant adjustedAt
    ) {
        List<PlayerRatingEntity> ratings =
                ratingRepository.findContextRatingsForUpdate(
                        List.of(playerId),
                        sportCode,
                        matchFormat
                );
        if (ratings.isEmpty()) {
            return;
        }
        if (ratings.size() != 1) {
            throw new IllegalStateException(
                    "Expected exactly one persisted Rating for Player "
                            + playerId
            );
        }

        PlayerRatingEntity rating = ratings.getFirst();
        RatingState before = rating.toRatingState();
        RatingState after = RatingInitializer.initialize(newSkillLevel);

        rating.recalibrate(after, adjustedAt);
        ratingRepository.flush();
        adjustmentRepository.saveAndFlush(
                PlayerRatingAdjustmentEntity.create(
                        rating,
                        previousSkillLevel,
                        newSkillLevel,
                        before,
                        after,
                        adjustedAt
                )
        );
    }
}
