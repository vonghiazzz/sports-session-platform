import { CollapsibleSection } from '../../components/CollapsibleSection'
import { useQueries, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import type {
  MatchResponse,
  PlayerRatingHistoryResponse,
  PlayerResponse,
  SessionParticipantResponse,
  SessionResponse,
  VenueResponse,
} from '../../api/contracts'
import { getPlayerRatingHistory } from '../../api/playerApi'
import { getSessionFinance } from '../../api/sessionFinanceApi'
import { statusLabel } from '../../lib/presentation'
import { buildSessionReportCsv } from './sessionReportExport'
import { composeSessionReport } from './sessionReportModel'
import './HostMatchResult.css'

function money(value: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value)
}

function dateTime(value: string | null): string {
  if (value === null) return '—'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime())
    ? '—'
    : new Intl.DateTimeFormat('vi-VN', {
        dateStyle: 'short',
        timeStyle: 'short',
      }).format(parsed)
}

function score(value: number | null): string {
  return value === null ? 'Chưa đủ dữ liệu' : `${value}/100`
}

function rating(value: number | null): string {
  if (value === null) return '—'
  return new Intl.NumberFormat('vi-VN', {
    maximumFractionDigits: 2,
  }).format(value)
}

function ratingDelta(value: number | null): string {
  if (value === null) return '—'
  const formatted = rating(Math.abs(value))
  return value > 0 ? `+${formatted}` : value < 0 ? `-${formatted}` : '0'
}

function statusText(value: SessionParticipantResponse['status']): string {
  switch (value) {
    case 'REGISTERED':
      return 'Đã đăng ký'
    case 'WAITING':
      return 'Đang chờ'
    case 'PLAYING':
      return 'Đang chơi'
    case 'PAUSED':
      return 'Tạm nghỉ'
    case 'LEFT':
      return 'Đã rời phiên'
  }
}

