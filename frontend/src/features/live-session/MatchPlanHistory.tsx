import { useMemo, useState } from 'react'
import type { MatchPlanResponse, MatchResponse } from '../../api/contracts'
import type {
  CourtView,
  LiveSessionModel,
  MatchView,
  ParticipantView,
} from './liveSessionModel'
import { MatchPlanEditor } from './MatchPlanQueue'
import { matchPlanStartReason } from './matchPlanReadiness'
import {
  useCreatePlannedMatchPlan,
  useMatchPlanActions,
} from './useMatchPlanActions'
import { useMatchLifecycleActions } from './useManualMatchActions'
import { MATCH_ACTION_LABELS, formatVietnamDateTime } from '../../lib/presentation'
import { indexHistoryMatches, linkedHistoryMatch, projectHistoryResult } from './matchPlanHistoryResult'
import './MatchPlanHistoryResult.css'

const STATUS_LABELS: Readonly<Record<MatchPlanResponse['status'], string>> = {
  PLANNED: 'Đã sắp',
  QUEUED: 'Trong hàng đợi',
  STARTED: 'Đã bắt đầu',
  CANCELLED: 'Đã hủy',
}

function playerLabel(
  participantId: string,
  participantById: ReadonlyMap<string, ParticipantView>,
) {
  const participant = participantById.get(participantId)
  return participant === undefined
    ? 'Không có dữ liệu người chơi'
    : `#${participant.participantCode} ${participant.displayName}`
}

function ActualMatchResult({ match, participantById }: {
  readonly match: MatchResponse
  readonly participantById: ReadonlyMap<string, ParticipantView>
}) {
  const result = projectHistoryResult(match, participantById)
  if (!result) {
    return <p className="match-plan-history-note">Không đủ dữ liệu kết quả hoặc đội hình thực tế.</p>
  }

  return (
    <section className="match-plan-history-result" aria-label="Kết quả trận thực tế">
      <h3>Kết quả trận thực tế</h3>
      <div className="match-plan-history-result-teams">
        {([result.winner, result.loser] as const).map(side => (
          <div className="match-plan-history-result-team" key={side}>
            <strong>Đội {side} — {side === result.winner ? 'Thắng' : 'Thua'}</strong>
            <ul>{result.teams[side].map(member => <li key={member.id}>{member.label}</li>)}</ul>
          </div>
        ))}
      </div>
      {result.score ? (
        <p className="match-plan-history-result-score">Tỷ số A–B: {result.score.a}–{result.score.b}</p>
      ) : (
        <p className="match-plan-history-note">
          {result.scoreState === 'ABSENT' ? 'Chưa nhập tỷ số' : 'Tỷ số không đầy đủ hoặc không hợp lệ'}
        </p>
      )}
    </section>
  )
}

