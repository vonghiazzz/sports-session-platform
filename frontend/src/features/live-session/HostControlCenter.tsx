import { CollapsibleSection } from '../../components/CollapsibleSection'
import { useQuery } from '@tanstack/react-query'
import type { MatchPlanResponse } from '../../api/contracts'
import { getSessionTurnCalls } from '../../api/liveSessionApi'
import { getSessionFinance } from '../../api/sessionFinanceApi'
import { statusLabel } from '../../lib/presentation'
import { composeHostControlCenterSummary } from './hostControlCenterModel'
import type { LiveSessionModel } from './liveSessionModel'
import { LIVE_SESSION_POLL_INTERVAL_MS } from './useLiveSessionData'

function money(value: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value)
}

function jumpTo(id: string) {
  const target = document.getElementById(id)
  target?.querySelector<HTMLButtonElement>(':scope > .section-disclosure-header > button[aria-expanded="false"]')?.click()
  target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

export function HostControlCenter({
  sessionId,
  model,
  matchPlans,
  onOpenFinance,
  onOpenHistory,
  onOpenAudit,
}: {
  readonly sessionId: string
  readonly model: LiveSessionModel
  readonly matchPlans: readonly MatchPlanResponse[]
  readonly onOpenFinance: () => void
  readonly onOpenHistory: () => void
  readonly onOpenAudit: () => void
}) {
  const turnCalls = useQuery({
    queryKey: ['sessionTurnCalls', sessionId],
    queryFn: ({ signal }) => getSessionTurnCalls(sessionId, signal),
    retry: false,
    refetchInterval:
      model.header.status === 'IN_PROGRESS' ? LIVE_SESSION_POLL_INTERVAL_MS : false,
  })
  const finance = useQuery({
    queryKey: ['sessionFinance', sessionId],
    queryFn: ({ signal }) => getSessionFinance(sessionId, signal),
    retry: false,
    staleTime: 30_000,
  })
  const summary = composeHostControlCenterSummary(
    model,
    matchPlans,
    turnCalls.data,
    finance.data,
  )
  const hasException =
    summary.overdueTurnCallCount > 0 ||
    summary.unacknowledgedTurnCalls.length > 0 ||
    summary.unavailableCourtCount > 0

  return (
    <CollapsibleSection className="host-control-center" labelledBy="host-control-center-heading" label="Trung tâm điều hành"
        heading={<div className="host-control-center-heading">
        <div>
          <p className="eyebrow">Điều hành nhanh</p>
          <h2 id="host-control-center-heading">Trung tâm điều hành</h2>
          <p className="host-control-center-subtitle">
            {hasException
              ? 'Có mục cần người tổ chức chú ý trước khi tiếp tục xếp sân.'
              : 'Phiên đang ổn định. Các chỉ số quan trọng được gom tại đây.'}
          </p>
        </div>
        <span className={`control-center-health${hasException ? ' attention' : ''}`}>
          {hasException ? 'Cần chú ý' : 'Ổn định'}
        </span>
      </div>}>

      <div className="control-center-metrics" aria-label="Tóm tắt vận hành">
        <article>
          <span>Sân đang chơi</span>
          <strong>{summary.activeCourtCount}</strong>
          <small>{summary.availableCourtCount} sân đang trống</small>
        </article>
        <article>
          <span>Người đang chờ</span>
          <strong>{summary.waitingCount}</strong>
          <small>{summary.playingCount} người đang chơi</small>
        </article>
        <article>
          <span>Chưa xác nhận</span>
          <strong>{summary.unacknowledgedTurnCalls.length}</strong>
          <small>{summary.overdueTurnCallCount} quá hạn</small>
        </article>
        <article>
          <span>Trận đã lên kế hoạch</span>
          <strong>{summary.plannedMatchCount}</strong>
          <small>
            {summary.nextQueuedMatch === null
              ? 'Chưa có trận trong hàng đợi'
              : `${summary.nextQueuedMatch.courtName} • vị trí ${summary.nextQueuedMatch.queuePosition}`}
          </small>
        </article>
        <article>
          <span>Tài chính tạm tính</span>
          <strong>{summary.finance === null ? '—' : money(summary.finance.netAmount)}</strong>
          <small>
            {summary.finance === null
              ? 'Đang tải dữ liệu tài chính'
              : `Thu ${money(summary.finance.participantRevenue)} • Chi ${money(summary.finance.totalExpense)}`}
          </small>
        </article>
      </div>

      <div className="control-center-details">
        <div className="control-center-column">
          <h3>Gọi vào sân</h3>
          {summary.callingMatches.length === 0 ? (
            <p className="control-center-empty">Chưa có lệnh gọi vào sân.</p>
          ) : (
            <ul className="control-center-current-matches">
              {summary.callingMatches.map((match) => (
                <li key={match.matchId}>
                  <strong>{match.courtName} • {match.acknowledgedCount}/{match.totalCount}</strong>
                  <ul>
                    {match.participants.map((participant) => (
                      <li key={participant.id}>
                        {participant.playerDisplayName} — {
                          participant.state === 'ARRIVED' ? 'Đã vào sân'
                            : participant.state === 'ACKNOWLEDGED' ? 'Đã thấy'
                              : participant.state === 'OVERDUE' ? 'Quá hạn'
                                : 'Chưa xác nhận'
                        }
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
          <p className="control-center-empty">
            Xác nhận thay và gửi lại thông báo đang chờ phê duyệt Host Capability.
          </p>
        </div>

        <div className="control-center-column">
          <h3>Cần xử lý</h3>
          {summary.unacknowledgedTurnCalls.length === 0 && summary.unavailableCourtCount === 0 ? (
            <p className="control-center-empty">Không có cảnh báo vận hành.</p>
          ) : (
            <ul className="control-center-alerts">
              {summary.unacknowledgedTurnCalls.slice(0, 4).map((call) => (
                <li key={call.id} className={call.status === 'OVERDUE' ? 'urgent' : ''}>
                  <strong>{call.playerDisplayName}</strong>
                  <span>
                    {call.status === 'OVERDUE' ? 'Quá hạn xác nhận' : 'Chưa xác nhận'}
                    {call.courtName ? ` • ${call.courtName}` : ''}
                  </span>
                </li>
              ))}
              {summary.unavailableCourtCount > 0 && (
                <li>
                  <strong>{summary.unavailableCourtCount} sân không khả dụng</strong>
                  <span>Kiểm tra trạng thái sân trước khi xếp trận tiếp theo.</span>
                </li>
              )}
            </ul>
          )}
        </div>

        <div className="control-center-column">
          <h3>Chờ lâu nhất</h3>
          {summary.longestWaiting.length === 0 ? (
            <p className="control-center-empty">Không có người chơi đang chờ.</p>
          ) : (
            <ol className="control-center-waiting">
              {summary.longestWaiting.map((participant) => (
                <li key={participant.sessionParticipantId}>
                  <span>#{participant.participantCode} {participant.displayName}</span>
                  <strong>{participant.waitingDuration ?? 'Thiếu dữ liệu chờ'}</strong>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="control-center-column">
          <h3>Đang thi đấu</h3>
          {summary.currentMatches.length === 0 ? (
            <p className="control-center-empty">Chưa có trận đang diễn ra.</p>
          ) : (
            <ul className="control-center-current-matches">
              {summary.currentMatches.map((match) => (
                <li key={match.matchId}>{match.courtName}</li>
              ))}
            </ul>
          )}
          <p className="control-center-session-status">
            <strong>{`Trạng thái: ${statusLabel(model.header.status)}`}</strong>
          </p>
        </div>
      </div>

      <div className="control-center-actions" aria-label="Thao tác nhanh">
        <button type="button" onClick={() => jumpTo('court-board')}>Bảng sân</button>
        <button type="button" onClick={() => jumpTo('participants-panel')}>Người chơi</button>
        <button type="button" onClick={onOpenHistory}>Xem kế hoạch</button>
        <button type="button" onClick={() => jumpTo('fair-play-panel')}>Công bằng</button>
        <button type="button" onClick={onOpenAudit}>Nhật ký</button>
        <button type="button" onClick={onOpenFinance}>Tài chính</button>
      </div>
    </CollapsibleSection>
  )
}
