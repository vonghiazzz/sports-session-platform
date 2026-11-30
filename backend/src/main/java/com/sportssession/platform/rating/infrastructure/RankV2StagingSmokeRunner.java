package com.sportssession.platform.rating.infrastructure;

import com.sportssession.platform.player.application.CreatePlayerCommand;
import com.sportssession.platform.player.application.PlayerManagementRatingBasis;
import com.sportssession.platform.player.application.PlayerResult;
import com.sportssession.platform.player.application.PlayerService;
import com.sportssession.platform.player.application.PlayerSportProfileResult;
import com.sportssession.platform.player.application.UpdatePlayerSkillLevelCommand;
import com.sportssession.platform.player.domain.SkillLevel;
import com.sportssession.platform.rating.domain.RatingState;
import com.sportssession.platform.rating.domain.WengLinPlackettLuceRatingEngine;
import com.sportssession.platform.shared.domain.MatchFormat;
import com.sportssession.platform.shared.domain.SportCode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;

@Component
@ConditionalOnProperty(
        name = "app.rank-smoke.enabled",
        havingValue = "true"
)
public class RankV2StagingSmokeRunner implements ApplicationRunner {

    private static final Logger log =
            LoggerFactory.getLogger(RankV2StagingSmokeRunner.class);

    private final PlayerService playerService;
    private final PlayerRatingRepository ratingRepository;
    private final PlayerRatingAdjustmentRepository adjustmentRepository;

    public RankV2StagingSmokeRunner(
            PlayerService playerService,
            PlayerRatingRepository ratingRepository,
            PlayerRatingAdjustmentRepository adjustmentRepository
    ) {
        this.playerService = playerService;
        this.ratingRepository = ratingRepository;
        this.adjustmentRepository = adjustmentRepository;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        PlayerResult newbie = playerService.createPlayer(
                new CreatePlayerCommand(
                        "RANK V2 staging smoke newbie",
                        SportCode.BADMINTON,
                        SkillLevel.NEWBIE
                )
        );
        PlayerSportProfileResult newbieProfile = newbie.sportProfiles().getFirst();
        assertDecimal(
                newbieProfile.rating().ratingValue(),
                "7",
                "NEWBIE prior"
        );
        if (newbieProfile.rating().ratingBasis()
                != PlayerManagementRatingBasis.INITIAL_PRIOR) {
            throw new IllegalStateException(
                    "RANK V2 smoke expected INITIAL_PRIOR for NEWBIE"
            );
        }

        PlayerResult persisted = playerService.createPlayer(
                new CreatePlayerCommand(
                        "RANK V2 staging smoke persisted",
                        SportCode.BADMINTON,
                        SkillLevel.INTERMEDIATE
                )
        );

        Instant now = Instant.now();
        PlayerRatingEntity rating = PlayerRatingEntity.initialize(
                persisted.player().id(),
                SportCode.BADMINTON,
                MatchFormat.DOUBLES,
                SkillLevel.INTERMEDIATE,
                new RatingState(27.0, 25.0 / 3.0),
                WengLinPlackettLuceRatingEngine.ALGORITHM_VERSION,
                now
        );
        rating.applyRating(
                new RatingState(28.765432109, 7.123456789),
                now.plusSeconds(1)
        );
        ratingRepository.saveAndFlush(rating);

        PlayerResult recalibrated = playerService.updateSkillLevel(
                new UpdatePlayerSkillLevelCommand(
                        persisted.player().id(),
                        SportCode.BADMINTON,
                        SkillLevel.INTERMEDIATE_PLUS,
                        true
                )
        );
        PlayerSportProfileResult profile =
                recalibrated.sportProfiles().getFirst();

        if (profile.profile().skillLevel() != SkillLevel.INTERMEDIATE_PLUS) {
            throw new IllegalStateException(
                    "RANK V2 smoke SkillLevel recalibration failed"
            );
        }
        assertDecimal(profile.rating().ratingValue(), "31", "recalibrated rating");
        assertDecimal(
                profile.rating().uncertainty(),
                "8.333333333",
                "recalibrated uncertainty"
        );
        if (profile.rating().ratedMatches() != 1) {
            throw new IllegalStateException(
                    "RANK V2 smoke expected ratedMatches=1 after recalibration"
            );
        }
        if (profile.rating().ratingBasis()
                != PlayerManagementRatingBasis.PERSISTED) {
            throw new IllegalStateException(
                    "RANK V2 smoke expected PERSISTED rating"
            );
        }

        PlayerRatingEntity persistedRating = ratingRepository
                .findById(rating.getId())
                .orElseThrow();
        if (persistedRating.getInitialSkillLevel()
                != SkillLevel.INTERMEDIATE) {
            throw new IllegalStateException(
                    "RANK V2 smoke initialSkillLevel was rewritten"
            );
        }
        if (adjustmentRepository.count() < 1) {
            throw new IllegalStateException(
                    "RANK V2 smoke expected rating adjustment audit"
            );
        }

        log.info(
                "RANK_V2_STAGING_SMOKE_PASS newbiePlayer={} "
                        + "recalibratedPlayer={} rating={} uncertainty={} "
                        + "ratedMatches={} adjustmentCount={}",
                newbie.player().id(),
                persisted.player().id(),
                profile.rating().ratingValue(),
                profile.rating().uncertainty(),
                profile.rating().ratedMatches(),
                adjustmentRepository.count()
        );
    }

    private static void assertDecimal(
            BigDecimal actual,
            String expected,
            String label
    ) {
        if (actual.compareTo(new BigDecimal(expected)) != 0) {
            throw new IllegalStateException(
                    "RANK V2 smoke " + label + " expected "
                            + expected + " but was " + actual
            );
        }
    }
}
