import { CollapsibleSection } from '../../components/CollapsibleSection'
import type {
  MatchResponse,
  PlayerResponse,
  SessionParticipantResponse,
} from '../../api/contracts'
import { composeFairPlayAnalytics } from './fairPlayAnalyticsModel'

function minutes(value: number): string {
  if (value < 1) return '< 1 phút'
  return `${Math.round(value)} phút`
}

function scoreTone(value: number | null): string {
  if (value === null) return 'neutral'
  if (value >= 80) return 'good'
  if (value >= 60) return 'warning'
  return 'attention'
}

function scoreText(value: number | null): string {
  return value === null ? 'Chưa đủ dữ liệu' : `${value}/100`
}

export function FairPlayAnalyticsPanel({
  participants,
  players,
  matches,
  now = new Date(),
}: {
  readonly participants: readonly SessionParticipantResponse[]
  readonly players: readonly PlayerResponse[]
  readonly matches: readonly MatchResponse[]
  readonly now?: Date
}) {
  const analytics = composeFairPlayAnalytics(participants, players, matches, now)

  return (
    <CollapsibleSection id="fair-play-panel" className="fair-play-panel" labelledBy="fair-play-heading" label="Công bằng & tải chơi"
        heading={<div className="fair-play-heading">
        <div>
          <p className="eyebrow">Theo dõi công bằng</p>
          <h2 id="fair-play-heading">Công bằng & tải chơi</h2>
          <p>
            Dùng dữ liệu trận đã bắt đầu để phát hiện người chơi bị lệch số trận,
            chờ lâu hoặc lặp đồng đội/đối thủ quá nhiều.
          </p>
        </div>
        <span className={`fairness-score ${scoreTone(analytics.fairnessScore)}`}>
          <small>Điểm công bằng</small>
          <strong>{scoreText(analytics.fairnessScore)}</strong>
        </span>
      </div}>
>

      <div className="fair-play-kpis" aria-label="Tóm tắt công bằng">
        <article>
          <span>Chênh lệch số trận</span>
          <strong>{analytics.matchCountSpread}</strong>
          <small>{analytics.matchCountMin}–{analytics.matchCountMax} trận/người</small>
        </article>
        <article>
          <span>Chờ ước tính P50</span>
          <strong>{minutes(analytics.waitP50Minutes)}</strong>
          <small>Trung vị tổng thời gian chờ</small>
        </article>
        <article>
          <span>Chờ ước tính P95</span>
          <strong>{minutes(analytics.waitP95Minutes)}</strong>
          <small>Nhóm chờ lâu cần người tổ chức chú ý</small>
        </article>
        <article>
          <span>Cân bằng tải chơi</span>
          <strong>{scoreText(analytics.workloadBalanceScore)}</strong>
          <small>Độ đều số trận đã hoàn tất</small>
        </article>
        <article>
          <span>Đa dạng ghép trận</span>
          <strong>{scoreText(analytics.diversityScore)}</strong>
          <small>Ít lặp đồng đội/đối thủ hơn là tốt hơn</small>
        </article>
      </div>

      {analytics.players.length === 0 ? (
        <p className="fair-play-empty">Chưa có người chơi điểm danh để phân tích.</p>
      ) : (
        <div className="fair-play-table-wrap">
          <table className="fair-play-table">
            <thead>
              <tr>
                <th>Người chơi</th>
                <th>Trận</th>
                <th>Phút chơi*</th>
                <th>Tổng chờ*</th>
                <th>Chờ TB*</th>
                <th>Đồng đội</th>
                <th>Đối thủ</th>
              </tr>
            </thead>
            <tbody>
              {analytics.players.map((player) => (
                <tr key={player.sessionParticipantId}>
                  <td><strong>#{player.participantCode} {player.displayName}</strong></td>
                  <td>{player.matchesPlayed}</td>
                  <td>{minutes(player.estimatedMinutesPlayed)}</td>
                  <td>{minutes(player.estimatedTotalWaitingMinutes)}</td>
                  <td>{minutes(player.estimatedAverageWaitingMinutes)}</td>
                  <td>
                    {player.uniqueTeammates} khác nhau
                    {player.repeatedTeammateCount > 0 ? ` • ${player.repeatedTeammateCount} lặp` : ''}
                  </td>
                  <td>
                    {player.uniqueOpponents} khác nhau
                    {player.repeatedOpponentCount > 0 ? ` • ${player.repeatedOpponentCount} lặp` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <details className="fair-play-methodology">
        <summary>Cách tính và giới hạn dữ liệu</summary>
        <p>{analytics.methodology}</p>
        <p>
          * “Phút chơi” và “thời gian chờ” là số ước tính từ timestamp hiện có;
          hệ thống chưa lưu từng khoảng chờ lịch sử thành sự kiện riêng. Vì vậy các số
          này dùng để so sánh tải chơi trong cùng phiên, không phải bảng chấm công tuyệt đối.
        </p>
      </details>
    </CollapsibleSection>
  )
}
