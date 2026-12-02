import type {
  MatchmakingExplanationResponse,
  MatchmakingPlayerResponse,
  MatchmakingSelectionCriterion,
  MatchRecommendationResponse,
} from '../../api/contracts'
import type { ParticipantView } from './liveSessionModel'

const ratingFormatter = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
})

function formatRating(value: number) {
  return ratingFormatter.format(value)
}

const criterionLabels: Readonly<Record<MatchmakingSelectionCriterion, string>> = {
  SKILL_LEVEL_SPREAD: 'độ gần trình độ hồ sơ',
  SESSION_MATCH_COUNT_FAIRNESS: 'cân bằng số trận trong phiên',
  IMMEDIATE_QUARTET_REPEAT: 'tránh lặp ngay cùng nhóm 4 người',
  TEAMMATE_REPEAT: 'giảm lặp đồng đội',
  OPPONENT_REPEAT: 'giảm lặp đối thủ',
  RATING_DIFFERENCE: 'cân bằng điểm xếp hạng',
  WAITING_TIME: 'thời gian chờ',
  DETERMINISTIC_TIE_BREAK: 'tie-break ổn định',
}

function formatWaitingSeconds(seconds: number) {
  if (seconds < 60) return `${seconds} giây`
  return `${Math.floor(seconds / 60)} phút`
}

function RecommendationExplanation({
  explanation,
}: {
  readonly explanation: MatchmakingExplanationResponse
}) {
  return (
    <div className="recommendation-explanation" aria-label="Lý do đề xuất">
      <h5>Vì sao đề xuất này?</h5>

      <ul>
        <li>
          Có người đã chờ ít nhất{' '}
          <strong>{formatWaitingSeconds(explanation.oldestWaitingSeconds)}</strong>.
        </li>
        <li>
          Chênh trình độ hồ sơ tối đa:{' '}
          <strong>{explanation.skillLevelSpread} bậc</strong>.
        </li>
        <li>
          Chênh số trận đã chơi trong phiên:{' '}
          <strong>{explanation.sessionMatchCountSpread} trận</strong>.
        </li>
        <li>
          {explanation.immediateQuartetRepeat
            ? 'Nhóm 4 người trùng trận gần nhất; các tiêu chí ưu tiên cao hơn khiến đây vẫn là lựa chọn tốt nhất.'
            : 'Không lặp ngay cùng nhóm 4 người từ trận gần nhất.'}
        </li>
        <li>
          Lặp đồng đội: <strong>{explanation.teammateRepeatCount}</strong> ·{' '}
          lặp đối thủ: <strong>{explanation.opponentRepeatCount}</strong>.
        </li>
        <li>
          Chênh điểm xếp hạng hai đội:{' '}
          <strong>{formatRating(explanation.ratingDifference)}</strong>.
        </li>
        {explanation.selectedBuddyPairCount > 0 && (
          <li>
            Giữ nguyên <strong>{explanation.selectedBuddyPairCount}</strong>{' '}
            cặp buddy trong đội.
          </li>
        )}
      </ul>

      <p>
        Thứ tự engine xét: {' '}
        {explanation.priorityOrder
          .map((criterion) => criterionLabels[criterion])
          .join(' → ')}.
      </p>
    </div>
  )
}

function ratingContext(player: MatchmakingPlayerResponse) {
  if (player.ratingBasis === 'INITIAL_PRIOR') {
    return 'Điểm khởi tạo'
  }

  return `điểm xếp hạng từ ${player.ratedMatches} trận`
}

function RecommendationPlayer({
  player,
  participantById,
}: {
  readonly player: MatchmakingPlayerResponse
  readonly participantById: ReadonlyMap<string, ParticipantView>
}) {
  const participant = participantById.get(player.sessionParticipantId)

  return (
    <li>
      <strong>
        {participant?.displayName ?? 'Không có dữ liệu người chơi'}
      </strong>

      <span>
        Trình độ: {participant?.skillLabel ?? 'Chưa có trình độ'}
      </span>

      <span>
        Trong phiên: {player.sessionMatchesPlayed} trận hoàn tất
      </span>

      <span>
        Điểm xếp hạng: {formatRating(player.ratingValue)} ·{' '}
        {ratingContext(player)}
      </span>

      <span>
        {participant?.waitingDuration === null ||
        participant?.waitingDuration === undefined
          ? 'Chưa có thời gian chờ'
          : `Chờ ${participant.waitingDuration}`}
      </span>
    </li>
  )
}

export function MatchmakingRecommendationDetails({
  recommendation,
  participantById,
}: {
  readonly recommendation: MatchRecommendationResponse
  readonly participantById: ReadonlyMap<string, ParticipantView>
}) {
  return (
    <>
      <div className="recommendation-teams">
        <div>
          <h5>
            Đội A · Tổng điểm xếp hạng{' '}
            {formatRating(recommendation.teamARatingTotal)}
          </h5>

          <ul>
            <RecommendationPlayer
              player={recommendation.teamA.slot1}
              participantById={participantById}
            />

            <RecommendationPlayer
              player={recommendation.teamA.slot2}
              participantById={participantById}
            />
          </ul>
        </div>

        <div>
          <h5>
            Đội B · Tổng điểm xếp hạng{' '}
            {formatRating(recommendation.teamBRatingTotal)}
          </h5>

          <ul>
            <RecommendationPlayer
              player={recommendation.teamB.slot1}
              participantById={participantById}
            />

            <RecommendationPlayer
              player={recommendation.teamB.slot2}
              participantById={participantById}
            />
          </ul>
        </div>
      </div>

      <RecommendationExplanation explanation={recommendation.explanation} />

      <p className="recommendation-note">
        Chênh lệch điểm xếp hạng giữa hai đội:{' '}
        <strong>{formatRating(recommendation.ratingDifference)}</strong>
      </p>

      <p className="recommendation-note">
        Ghép trận cân đội bằng điểm xếp hạng hiện tại. Trình độ Yếu, TB, Khá là
        thông tin hồ sơ ban đầu và có thể khác điểm xếp hạng sau khi người chơi
        đã có lịch sử thi đấu.
      </p>
    </>
  )
}
