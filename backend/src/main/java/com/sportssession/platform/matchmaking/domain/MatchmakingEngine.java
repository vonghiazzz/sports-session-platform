package com.sportssession.platform.matchmaking.domain;

import com.sportssession.platform.match.domain.TeamSide;
import com.sportssession.platform.player.domain.SkillLevel;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public final class MatchmakingEngine {

    public static final String ALGORITHM_VERSION =
            "fairness-anchor-buddy-level-session-count-diversity-"
                    + "rating-sum-v6";

    private static final Comparator<MatchmakingCandidate> PLAYER_KEY_ORDER =
            Comparator.comparing(candidate -> candidate.playerId().toString());

    private static final int[][] PARTITIONS = {
            {0, 1, 2, 3},
            {0, 2, 1, 3},
            {0, 3, 1, 2}
    };

    public MatchmakingResult recommend(MatchmakingContext context) {
        if (context == null) {
            throw new InvalidMatchmakingInputException("context is required");
        }

        List<MatchmakingCandidate> candidates = context.candidates().stream()
                .sorted(PLAYER_KEY_ORDER)
                .toList();
        if (candidates.size() < 4) {
            return new MatchmakingUnavailable(
                    ALGORITHM_VERSION,
                    context.evaluationTime(),
                    context.sessionId(),
                    context.sessionCourtId(),
                    context.sportCode(),
                    context.matchFormat(),
                    candidates.size(),
                    MatchmakingUnavailableReason.INSUFFICIENT_ELIGIBLE_PLAYERS
            );
        }

        Instant oldestWaitingSince = candidates.stream()
                .map(MatchmakingCandidate::waitingSince)
                .min(Comparator.naturalOrder())
                .orElseThrow();
        PartitionEvaluation best = null;

        for (int first = 0; first < candidates.size() - 3; first++) {
            for (int second = first + 1;
                 second < candidates.size() - 2;
                 second++) {
                for (int third = second + 1;
                     third < candidates.size() - 1;
                     third++) {
                    for (int fourth = third + 1;
                         fourth < candidates.size();
                         fourth++) {
                        List<MatchmakingCandidate> group = List.of(
                                candidates.get(first),
                                candidates.get(second),
                                candidates.get(third),
                                candidates.get(fourth)
                        );
                        if (group.stream().noneMatch(candidate ->
                                candidate.waitingSince().equals(
                                        oldestWaitingSince))) {
                            continue;
                        }
                        if (!containsCompleteBuddyPairs(group)) {
                            continue;
                        }
                        for (int[] partition : PARTITIONS) {
                            if (!partitionRespectsBuddyPairs(
                                    group,
                                    partition
                            )) {
                                continue;
                            }
                            PartitionEvaluation evaluated = evaluate(
                                    group,
                                    partition,
                                    context.pairingHistory(),
                                    oldestWaitingSince
                            );
                            if (best == null || compare(evaluated, best) < 0) {
                                best = evaluated;
                            }
                        }
                    }
                }
            }
        }

        if (best == null) {
            throw new IllegalStateException(
                    "At least one anchored partition must exist");
        }
        return recommendation(context, candidates.size(), oldestWaitingSince, best);
    }

    private PartitionEvaluation evaluate(
            List<MatchmakingCandidate> group,
            int[] partition,
            MatchmakingSessionPairingHistory pairingHistory,
            Instant oldestWaitingSince
    ) {
        List<MatchmakingCandidate> firstPair = canonicalPair(
                group.get(partition[0]),
                group.get(partition[1])
        );
        List<MatchmakingCandidate> secondPair = canonicalPair(
                group.get(partition[2]),
                group.get(partition[3])
        );
        List<MatchmakingCandidate> teamA;
        List<MatchmakingCandidate> teamB;
        if (comparePlayerKeys(firstPair, secondPair) <= 0) {
            teamA = firstPair;
            teamB = secondPair;
        } else {
            teamA = secondPair;
            teamB = firstPair;
        }

        BigDecimal teamATotal = ratingTotal(teamA);
        BigDecimal teamBTotal = ratingTotal(teamB);
        BigDecimal difference = teamATotal.subtract(teamBTotal).abs();
        int levelSpread = levelSpread(group);
        List<Integer> sessionMatchCountFairnessVector = group.stream()
                .map(MatchmakingCandidate::sessionMatchesPlayed)
                .sorted(Comparator.reverseOrder())
                .toList();
        MatchmakingCandidate anchor = group.stream()
                .filter(candidate -> candidate.waitingSince().equals(
                        oldestWaitingSince
                ))
                .min(PLAYER_KEY_ORDER)
                .orElseThrow();
        boolean immediateQuartetRepeat =
                pairingHistory.isImmediateQuartetRepeat(
                        anchor.sessionParticipantId(),
                        group.stream()
                                .map(MatchmakingCandidate::sessionParticipantId)
                                .toList()
                );
        int teammateRepeatCount = teammateRepeatCount(
                pairingHistory,
                teamA,
                teamB
        );
        int opponentRepeatCount = opponentRepeatCount(
                pairingHistory,
                teamA,
                teamB
        );
        List<Instant> waitingVector = group.stream()
                .map(MatchmakingCandidate::waitingSince)
                .sorted()
                .toList();
        List<String> selectedPlayerKey = group.stream()
                .map(candidate -> candidate.playerId().toString())
                .sorted()
                .toList();
        List<String> partitionKey = List.of(
                teamA.get(0).playerId().toString(),
                teamA.get(1).playerId().toString(),
                teamB.get(0).playerId().toString(),
                teamB.get(1).playerId().toString()
        );
        return new PartitionEvaluation(
                teamA,
                teamB,
                teamATotal,
                teamBTotal,
                levelSpread,
                sessionMatchCountFairnessVector,
                immediateQuartetRepeat,
                teammateRepeatCount,
                opponentRepeatCount,
                difference,
                waitingVector,
                selectedPlayerKey,
                partitionKey
        );
    }

    private int levelSpread(List<MatchmakingCandidate> group) {
        int minimum = group.stream()
                .mapToInt(candidate -> skillRank(candidate.skillLevel()))
                .min()
                .orElseThrow();

        int maximum = group.stream()
                .mapToInt(candidate -> skillRank(candidate.skillLevel()))
                .max()
                .orElseThrow();

        return maximum - minimum;
    }

    private int skillRank(SkillLevel skillLevel) {
        return switch (skillLevel) {
            case NEWBIE -> 0;
            case WEAK_MINUS -> 1;
            case WEAK -> 2;
            case WEAK_PLUS -> 3;
            case LOWER_INTERMEDIATE_MINUS -> 4;
            case LOWER_INTERMEDIATE -> 5;
            case LOWER_INTERMEDIATE_PLUS -> 6;
            case INTERMEDIATE_MINUS -> 7;
            case INTERMEDIATE -> 8;
            case INTERMEDIATE_PLUS -> 9;
            case UPPER_INTERMEDIATE -> 10;
            case GOOD_MINUS -> 11;
            case GOOD -> 12;
            case GOOD_PLUS -> 13;
        };
    }

    private MatchRecommendation recommendation(
            MatchmakingContext context,
            int eligiblePlayerCount,
            Instant oldestWaitingSince,
            PartitionEvaluation evaluation
    ) {
        RecommendedTeam teamA = recommendedTeam(
                TeamSide.A,
                evaluation.teamA(),
                evaluation.teamATotal(),
                context.evaluationTime()
        );
        RecommendedTeam teamB = recommendedTeam(
                TeamSide.B,
                evaluation.teamB(),
                evaluation.teamBTotal(),
                context.evaluationTime()
        );
        return new MatchRecommendation(
                ALGORITHM_VERSION,
                context.evaluationTime(),
                context.sessionId(),
                context.sessionCourtId(),
                context.sportCode(),
                context.matchFormat(),
                eligiblePlayerCount,
                teamA,
                teamB,
                evaluation.teamATotal(),
                evaluation.teamBTotal(),
                evaluation.ratingDifference(),
                evaluation.immediateQuartetRepeat(),
                evaluation.teammateRepeatCount(),
                evaluation.opponentRepeatCount(),
                evaluation.levelSpread(),
                sessionMatchCountSpread(
                        evaluation.sessionMatchCountFairnessVector()
                ),
                selectedBuddyPairCount(
                        evaluation.teamA(),
                        evaluation.teamB()
                ),
                oldestWaitingSince
        );
    }

    private RecommendedTeam recommendedTeam(
            TeamSide teamSide,
            List<MatchmakingCandidate> players,
            BigDecimal ratingTotal,
            Instant evaluationTime
    ) {
        return new RecommendedTeam(
                teamSide,
                recommendedPlayer(
                        players.get(0),
                        teamSide,
                        1,
                        evaluationTime
                ),
                recommendedPlayer(
                        players.get(1),
                        teamSide,
                        2,
                        evaluationTime
                ),
                ratingTotal
        );
    }

    private RecommendedPlayer recommendedPlayer(
            MatchmakingCandidate candidate,
            TeamSide teamSide,
            int teamSlot,
            Instant evaluationTime
    ) {
        long waitingSeconds = Duration.between(
                candidate.waitingSince(),
                evaluationTime
        ).getSeconds();
        return new RecommendedPlayer(
                candidate.sessionParticipantId(),
                candidate.playerId(),
                teamSide,
                teamSlot,
                candidate.waitingSince(),
                waitingSeconds,
                candidate.sessionMatchesPlayed(),
                candidate.ratingValue(),
                candidate.uncertainty(),
                candidate.ratedMatches(),
                candidate.ratingBasis()
        );
    }

    private int sessionMatchCountSpread(List<Integer> fairnessVector) {
        return fairnessVector.get(0)
                - fairnessVector.get(fairnessVector.size() - 1);
    }

    private int selectedBuddyPairCount(
            List<MatchmakingCandidate> teamA,
            List<MatchmakingCandidate> teamB
    ) {
        return Math.toIntExact(
                java.util.stream.Stream.concat(
                                teamA.stream(),
                                teamB.stream()
                        )
                        .map(MatchmakingCandidate::buddyPairId)
                        .filter(buddyPairId -> buddyPairId != null)
                        .distinct()
                        .count()
        );
    }

    private List<MatchmakingCandidate> canonicalPair(
            MatchmakingCandidate first,
            MatchmakingCandidate second
    ) {
        List<MatchmakingCandidate> pair = new ArrayList<>(List.of(first, second));
        pair.sort(PLAYER_KEY_ORDER);
        return List.copyOf(pair);
    }

    private BigDecimal ratingTotal(List<MatchmakingCandidate> team) {
        return team.get(0).ratingValue().add(team.get(1).ratingValue());
    }

    private int teammateRepeatCount(
            MatchmakingSessionPairingHistory history,
            List<MatchmakingCandidate> teamA,
            List<MatchmakingCandidate> teamB
    ) {
        int teamARepeats = isBuddyPair(teamA)
                ? 0
                : history.teammateMatchCount(
                        teamA.get(0).sessionParticipantId(),
                        teamA.get(1).sessionParticipantId()
                );
        int teamBRepeats = isBuddyPair(teamB)
                ? 0
                : history.teammateMatchCount(
                        teamB.get(0).sessionParticipantId(),
                        teamB.get(1).sessionParticipantId()
                );
        return Math.addExact(teamARepeats, teamBRepeats);
    }

    private boolean containsCompleteBuddyPairs(
            List<MatchmakingCandidate> group
    ) {
        return group.stream().allMatch(candidate ->
                candidate.buddyPairId() == null
                        || group.stream().filter(other ->
                                candidate.buddyPairId().equals(
                                        other.buddyPairId()
                                )
                        ).count() == 2
        );
    }

    private boolean partitionRespectsBuddyPairs(
            List<MatchmakingCandidate> group,
            int[] partition
    ) {
        return pairRespectsBuddy(
                group.get(partition[0]),
                group.get(partition[1])
        ) && pairRespectsBuddy(
                group.get(partition[2]),
                group.get(partition[3])
        );
    }

    private boolean pairRespectsBuddy(
            MatchmakingCandidate first,
            MatchmakingCandidate second
    ) {
        if (first.buddyPairId() == null && second.buddyPairId() == null) {
            return true;
        }
        return first.buddyPairId() != null
                && first.buddyPairId().equals(second.buddyPairId());
    }

    private boolean isBuddyPair(List<MatchmakingCandidate> team) {
        return team.get(0).buddyPairId() != null
                && team.get(0).buddyPairId().equals(
                        team.get(1).buddyPairId()
                );
    }

    private int opponentRepeatCount(
            MatchmakingSessionPairingHistory history,
            List<MatchmakingCandidate> teamA,
            List<MatchmakingCandidate> teamB
    ) {
        int repeats = 0;
        for (MatchmakingCandidate teamAPlayer : teamA) {
            for (MatchmakingCandidate teamBPlayer : teamB) {
                repeats = Math.addExact(
                        repeats,
                        history.opponentMatchCount(
                                teamAPlayer.sessionParticipantId(),
                                teamBPlayer.sessionParticipantId()
                        )
                );
            }
        }
        return repeats;
    }

    private int compare(
            PartitionEvaluation left,
            PartitionEvaluation right
    ) {
        int result = Integer.compare(
                left.levelSpread(),
                right.levelSpread()
        );
        if (result != 0) {
            return result;
        }

        result = compareLists(
                left.sessionMatchCountFairnessVector(),
                right.sessionMatchCountFairnessVector()
        );
        if (result != 0) {
            return result;
        }

        result = Boolean.compare(
                left.immediateQuartetRepeat(),
                right.immediateQuartetRepeat()
        );
        if (result != 0) {
            return result;
        }

        result = Integer.compare(
                left.teammateRepeatCount(),
                right.teammateRepeatCount()
        );
        if (result != 0) {
            return result;
        }

        result = Integer.compare(
                left.opponentRepeatCount(),
                right.opponentRepeatCount()
        );
        if (result != 0) {
            return result;
        }

        result = left.ratingDifference().compareTo(
                right.ratingDifference()
        );
        if (result != 0) {
            return result;
        }

        result = compareLists(
                left.waitingVector(),
                right.waitingVector()
        );
        if (result != 0) {
            return result;
        }

        result = compareLists(
                left.selectedPlayerKey(),
                right.selectedPlayerKey()
        );
        if (result != 0) {
            return result;
        }

        return compareLists(
                left.partitionKey(),
                right.partitionKey()
        );
    }

    private int comparePlayerKeys(
            List<MatchmakingCandidate> left,
            List<MatchmakingCandidate> right
    ) {
        for (int index = 0; index < 2; index++) {
            int compared = left.get(index).playerId().toString().compareTo(
                    right.get(index).playerId().toString()
            );
            if (compared != 0) {
                return compared;
            }
        }
        return 0;
    }

    private <T extends Comparable<? super T>> int compareLists(
            List<T> left,
            List<T> right
    ) {
        for (int index = 0; index < left.size(); index++) {
            int compared = left.get(index).compareTo(right.get(index));
            if (compared != 0) {
                return compared;
            }
        }
        return 0;
    }

    private record PartitionEvaluation(
            List<MatchmakingCandidate> teamA,
            List<MatchmakingCandidate> teamB,
            BigDecimal teamATotal,
            BigDecimal teamBTotal,
            int levelSpread,
            List<Integer> sessionMatchCountFairnessVector,
            boolean immediateQuartetRepeat,
            int teammateRepeatCount,
            int opponentRepeatCount,
            BigDecimal ratingDifference,
            List<Instant> waitingVector,
            List<String> selectedPlayerKey,
            List<String> partitionKey
    ) {
    }
}