function HistoryPlanCard({
  plan,
  linkedMatch,
  sessionId,
  sessionStatus,
  courts,
  participantById,
  participants,
}: {
  readonly plan: MatchPlanResponse
  readonly linkedMatch: MatchResponse | null
  readonly sessionId: string
  readonly sessionStatus: LiveSessionModel['header']['status']
  readonly courts: readonly CourtView[]
  readonly participantById: ReadonlyMap<string, ParticipantView>
  readonly participants: readonly ParticipantView[]
}) {
  const actions = useMatchPlanActions(sessionId, plan.id)
  const [editing, setEditing] = useState(false)
  const court = courts.find(
    (candidate) => candidate.sessionCourtId === plan.sessionCourtId,
  )
  const assignments = [...plan.participants].sort((left, right) => {
    const team = left.teamSide.localeCompare(right.teamSide)
    return team !== 0 ? team : left.teamSlot - right.teamSlot
  })
  const startReason =
    (plan.status === 'PLANNED' || plan.status === 'QUEUED') && court
      ? matchPlanStartReason(
          plan,
          court,
          sessionStatus,
          participantById,
        )
      : null
  const canMutate = plan.status === 'PLANNED' || plan.status === 'QUEUED'

  return (
    <article className="match-plan-history-card">
      <header>
        <div>
          <span className={`match-plan-history-status status-${plan.status.toLowerCase()}`}>
            {STATUS_LABELS[plan.status]}
          </span>
          <strong>{court?.name ?? 'Sân không xác định'}</strong>
        </div>
        <small>
          {plan.status === 'QUEUED' && plan.queuePosition !== null
            ? `Vị trí hàng đợi: ${plan.queuePosition}`
            : new Date(plan.createdAt).toLocaleString('vi-VN')}
        </small>
      </header>

      {linkedMatch?.status === 'COMPLETED' && <p className="match-plan-history-note">Đội hình đã sắp</p>}
      <div className="match-plan-history-lineup">
        {assignments.map((assignment) => (
          <div key={assignment.id}>
            <span>{`${assignment.teamSide}${assignment.teamSlot}`}</span>
            <strong>
              {playerLabel(assignment.sessionParticipantId, participantById)}
            </strong>
          </div>
        ))}
      </div>

      {plan.status === 'STARTED' && (
        linkedMatch?.status === 'COMPLETED' ? (
          <ActualMatchResult match={linkedMatch} participantById={participantById} />
        ) : (
          <p className="match-plan-history-note">
            {linkedMatch === null ? 'Chưa xác định được trận thực tế liên kết'
              : linkedMatch.status === 'CANCELLED' ? 'Trận thực tế đã hủy'
                : 'Trận thực tế chưa có kết quả'}
          </p>
        )
      )}

      {canMutate && (
        <>
          <div className="match-plan-history-controls">
            <label>
              <span>Sân</span>
              <select
                value={plan.sessionCourtId}
                disabled={actions.isPending}
                onChange={(event) => {
                  const targetSessionCourtId = event.target.value
                  if (targetSessionCourtId !== plan.sessionCourtId) {
                    void actions.execute({
                      type: 'MOVE',
                      targetSessionCourtId,
                    })
                  }
                }}
              >
                {courts.map((candidate) => (
                  <option
                    key={candidate.sessionCourtId}
                    value={candidate.sessionCourtId}
                  >
                    {candidate.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="action-area">
              {plan.status === 'PLANNED' && (
                <button
                  className="secondary-action-button"
                  type="button"
                  disabled={actions.isPending || sessionStatus !== 'IN_PROGRESS'}
                  onClick={() => void actions.execute({ type: 'ENQUEUE' })}
                >
                  {actions.pendingAction === 'ENQUEUE'
                    ? 'Đang thêm…'
                    : 'Thêm vào hàng đợi'}
                </button>
              )}
              <button
                className="primary-action-button"
                type="button"
                disabled={actions.isPending || startReason !== null}
                title={startReason ?? undefined}
                onClick={() => void actions.execute({ type: 'START' })}
              >
                {actions.pendingAction === 'START'
                  ? 'Đang bắt đầu…'
                  : 'Bắt đầu'}
              </button>
              <button
                className="secondary-action-button"
                type="button"
                disabled={actions.isPending}
                onClick={() => setEditing((current) => !current)}
              >
                {editing ? 'Đóng sửa' : 'Sửa 4 người'}
              </button>
              <button
                className="danger-action-button"
                type="button"
                disabled={actions.isPending}
                onClick={() => void actions.execute({ type: 'CANCEL' })}
              >
                Hủy
              </button>
            </div>
          </div>

          {startReason !== null && (
            <p className="match-plan-history-note">
              Chưa thể bắt đầu: {startReason}.
            </p>
          )}

          {editing && (
            <MatchPlanEditor
              participants={participants}
              initialPlan={plan}
              pending={actions.isPending}
              submitLabel="Lưu thay đổi"
              allowFuturePlanning={plan.status === 'PLANNED'}
              onSubmit={async (request) => {
                const ok = await actions.execute({ type: 'EDIT', request })
                if (ok) setEditing(false)
                return ok
              }}
              onClose={() => setEditing(false)}
            />
          )}
        </>
      )}

      {actions.errorMessage && (
        <p className="action-feedback" role="alert">
          {actions.errorMessage}
        </p>
      )}
    </article>
  )
}

function CreatedMatchHistoryCard({
  match,
  sessionId,
  sessionStatus,
}: {
  readonly match: MatchView
  readonly sessionId: string
  readonly sessionStatus: LiveSessionModel['header']['status']
}) {
  const actions = useMatchLifecycleActions(sessionId, match.id)
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const members = [...match.teamA, ...match.teamB]

  return (
    <article className="match-plan-history-card">
      <header>
        <div>
          <span className="match-plan-history-status status-planned">
            Đã tạo trực tiếp
          </span>
          <strong>{match.courtName}</strong>
          <span className="source-label">{match.sourceLabel}</span>
        </div>
        <small>Tạo lúc {match.createdAtLabel}</small>
      </header>
      <div className="match-plan-history-lineup">
        {members.map((member) => (
          <div key={member.slotLabel}>
            <span>{member.slotLabel}</span>
            <strong>{member.displayName}</strong>
          </div>
        ))}
      </div>
      {sessionStatus !== 'IN_PROGRESS' && (
        <p className="match-plan-history-note">
          Trận này chỉ có thể bắt đầu khi phiên đang diễn ra.
        </p>
      )}
      <div className="action-area">
        {sessionStatus === 'IN_PROGRESS' && (
          <button
            className="primary-action-button"
            type="button"
            disabled={actions.isPending || confirmingCancel}
            onClick={() => void actions.execute({ type: 'START' })}
          >
            {actions.pendingAction === 'START'
              ? MATCH_ACTION_LABELS.START.pending
              : MATCH_ACTION_LABELS.START.idle}
          </button>
        )}
        {!confirmingCancel && (
          <button
            className="danger-action-button"
            type="button"
            disabled={actions.isPending}
            onClick={() => setConfirmingCancel(true)}
          >
            {MATCH_ACTION_LABELS.CANCEL.idle}
          </button>
        )}
      </div>
      {confirmingCancel && (
        <div className="cancel-confirmation">
          <p>Hủy trận đã tạo này?</p>
          <div className="action-area">
            <button
              className="danger-action-button"
              type="button"
              disabled={actions.isPending}
              onClick={() => void actions.execute({ type: 'CANCEL' })}
            >
              {actions.pendingAction === 'CANCEL'
                ? MATCH_ACTION_LABELS.CANCEL.pending
                : 'Xác nhận hủy'}
            </button>
            <button
              className="secondary-action-button"
              type="button"
              disabled={actions.isPending}
              onClick={() => setConfirmingCancel(false)}
            >
              Giữ trận đấu
            </button>
          </div>
        </div>
      )}
      {actions.errorMessage && (
        <p className="action-feedback" role="alert">
          {actions.errorMessage}
        </p>
      )}
    </article>
  )
}

export function MatchPlanHistory({
  sessionId,
  sessionStatus,
  courts,
  participants,
  plans,
  createdMatches,
  matches,
  unlinkedCompletedMatches,
  onClose,
}: {
  readonly sessionId: string
  readonly sessionStatus: LiveSessionModel['header']['status']
  readonly courts: readonly CourtView[]
  readonly participants: readonly ParticipantView[]
  readonly plans: readonly MatchPlanResponse[]
  readonly createdMatches: readonly MatchView[]
  readonly matches: readonly MatchResponse[]
  readonly unlinkedCompletedMatches: readonly MatchResponse[]
  readonly onClose: () => void
}) {
  const [creating, setCreating] = useState(false)
  const [createCourtId, setCreateCourtId] = useState(
    courts[0]?.sessionCourtId ?? '',
  )
  const createAction = useCreatePlannedMatchPlan(sessionId, createCourtId)
  const participantById = useMemo(
    () =>
      new Map(
        participants.map((participant) => [
          participant.sessionParticipantId,
          participant,
        ]),
      ),
    [participants],
  )
  const matchById = useMemo(() => indexHistoryMatches(sessionId, matches), [sessionId, matches])
  const orderedPlans = useMemo(
    () =>
      [...plans].sort(
        (left, right) =>
          new Date(right.createdAt).getTime() -
          new Date(left.createdAt).getTime(),
      ),
    [plans],
  )
  const planningOpen =
    sessionStatus === 'PLANNED' || sessionStatus === 'IN_PROGRESS'

  return (
    <div className="match-plan-history-backdrop" role="presentation">
      <section
        className="match-plan-history-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="match-plan-history-title"
      >
        <header className="match-plan-history-header">
          <div>
            <p className="eyebrow">Điều phối trước nhiều trận</p>
            <h2 id="match-plan-history-title">Lịch sử sắp trận</h2>
            <p>
              Sắp trước toàn bộ trận ở trạng thái “Đã sắp”, sau đó mới đưa vào
              hàng đợi hoặc bắt đầu khi cần.
            </p>
          </div>
          <button
            className="secondary-action-button"
            type="button"
            onClick={onClose}
          >
            Đóng
          </button>
        </header>

        <div className="match-plan-history-create">
          <label>
            <span>Sân dự kiến</span>
            <select
              value={createCourtId}
              disabled={!planningOpen || creating || courts.length === 0}
              onChange={(event) => setCreateCourtId(event.target.value)}
            >
              {courts.map((court) => (
                <option key={court.sessionCourtId} value={court.sessionCourtId}>
                  {court.name}
                </option>
              ))}
            </select>
          </label>
          <button
            className="primary-action-button"
            type="button"
            disabled={!planningOpen || createCourtId === ''}
            onClick={() => setCreating(true)}
          >
            + Sắp trận mới
          </button>
        </div>

        {creating && (
          <MatchPlanEditor
            participants={participants}
            pending={createAction.isPending}
            submitLabel="Lưu vào lịch sắp trận"
            allowFuturePlanning
            onSubmit={async (request) => {
              const ok = await createAction.execute(request)
              if (ok) setCreating(false)
              return ok
            }}
            onClose={() => setCreating(false)}
          />
        )}

        {createAction.errorMessage && (
          <p className="action-feedback" role="alert">
            {createAction.errorMessage}
          </p>
        )}

        {orderedPlans.length === 0 && createdMatches.length === 0 && unlinkedCompletedMatches.length === 0 ? (
          <p className="empty-panel">Chưa có kế hoạch trận nào.</p>
        ) : (
          <div className="match-plan-history-list">
            {orderedPlans.map((plan) => (
              <HistoryPlanCard
                key={plan.id}
                plan={plan}
                linkedMatch={linkedHistoryMatch(sessionId, plan, matchById)}
                sessionId={sessionId}
                sessionStatus={sessionStatus}
                courts={courts}
                participantById={participantById}
                participants={participants}
              />
            ))}
            {unlinkedCompletedMatches.map(match => (
              <article key={'actual-' + match.id} className="match-plan-history-card">
                <header>
                  <div>
                    <span className="match-plan-history-status status-started">Trận thực tế đã kết thúc</span>
                    <strong>{courts.find(court => court.sessionCourtId === match.sessionCourtId)?.name ?? 'Sân không xác định'}</strong>
                  </div>
                  {match.completedAt && <small>{formatVietnamDateTime(match.completedAt)}</small>}
                </header>
                <p className="match-plan-history-note">Chưa liên kết kế hoạch sắp trận</p>
                <ActualMatchResult match={match} participantById={participantById} />
              </article>
            ))}
            {createdMatches.map((match) => (
              <CreatedMatchHistoryCard
                key={match.id}
                match={match}
                sessionId={sessionId}
                sessionStatus={sessionStatus}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