export function SessionReportPanel({
  session,
  venue,
  participants,
  players,
  matches,
  now,
  onClose,
}: {
  readonly session: SessionResponse
  readonly venue: VenueResponse
  readonly participants: readonly SessionParticipantResponse[]
  readonly players: readonly PlayerResponse[]
  readonly matches: readonly MatchResponse[]
  readonly now: Date
  readonly onClose: () => void
}) {
  const completedMatchParticipantIds = useMemo(
    () =>
      new Set(
        matches
          .filter((match) => match.status === 'COMPLETED')
          .flatMap((match) =>
            match.participants.map((assignment) => assignment.sessionParticipantId),
          ),
      ),
    [matches],
  )
  const ratedPlayerIds = useMemo(
    () =>
      [...new Set(
        participants
          .filter((participant) => completedMatchParticipantIds.has(participant.id))
          .map((participant) => participant.playerId),
      )],
    [completedMatchParticipantIds, participants],
  )

  const ratingQueries = useQueries({
    queries: ratedPlayerIds.map((playerId) => ({
      queryKey: [
        'sessionReportRatingHistory',
        playerId,
        session.sport,
        session.matchFormat,
      ] as const,
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        getPlayerRatingHistory(
          playerId,
          session.sport,
          session.matchFormat,
          signal,
        ),
      retry: false,
    })),
  })
  const financeQuery = useQuery({
    queryKey: ['sessionReportFinance', session.id] as const,
    queryFn: ({ signal }) => getSessionFinance(session.id, signal),
    retry: false,
  })

  const ratingHistories = new Map<string, PlayerRatingHistoryResponse>()
  ratedPlayerIds.forEach((playerId, index) => {
    const history = ratingQueries[index]?.data
    if (history !== undefined) ratingHistories.set(playerId, history)
  })
  const ratingHistoryComplete = ratingQueries.every((query) => query.isSuccess)
  const ratingHistoryPending = ratingQueries.some((query) => query.isPending)
  const ratingHistoryError = ratingQueries.some((query) => query.isError)

  const report = composeSessionReport({
    session,
    venue,
    participants,
    players,
    matches,
    ratingHistories,
    ratingHistoryComplete,
    finance: financeQuery.data ?? null,
    now,
  })

  function exportCsv() {
    const csv = buildSessionReportCsv(report)
    const url = URL.createObjectURL(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    )
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `session-report-${session.id}.csv`
    document.body.append(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="session-report-backdrop" role="presentation">
      <section
        className="session-report-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-report-heading"
      >
        <header className="session-report-header">
          <div>
            <p className="eyebrow">Báo cáo phiên</p>
            <h2 id="session-report-heading">Tổng kết phiên</h2>
            <p>
              {session.title} · {venue.name}
            </p>
          </div>
          <div className="session-report-actions">
            <button
              className="secondary-action-button"
              type="button"
              onClick={exportCsv}
            >
              Xuất CSV
            </button>
            <button
              className="secondary-action-button"
              type="button"
              onClick={() => window.print()}
            >
              In báo cáo
            </button>
            <button
              className="secondary-action-button"
              type="button"
              onClick={onClose}
            >
              Đóng
            </button>
          </div>
        </header>

        <div className="session-report-meta">
          <span>Trạng thái: <strong>{statusLabel(session.status)}</strong></span>
          <span>Bắt đầu: <strong>{dateTime(session.startedAt)}</strong></span>
          <span>Kết thúc: <strong>{dateTime(session.completedAt)}</strong></span>
        </div>

        <CollapsibleSection labelledBy="session-report-summary-heading" label="Tóm tắt vận hành"
        heading={<h3 id="session-report-summary-heading">Tóm tắt vận hành</h3>}>

          <div className="session-report-kpis">
            <article>
              <span>Người trong phiên</span>
              <strong>{report.participantCount}</strong>
              <small>{report.checkedInCount} đã điểm danh</small>
            </article>
            <article>
              <span>Chưa điểm danh</span>
              <strong>{report.notCheckedInCount}</strong>
              <small>{report.leftCount} đã rời phiên</small>
            </article>
            <article>
              <span>Trận hoàn tất</span>
              <strong>{report.completedMatchCount}</strong>
              <small>{report.cancelledMatchCount} hủy · {report.playingMatchCount} đang chơi</small>
            </article>
            <article>
              <span>Điểm công bằng</span>
              <strong>{score(report.fairness.fairnessScore)}</strong>
              <small>Chênh số trận: {report.fairness.matchCountSpread}</small>
            </article>
          </div>
        </CollapsibleSection>

        <CollapsibleSection labelledBy="session-report-attendance-heading" label="Điểm danh & tải chơi"
        heading={<h3 id="session-report-attendance-heading">Điểm danh & tải chơi</h3>}>

          <div className="session-report-table-wrap">
            <table className="session-report-table">
              <thead>
                <tr>
                  <th>Người chơi</th>
                  <th>Điểm danh</th>
                  <th>Trạng thái</th>
                  <th>Trận hoàn tất</th>
                </tr>
              </thead>
              <tbody>
                {report.attendance.map((item) => (
                  <tr key={item.sessionParticipantId}>
                    <td><strong>#{item.participantCode} {item.displayName}</strong></td>
                    <td>{item.checkedIn ? 'Có' : 'Chưa'}</td>
                    <td>{statusText(item.status)}</td>
                    <td>{item.completedMatches}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CollapsibleSection>

        <CollapsibleSection labelledBy="session-report-results-heading" label="Kết quả trận"
        heading={<h3 id="session-report-results-heading">Kết quả trận</h3>}>

          {report.matchResults.length === 0 ? (
            <p className="empty-panel">Chưa có trận hoàn tất.</p>
          ) : (
            <div className="session-report-table-wrap">
              <table className="session-report-table host-match-result-table" aria-label="Kết quả trận đã hoàn tất">
                <thead>
                  <tr>
                    <th>Hoàn tất</th>
                    <th>Đội A</th>
                    <th>Đội B</th>
                    <th>Kết quả</th>
                  </tr>
                </thead>
                <tbody>
                  {report.matchResults.map((match) => (
                    <tr key={match.matchId}>
                      <td>{dateTime(match.completedAt)}</td>
                      <td>
                        <strong className="host-match-result-side">
                          Đội A{match.winnerTeam === 'A' ? ' — Thắng' : match.winnerTeam === 'B' ? ' — Thua' : ''}
                        </strong>
                        <span>{match.teamA.join(', ') || 'Chưa có dữ liệu người chơi'}</span>
                      </td>
                      <td>
                        <strong className="host-match-result-side">
                          Đội B{match.winnerTeam === 'B' ? ' — Thắng' : match.winnerTeam === 'A' ? ' — Thua' : ''}
                        </strong>
                        <span>{match.teamB.join(', ') || 'Chưa có dữ liệu người chơi'}</span>
                      </td>
                      <td>
                        <strong className="host-match-result-side">
                          {match.winnerTeam === 'A' ? 'Đội A thắng · Đội B thua'
                            : match.winnerTeam === 'B' ? 'Đội B thắng · Đội A thua'
                              : 'Chưa xác định kết quả'}
                        </strong>
                        {match.teamAScore !== null && match.teamBScore !== null && (
                          <span>Tỷ số A–B: {match.teamAScore}–{match.teamBScore}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CollapsibleSection>

        <CollapsibleSection labelledBy="session-report-rating-heading" label="Thay đổi điểm xếp hạng"
        heading={<div className="session-report-section-heading">
            <h3 id="session-report-rating-heading">Thay đổi điểm xếp hạng</h3>
            {ratingHistoryPending && <span>Đang tải lịch sử điểm xếp hạng…</span>}
          </div>}>
          {ratingHistoryError && (
            <p className="action-feedback" role="status">
              Một phần lịch sử điểm xếp hạng không tải được; các dòng thiếu dữ liệu được để trống.
            </p>
          )}
          <div className="session-report-table-wrap">
            <table className="session-report-table">
              <thead>
                <tr>
                  <th>Người chơi</th>
                  <th>Trận có xếp hạng</th>
                  <th>Trước</th>
                  <th>Sau</th>
                  <th>Thay đổi</th>
                </tr>
              </thead>
              <tbody>
                {report.ratingChanges.map((item) => (
                  <tr key={item.sessionParticipantId}>
                    <td><strong>#{item.participantCode} {item.displayName}</strong></td>
                    <td>{item.ratedMatchCount}</td>
                    <td>{rating(item.beforeRating)}</td>
                    <td>{rating(item.afterRating)}</td>
                    <td>{ratingDelta(item.delta)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CollapsibleSection>

        <CollapsibleSection labelledBy="session-report-fairness-heading" label="Công bằng & mức tải thi đấu"
        heading={<h3 id="session-report-fairness-heading">Công bằng & mức tải thi đấu</h3>}>

          <div className="session-report-kpis">
            <article>
              <span>Công bằng</span>
              <strong>{score(report.fairness.fairnessScore)}</strong>
            </article>
            <article>
              <span>Cân bằng tải chơi</span>
              <strong>{score(report.fairness.workloadBalanceScore)}</strong>
            </article>
            <article>
              <span>Đa dạng ghép</span>
              <strong>{score(report.fairness.diversityScore)}</strong>
            </article>
            <article>
              <span>Chờ P95*</span>
              <strong>{report.fairness.waitP95Minutes} phút</strong>
            </article>
          </div>
          <p className="session-report-note">
            * Thời gian chờ là số ước tính theo cùng phương pháp của phần phân tích công bằng.
          </p>
        </CollapsibleSection>

        <CollapsibleSection labelledBy="session-report-finance-heading" label="Tài chính & cầu"
        heading={<h3 id="session-report-finance-heading">Tài chính & cầu</h3>}>

          {financeQuery.isPending ? (
            <p>Đang tải tài chính…</p>
          ) : financeQuery.isError || report.finance === null ? (
            <p className="action-feedback" role="status">
              Chưa thể tải dữ liệu tài chính cho báo cáo này.
            </p>
          ) : (
            <>
              <div className="session-report-kpis">
                <article>
                  <span>Tổng thu</span>
                  <strong>{money(report.finance.participantRevenue)}</strong>
                </article>
                <article>
                  <span>Tổng chi</span>
                  <strong>{money(report.finance.totalExpense)}</strong>
                </article>
                <article>
                  <span>Tiền cầu</span>
                  <strong>{money(report.finance.shuttleCost)}</strong>
                </article>
                <article>
                  <span>Còn lại / lãi</span>
                  <strong>{money(report.finance.netAmount)}</strong>
                </article>
              </div>
              <div className="session-report-table-wrap">
                <table className="session-report-table">
                  <thead>
                    <tr>
                      <th>Loại cầu</th>
                      <th>Đã dùng</th>
                      <th>Tồn đầu/cuối</th>
                      <th>Chi phí</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.finance.shuttleItems.length === 0 ? (
                      <tr>
                        <td colSpan={4}>Chưa có chi phí cầu.</td>
                      </tr>
                    ) : (
                      report.finance.shuttleItems.map((item) => (
                        <tr key={item.id}>
                          <td>{item.name}</td>
                          <td>
                            {item.usedPieces === null
                              ? `${item.quantity} ống`
                              : `${item.usedPieces} trái`}
                          </td>
                          <td>
                            {typeof item.openingPieces === 'number' &&
                            typeof item.closingPieces === 'number'
                              ? `${item.openingPieces} → ${item.closingPieces} trái`
                              : '—'}
                          </td>
                          <td>{money(item.totalCost)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CollapsibleSection>

        {!report.ratingHistoryComplete && !ratingHistoryPending && (
          <p className="session-report-note">
            Lịch sử điểm xếp hạng chưa đầy đủ; CSV và bản in phản ánh đúng dữ liệu hiện tải được.
          </p>
        )}
      </section>
    </div>
  )
}
