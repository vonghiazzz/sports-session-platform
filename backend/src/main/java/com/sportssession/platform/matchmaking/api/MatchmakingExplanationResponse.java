package com.sportssession.platform.matchmaking.api;

import com.sportssession.platform.matchmaking.domain.MatchRecommendation;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;

public record MatchmakingExplanationResponse(
        int explanationVersion,
        int skillLevelSpread,
        int sessionMatchCountSpread,
        int selectedBuddyPairCount,
        boolean immediateQuartetRepeat,
        int teammateRepeatCount,
        int opponentRepeatCount,
        BigDecimal ratingDifference,
        long oldestWaitingSeconds,
        List<MatchmakingSelectionCriterion> priorityOrder
) {
    private static final List<MatchmakingSelectionCriterion> PRIORITY_ORDER =
            List.of(
                    MatchmakingSelectionCriterion.SKILL_LEVEL_SPREAD,
                    MatchmakingSelectionCriterion.SESSION_MATCH_COUNT_FAIRNESS,
                    MatchmakingSelectionCriterion.IMMEDIATE_QUARTET_REPEAT,
                    MatchmakingSelectionCriterion.TEAMMATE_REPEAT,
                    MatchmakingSelectionCriterion.OPPONENT_REPEAT,
                    MatchmakingSelectionCriterion.RATING_DIFFERENCE,
                    MatchmakingSelectionCriterion.WAITING_TIME,
                    MatchmakingSelectionCriterion.DETERMINISTIC_TIE_BREAK
            );

    public MatchmakingExplanationResponse {
        priorityOrder = List.copyOf(priorityOrder);
    }

    static MatchmakingExplanationResponse from(
            MatchRecommendation recommendation
    ) {
        return new MatchmakingExplanationResponse(
                1,
                recommendation.skillLevelSpread(),
                recommendation.sessionMatchCountSpread(),
                recommendation.selectedBuddyPairCount(),
                recommendation.immediateQuartetRepeat(),
                recommendation.teammateRepeatCount(),
                recommendation.opponentRepeatCount(),
                recommendation.ratingDifference(),
                Duration.between(
                        recommendation.oldestWaitingSince(),
                        recommendation.evaluationTime()
                ).getSeconds(),
                PRIORITY_ORDER
        );
    }
}
