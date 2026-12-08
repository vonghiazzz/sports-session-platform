import { CollapsibleSection } from '../../components/CollapsibleSection'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  composeLiveSessionModel,
  type CourtView,
  type LiveSessionModel,
  type MatchView,
  type ParticipantView,
} from './liveSessionModel'
import '../host-controls.css'
import './LiveSessionPage.css'
import {
  useLiveSessionData,
  type LiveSessionDataState,
} from './useLiveSessionData'
import {
  useParticipantAction,
  useSessionCourtAction,
  type ParticipantAction,
  type SessionCourtAction,
} from './useLiveSessionActions'
import { useMatchLifecycleActions } from './useManualMatchActions'
import {
  useSessionLifecycleActions,
  type SessionLifecycleAction,
} from './useSessionLifecycleActions'
import {
  COURT_ACTION_LABELS,
  MATCH_ACTION_LABELS,
  matchFormatLabel,
  PARTICIPANT_ACTION_LABELS,
  SESSION_ACTION_LABELS,
  sportLabel,
  statusLabel,
} from '../../lib/presentation'
import { LiveAddCourt, LiveAddPlayer } from './LiveSessionAdditions'
import { ParticipantSkillEditor } from './ParticipantSkillEditor'
import { filterParticipantsByName } from './peopleOperations'
import { sortPlayersByName } from '../../lib/playerNameOrder'
import { useCourtVisibility } from './useCourtVisibility'
import type {
  MatchResponse,
  MatchPlanResponse,
  PlayerResponse,
  SessionParticipantResponse,
} from '../../api/contracts'
import { MatchmakingRecommendation } from './MatchmakingRecommendation'
import { MatchPlanQueue } from './MatchPlanQueue'
import { MatchPlanHistory } from './MatchPlanHistory'
import { unlinkedCompletedHistoryMatches } from './matchPlanHistoryResult'
import { BuddyPairControls } from './BuddyPairControls'
import {
  useBuddyPairActions,
  type BuddyPairActions,
} from './useBuddyPairActions'
import { ParticipantPersonalLinkAction } from './ParticipantPersonalLinkAction'
import { HostTurnCallPanel } from './HostTurnCallPanel'
import { SessionAuditPanel } from './SessionAuditPanel'
import { SessionFinancePanel } from './SessionFinancePanel'
import { ConnectivityStatusBanner } from '../../components/ConnectivityStatusBanner'
import { HostControlCenter } from './HostControlCenter'
import { FairPlayAnalyticsPanel } from './FairPlayAnalyticsPanel'
import { SessionReportPanel } from './SessionReportPanel'

function isSessionMutable(status: LiveSessionModel['header']['status']) {
  return status === 'PLANNED' || status === 'IN_PROGRESS'
}

function availableParticipantActions(
  participantStatus: ParticipantView['status'],
  sessionStatus: LiveSessionModel['header']['status'],
): readonly ParticipantAction[] {
  if (!isSessionMutable(sessionStatus)) {
    return []
  }
  switch (participantStatus) {
    case 'REGISTERED':
      return sessionStatus === 'IN_PROGRESS'
        ? ['CHECK_IN', 'LEAVE']
        : ['LEAVE']
    case 'WAITING':
      return ['PAUSE', 'LEAVE']
    case 'PAUSED':
      return ['RESUME', 'LEAVE']
    case 'PLAYING':
    case 'LEFT':
      return []
  }
}

function useNow(intervalMilliseconds = 30_000): Date {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const interval = window.setInterval(
      () => setNow(new Date()),
      intervalMilliseconds,
    )
    return () => window.clearInterval(interval)
  }, [intervalMilliseconds])

  return now
}

function StatusBadge({ status }: { readonly status: string }) {
  const statusClassName = status
    .toLowerCase()
    .replaceAll('_', '-')
    .replaceAll(' ', '-')
  return (
    <span className={`status-badge status-${statusClassName}`}>
      {statusLabel(status)}
    </span>
  )
}

function TeamList({
  label,
  members,
}: {
  readonly label: string
  readonly members: MatchView['teamA']
}) {
  return (
    <div className="team">
      <h4>{label}</h4>
      <ul>
        {members.map((member) => (
          <li key={member.slotLabel}>
            <span className="slot-label">{member.slotLabel}</span>
            <span>{member.displayName}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function MatchTeams({ match }: { readonly match: MatchView }) {
  return (
    <div className="match-teams">
      <TeamList label="Đội A" members={match.teamA} />
      <span className="versus" aria-label="đối đầu">
        đấu
      </span>
      <TeamList label="Đội B" members={match.teamB} />
    </div>
  )
}

type WinnerSelection = '' | 'A' | 'B'

function completeRequest(
  winnerTeam: WinnerSelection,
  teamAScoreInput: string,
  teamBScoreInput: string,
) {
  if (winnerTeam === '') {
    return { error: 'Hãy chọn đội thắng.', request: null }
  }

  const teamAScoreBlank = teamAScoreInput === ''
  const teamBScoreBlank = teamBScoreInput === ''
  if (teamAScoreBlank && teamBScoreBlank) {
    return {
      error: null,
      request: { winnerTeam, teamAScore: null, teamBScore: null },
    }
  }
  if (teamAScoreBlank || teamBScoreBlank) {
    return { error: 'Hãy nhập cả hai tỷ số hoặc để trống cả hai.', request: null }
  }

  const teamAScore = Number(teamAScoreInput)
  const teamBScore = Number(teamBScoreInput)
  if (!Number.isInteger(teamAScore) || !Number.isInteger(teamBScore)) {
    return { error: 'Tỷ số phải là số nguyên.', request: null }
  }
  if (teamAScore < 0 || teamBScore < 0) {
    return { error: 'Tỷ số không được là số âm.', request: null }
  }
  if (teamAScore === teamBScore) {
    return { error: 'Trận đấu không thể kết thúc với tỷ số hòa.', request: null }
  }
  if (
    (winnerTeam === 'A' && teamAScore < teamBScore) ||
    (winnerTeam === 'B' && teamBScore < teamAScore)
  ) {
    return {
      error: 'Đội thắng phải có tỷ số cao hơn.',
      request: null,
    }
  }

  return {
    error: null,
    request: { winnerTeam, teamAScore, teamBScore },
  }
}

function PlayingMatchPanel({
  match,
  sessionId,
  participants,
  courtName,
}: {
  readonly courtName: string
  readonly match: MatchView
  readonly sessionId: string
  readonly participants: readonly ParticipantView[]
}) {
  const actionState = useMatchLifecycleActions(sessionId, match.id)
  const [winnerTeam, setWinnerTeam] = useState<WinnerSelection>('')
  const [teamAScore, setTeamAScore] = useState('')
  const [teamBScore, setTeamBScore] = useState('')
  const [validationMessage, setValidationMessage] = useState<string | null>(
    null,
  )
  const [isConfirmingCancel, setIsConfirmingCancel] = useState(false)

  function handleComplete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (actionState.isPending || isConfirmingCancel) {
      return
    }
    const result = completeRequest(winnerTeam, teamAScore, teamBScore)
    setValidationMessage(result.error)
    if (result.request !== null) {
      void actionState.execute({ type: 'COMPLETE', request: result.request })
    }
  }

  const completeDisabled = actionState.isPending || isConfirmingCancel

  return (
    <div className="court-match">
      <MatchTeams match={match} />
      <HostTurnCallPanel
        key={match.id}
        courtName={courtName}
        sessionId={sessionId}
        matchId={match.id}
        matchMembers={[...match.teamA, ...match.teamB]}
        replacementCandidates={participants.filter(
          (participant) => participant.status === 'WAITING',
        )}
      />
      <dl className="inline-details">
        <div>
          <dt>Nguồn</dt>
          <dd>{match.sourceLabel}</dd>
        </div>
        <div>
          <dt>Bắt đầu</dt>
          <dd>{match.startedAtLabel ?? '—'}</dd>
        </div>
        <div>
          <dt>Thời gian đã chơi</dt>
          <dd>{match.elapsedLabel ?? '—'}</dd>
        </div>
      </dl>
      <form className="complete-match-form" noValidate onSubmit={handleComplete}>
        <div className="result-fields">
          <label className="match-field winner-field">
            <span>Đội thắng</span>
            <select
              value={winnerTeam}
              disabled={completeDisabled}
              onChange={(event) => {
                setWinnerTeam(event.target.value as WinnerSelection)
                setValidationMessage(null)
              }}
            >
              <option value="">Chọn đội thắng</option>
              <option value="A">Đội A</option>
              <option value="B">Đội B</option>
            </select>
          </label>
          <label className="match-field">
            <span>Tỷ số Đội A (không bắt buộc)</span>
            <input
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              value={teamAScore}
              disabled={completeDisabled}
              onChange={(event) => {
                setTeamAScore(event.target.value)
                setValidationMessage(null)
              }}
            />
          </label>
          <label className="match-field">
            <span>Tỷ số Đội B (không bắt buộc)</span>
            <input
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              value={teamBScore}
              disabled={completeDisabled}
              onChange={(event) => {
                setTeamBScore(event.target.value)
                setValidationMessage(null)
              }}
            />
          </label>
        </div>
        {validationMessage && (
          <p className="action-feedback" role="alert">
            {validationMessage}
          </p>
        )}
        <div className="match-lifecycle-actions">
          <button
            className="primary-action-button"
            type="submit"
            disabled={completeDisabled}
          >
            {actionState.pendingAction === 'COMPLETE'
              ? MATCH_ACTION_LABELS.COMPLETE.pending
              : MATCH_ACTION_LABELS.COMPLETE.idle}
          </button>
          {!isConfirmingCancel ? (
            <button
              className="danger-action-button"
              type="button"
              disabled={actionState.isPending}
              onClick={() => setIsConfirmingCancel(true)}
            >
              {MATCH_ACTION_LABELS.CANCEL.idle}
            </button>
          ) : (
            <div className="cancel-confirmation">
              <p>Hủy trận đang chơi này? Kết quả sẽ không ghi nhận đội thắng.</p>
              <div className="action-area">
                <button
                  className="danger-action-button"
                  type="button"
                  disabled={actionState.isPending}
                  onClick={() => void actionState.execute({ type: 'CANCEL' })}
                >
                  {actionState.pendingAction === 'CANCEL'
                    ? MATCH_ACTION_LABELS.CANCEL.pending
                    : 'Xác nhận hủy'}
                </button>
                <button
                  className="secondary-action-button"
                  type="button"
                  disabled={actionState.isPending}
                  onClick={() => setIsConfirmingCancel(false)}
                >
                  Giữ trận đấu
                </button>
              </div>
            </div>
          )}
        </div>
        {actionState.errorMessage && (
          <p className="action-feedback" role="alert">
            {actionState.errorMessage}
          </p>
        )}
      </form>
    </div>
  )
}

function CourtCard({
  court,
  sessionId,
  sessionStatus,
  participants,
  courts,
  matchPlans,
  hidden,
  onHide,
}: {
  readonly court: CourtView
  readonly sessionId: string
  readonly sessionStatus: LiveSessionModel['header']['status']
  readonly participants: readonly ParticipantView[]
  readonly courts: readonly CourtView[]
  readonly matchPlans: readonly MatchPlanResponse[]
  readonly hidden: boolean
  readonly onHide: () => void
}) {
  const actionState = useSessionCourtAction(sessionId, court.sessionCourtId)
  const action: SessionCourtAction | null = isSessionMutable(sessionStatus)
    ? court.status === 'AVAILABLE'
      ? 'DISABLE'
      : court.status === 'UNAVAILABLE'
        ? 'ENABLE'
        : null
    : null

  return (
    <article className="court-card" hidden={hidden}>
      <header>
        <h3>{court.name}</h3>
        <div className="court-visibility-card-actions">
          <StatusBadge status={court.status} />
          <button type="button" className="secondary-action-button court-visibility-hide"
            aria-label={`Ẩn sân ${court.name}`} onClick={onHide}>Ẩn</button>
        </div>
      </header>

      {court.status === 'AVAILABLE' && (
        <p className="court-note">Sẵn sàng thi đấu.</p>
      )}
      {court.status === 'UNAVAILABLE' && (
        <p className="court-note">Tạm khóa trong phiên này.</p>
      )}
      {court.status === 'PLAYING' && court.activeMatch === null && (
        <p className="data-warning">Không có dữ liệu trận đấu trực tiếp.</p>
      )}
      {court.activeMatch && (
        <PlayingMatchPanel
          courtName={court.name}
          match={court.activeMatch}
          sessionId={sessionId}
          participants={participants}
        />
      )}
      {sessionStatus === 'IN_PROGRESS' && (
        <MatchmakingRecommendation
          sessionId={sessionId}
          court={court}
          participants={participants}
        />
      )}
      <MatchPlanQueue
        sessionId={sessionId}
        sessionStatus={sessionStatus}
        court={court}
        courts={courts}
        participants={participants}
        matchPlans={matchPlans}
      />
      {action && (
        <div className="action-area court-action-area">
          <button
            className="secondary-action-button"
            type="button"
            disabled={actionState.isPending}
            onClick={() => actionState.execute(action)}
          >
            {actionState.pendingAction === action
              ? COURT_ACTION_LABELS[action].pending
              : COURT_ACTION_LABELS[action].idle}
          </button>
        </div>
      )}
      {actionState.errorMessage && (
        <p className="action-feedback" role="alert">
          {actionState.errorMessage}
        </p>
      )}
    </article>
  )
}

function ParticipantRow({
  participant,
  playerId,
  allParticipants,
  sessionId,
  sessionStatus,
  showWaiting,
  buddyPairActions,
}: {
  readonly participant: ParticipantView
  readonly playerId: string | undefined
  readonly allParticipants: readonly ParticipantView[]
  readonly sessionId: string
  readonly sessionStatus: LiveSessionModel['header']['status']
  readonly showWaiting: boolean
  readonly buddyPairActions: BuddyPairActions
}) {
  const actionState = useParticipantAction(
    sessionId,
    participant.sessionParticipantId,
  )
  const actions = availableParticipantActions(participant.status, sessionStatus)
  const checkInUnavailable =
    participant.status === 'REGISTERED' && sessionStatus !== 'IN_PROGRESS'

  return (
    <li>
      <div className="participant-identity">
        <strong>
          <span>{`#${participant.participantCode}`}</span>{' '}
          <span>{participant.displayName}</span>
        </strong>
        <span>{participant.dataUnavailable ? 'Không có dữ liệu trình độ' : participant.skillLabel ?? 'Chưa xác định'}</span>
        {playerId && !participant.dataUnavailable && isSessionMutable(sessionStatus) && participant.status !== 'LEFT' && (
          <ParticipantSkillEditor key={playerId} playerId={playerId} currentSkill={participant.skillLevel}
            disabled={participant.status === 'PLAYING'} />
        )}
      </div>
      <div className="participant-operation">
        <span className="participant-completed-match-count">
          {`Trận đã hoàn tất: ${participant.completedMatchCount}`}
        </span>
        {showWaiting && (
          <span
            className={
              participant.waitingDuration === null
                ? 'waiting-time data-warning'
                : 'waiting-time'
            }
          >
            {participant.waitingDuration === null
              ? 'Chờ —'
              : `Chờ ${participant.waitingDuration}`}
          </span>
        )}
        {participant.planningLabel && (
          <span className="participant-planning-context">
            {participant.planningLabel}
          </span>
        )}
        <BuddyPairControls
          key={participant.buddyPairId ?? 'unpaired'}
          participant={participant}
          participants={allParticipants}
          sessionStatus={sessionStatus}
          actions={buddyPairActions}
        />
        <ParticipantPersonalLinkAction
          sessionId={sessionId}
          sessionParticipantId={participant.sessionParticipantId}
          participantLabel={`#${participant.participantCode} ${participant.displayName}`}
        />
        {actions.length > 0 && (
          <div className="action-area participant-actions">
            {actions.map((action) => (
              <button
                className="secondary-action-button"
                type="button"
                key={action}
                disabled={actionState.isPending}
                onClick={() => actionState.execute(action)}
              >
                {actionState.pendingAction === action
                  ? PARTICIPANT_ACTION_LABELS[action].pending
                  : PARTICIPANT_ACTION_LABELS[action].idle}
              </button>
            ))}
          </div>
        )}
        {checkInUnavailable && (
          <span className="action-note">
            Phiên phải đang diễn ra để điểm danh.
          </span>
        )}
        {actionState.errorMessage && (
          <span className="action-feedback" role="alert">
            {actionState.errorMessage}
          </span>
        )}
      </div>
    </li>
  )
}

function ParticipantList({
  title,
  participants,
  playerByParticipantId,
  allParticipants,
  sessionId,
  sessionStatus,
  showWaiting = false,
  emptyMessage,
  priority = false,
  subdued = false,
  buddyPairActions,
}: {
  readonly title: string
  readonly participants: readonly ParticipantView[]
  readonly playerByParticipantId: ReadonlyMap<string, string>
  readonly allParticipants: readonly ParticipantView[]
  readonly sessionId: string
  readonly sessionStatus: LiveSessionModel['header']['status']
  readonly showWaiting?: boolean
  readonly emptyMessage: string
  readonly priority?: boolean
  readonly subdued?: boolean
  readonly buddyPairActions: BuddyPairActions
}) {
  return (
    <CollapsibleSection className={`participant-group${priority ? ' participant-group-priority' : ''}${subdued ? ' participant-group-subdued' : ''}`} label={`${title}: ${participants.length} người`}
        heading={<div className="section-title">
        <h3>{title}</h3>
        <span>{participants.length}</span>
      </div>}>

      {participants.length === 0 ? (
        <p className="empty-state">{emptyMessage}</p>
      ) : (
        <ul className="participant-list">
          {sortPlayersByName(participants).map((participant) => (
            <ParticipantRow
              key={participant.sessionParticipantId}
              participant={participant}
              playerId={playerByParticipantId.get(participant.sessionParticipantId)}
              allParticipants={allParticipants}
              sessionId={sessionId}
              sessionStatus={sessionStatus}
              showWaiting={showWaiting}
              buddyPairActions={buddyPairActions}
            />
          ))}
        </ul>
      )}
    </CollapsibleSection>
  )
}

function PeoplePanel({
  model,
  sessionId,
  players,
  participants,
}: {
  readonly model: LiveSessionModel
  readonly sessionId: string
  readonly players: readonly PlayerResponse[]
  readonly participants: readonly SessionParticipantResponse[]
}) {
  const [search, setSearch] = useState('')
  const buddyPairActions = useBuddyPairActions(sessionId)
  const playerByParticipantId = useMemo(() => {
    const available = new Set(players.filter(p => Array.isArray(p.sportProfiles)).map(p => p.id))
    return new Map(participants.filter(p => available.has(p.playerId)).map(p => [p.id, p.playerId]))
  }, [participants, players])
  const allParticipants = useMemo(
    () => [
      ...model.waitingParticipants,
      ...model.playingParticipants,
      ...model.registeredParticipants,
      ...model.pausedParticipants,
      ...model.leftParticipants,
    ],
    [model],
  )
  const groups = [
    {
      title: 'Đang chờ',
      participants: filterParticipantsByName(model.waitingParticipants, search),
      showWaiting: true,
      emptyMessage: 'Không có người chơi đang chờ.',
      priority: true,
      subdued: false,
    },
    {
      title: 'Đang chơi',
      participants: filterParticipantsByName(model.playingParticipants, search),
      showWaiting: false,
      emptyMessage: 'Không có người chơi đang chơi.',
      priority: false,
      subdued: false,
    },
    {
      title: 'Đã đăng ký',
      participants: filterParticipantsByName(model.registeredParticipants, search),
      showWaiting: false,
      emptyMessage: 'Không có người chơi chưa điểm danh.',
      priority: false,
      subdued: false,
    },
    {
      title: 'Tạm nghỉ',
      participants: filterParticipantsByName(model.pausedParticipants, search),
      showWaiting: false,
      emptyMessage: 'Không có người chơi đang tạm nghỉ.',
      priority: false,
      subdued: false,
    },
    {
      title: 'Đã rời',
      participants: filterParticipantsByName(model.leftParticipants, search),
      showWaiting: false,
      emptyMessage: 'Không có người chơi đã rời phiên.',
      priority: false,
      subdued: true,
    },
  ] as const
  const hasSearch = search.trim().length > 0
  const matchingCount = groups.reduce(
    (total, group) => total + group.participants.length,
    0,
  )

  return (
    <CollapsibleSection id="participants-panel" className="panel participant-panel" labelledBy="participants-heading" label="Người chơi"
        heading={<div className="section-title section-title-large">
          <div>
            <p className="eyebrow">Người chơi</p>
            <h2 id="participants-heading">Người chơi</h2>
          </div>
          <span>{model.participantCount} người chơi</span>
          <span className="participant-skill-unknown-count">{allParticipants.filter(p => !p.dataUnavailable && playerByParticipantId.has(p.sessionParticipantId) && p.skillLevel === null).length} chưa xác định trình</span>
        </div>}>
        <div className="people-heading">
          <LiveAddPlayer
            sessionId={sessionId}
            sessionStatus={model.header.status}
            players={players}
            participants={participants}
          />
        </div>
      <label className="people-search">
        <span>Tìm người chơi</span>
        <input
          type="search"
          value={search}
          placeholder="Nhập tên người chơi trong phiên"
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      <p className="people-fairness-note">
        Số trận đã hoàn tất được tính trong phiên hiện tại và là một trong các
        tiêu chí ghép trận công bằng.
      </p>
      {hasSearch && matchingCount === 0 ? (
        <p className="people-search-empty">Không tìm thấy người chơi trong phiên.</p>
      ) : (
        <div className="participant-groups">
          {groups
            .filter((group) => !hasSearch || group.participants.length > 0)
            .map((group) => (
              <ParticipantList
                key={group.title}
                title={group.title}
                participants={group.participants}
                playerByParticipantId={playerByParticipantId}
                allParticipants={allParticipants}
                sessionId={sessionId}
                sessionStatus={model.header.status}
                showWaiting={group.showWaiting}
                emptyMessage={group.emptyMessage}
                priority={group.priority}
                subdued={group.subdued}
                buddyPairActions={buddyPairActions}
              />
            ))}
        </div>
      )}
    </CollapsibleSection>
  )
}

function SessionHeader({
  model,
  sessionId,
  hasPlayingMatch,
  onRefresh,
  isRefreshing,
}: {
  readonly model: LiveSessionModel
  readonly sessionId: string
  readonly hasPlayingMatch: boolean
  readonly onRefresh: () => Promise<void>
  readonly isRefreshing: boolean
}) {
  const [shareMessage, setShareMessage] = useState('')

  async function copyManagementLink() {
    const managementUrl = new URL(`/sessions/${sessionId}`, window.location.origin).toString()
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(managementUrl)
      setShareMessage('Đã sao chép link quản lý. Chỉ chia sẻ cho host được phép vận hành phiên.')
    } catch {
      setShareMessage('Không thể tự sao chép. Hãy sao chép URL trên thanh địa chỉ để chia sẻ cho host còn lại.')
    }
  }

  return (
    <header className="session-header">
      <div>
        <p className="eyebrow">Phòng điều hành phiên trực tiếp</p>
        <h1>{model.header.title}</h1>
        <p className="venue-line">
          {model.header.venueName}
          {model.header.venueLocation
            ? ` · ${model.header.venueLocation}`
            : ''}
        </p>
      </div>
      <div className="session-header-actions">
        <Link className="session-home-link" to="/">
          ← Danh sách phiên
        </Link>
        <a className="check-in-desk-link" href={`/sessions/${sessionId}/check-in`}>
          Mở bàn điểm danh
        </a>
        {(model.header.status === 'PLANNED' || model.header.status === 'IN_PROGRESS') && (
          <button
            className="refresh-button"
            type="button"
            onClick={() => void copyManagementLink()}
          >
            Sao chép link quản lý
          </button>
        )}
        <button
          className="refresh-button"
          type="button"
          disabled={isRefreshing}
          onClick={() => void onRefresh()}
        >
          {isRefreshing ? 'Đang làm mới…' : 'Làm mới'}
        </button>
      </div>
      {shareMessage && <p className="action-feedback" role="status">{shareMessage}</p>}
      <dl className="session-facts">
        <div>
          <dt>Trạng thái</dt>
          <dd>
            <StatusBadge status={model.header.status} />
          </dd>
        </div>
        <div>
          <dt>Môn thể thao</dt>
          <dd>{sportLabel(model.header.sport)}</dd>
        </div>
        <div>
          <dt>Thể thức</dt>
          <dd>{matchFormatLabel(model.header.matchFormat)}</dd>
        </div>
        <div>
          <dt>Dự kiến</dt>
          <dd>
            {model.header.plannedStartAtLabel} – {model.header.plannedEndAtLabel}
          </dd>
        </div>
        <div>
          <dt>Bắt đầu</dt>
          <dd>{model.header.startedAtLabel ?? 'Chưa bắt đầu'}</dd>
        </div>
      </dl>
      <SessionLifecycleControls
        sessionId={sessionId}
        sessionStatus={model.header.status}
        hasPlayingMatch={hasPlayingMatch}
      />
    </header>
  )
}

function SessionLifecycleControls({
  sessionId,
  sessionStatus,
  hasPlayingMatch,
}: {
  readonly sessionId: string
  readonly sessionStatus: LiveSessionModel['header']['status']
  readonly hasPlayingMatch: boolean
}) {
  const actionState = useSessionLifecycleActions(sessionId)
  const [confirmation, setConfirmation] =
    useState<SessionLifecycleAction | null>(null)

  if (sessionStatus === 'COMPLETED' || sessionStatus === 'CANCELLED') {
    return null
  }

  const startIsAvailable = sessionStatus === 'PLANNED'
  const completeIsAvailable = sessionStatus === 'IN_PROGRESS'
  const activeConfirmation =
    (confirmation === 'START' && !startIsAvailable) ||
    (confirmation === 'COMPLETE' &&
      (!completeIsAvailable || hasPlayingMatch))
      ? null
      : confirmation
  const controlsLocked = actionState.isPending || activeConfirmation !== null
  const confirmationMessage =
    activeConfirmation === 'START'
      ? 'Bắt đầu phiên này?'
      : activeConfirmation === 'COMPLETE'
      ? 'Kết thúc phiên này? Thao tác cuối cùng này không thể hoàn tác.'
      : hasPlayingMatch
        ? 'Hủy phiên này? Phiên sẽ bị hủy nhưng trận đang chơi không tự kết thúc. Sau đó, bạn vẫn phải kết thúc hoặc hủy trận để giải phóng sân và người chơi.'
        : 'Hủy phiên này? Thao tác cuối cùng này không thể hoàn tác.'

  function executeConfirmedAction() {
    if (activeConfirmation === null) {
      return
    }
    const action = activeConfirmation
    setConfirmation(null)
    actionState.execute(action)
  }

  return (
    <section
      className="session-lifecycle-controls"
      aria-labelledby="session-lifecycle-heading"
    >
      <div>
        <p className="eyebrow">Vận hành phiên chơi</p>
        <h2 id="session-lifecycle-heading">
          {startIsAvailable ? 'Bắt đầu phiên' : 'Kết thúc phiên'}
        </h2>
      </div>
      <div className="session-lifecycle-operation">
        <div className="action-area session-lifecycle-actions">
          {startIsAvailable && (
            <button
              className="primary-action-button"
              type="button"
              disabled={controlsLocked}
              onClick={() => setConfirmation('START')}
            >
              {actionState.pendingAction === 'START'
                ? SESSION_ACTION_LABELS.START.pending
                : SESSION_ACTION_LABELS.START.idle}
            </button>
          )}
          {completeIsAvailable && (
            <button
              className="primary-action-button"
              type="button"
              disabled={controlsLocked || hasPlayingMatch}
              onClick={() => setConfirmation('COMPLETE')}
            >
              {actionState.pendingAction === 'COMPLETE'
                ? SESSION_ACTION_LABELS.COMPLETE.pending
                : SESSION_ACTION_LABELS.COMPLETE.idle}
            </button>
          )}
          <button
            className="danger-action-button"
            type="button"
            disabled={controlsLocked}
            onClick={() => setConfirmation('CANCEL')}
          >
            {actionState.pendingAction === 'CANCEL'
              ? SESSION_ACTION_LABELS.CANCEL.pending
              : SESSION_ACTION_LABELS.CANCEL.idle}
          </button>
        </div>
        {completeIsAvailable && hasPlayingMatch && (
          <p className="session-lifecycle-note" role="status">
            Không thể kết thúc phiên khi đang có trận thi đấu. Hãy kết thúc
            hoặc hủy trận đang chơi trước.
          </p>
        )}
        {activeConfirmation !== null && (
          <div className="session-lifecycle-confirmation">
            <p>{confirmationMessage}</p>
            <div className="action-area">
              <button
                className={
                  activeConfirmation === 'CANCEL'
                    ? 'danger-action-button'
                    : 'primary-action-button'
                }
                type="button"
                disabled={actionState.isPending}
                onClick={executeConfirmedAction}
              >
                {actionState.pendingAction === 'START'
                  ? SESSION_ACTION_LABELS.START.pending
                  : actionState.pendingAction === 'COMPLETE'
                    ? SESSION_ACTION_LABELS.COMPLETE.pending
                    : actionState.pendingAction === 'CANCEL'
                      ? SESSION_ACTION_LABELS.CANCEL.pending
                      : activeConfirmation === 'START'
                        ? 'Xác nhận bắt đầu'
                        : activeConfirmation === 'COMPLETE'
                          ? 'Xác nhận kết thúc'
                          : 'Xác nhận hủy'}
              </button>
              <button
                className="secondary-action-button"
                type="button"
                disabled={actionState.isPending}
                onClick={() => setConfirmation(null)}
              >
                Giữ phiên
              </button>
            </div>
          </div>
        )}
        {actionState.errorMessage && (
          <p className="action-feedback" role="alert">
            {actionState.errorMessage}
          </p>
        )}
      </div>
    </section>
  )
}

function CourtVisibilityBoard({
  sessionId, sessionStatus, courts, participants, matchPlans, matches, authoritative,
}: {
  readonly sessionId: string
  readonly sessionStatus: LiveSessionModel['header']['status']
  readonly courts: readonly CourtView[]
  readonly participants: readonly ParticipantView[]
  readonly matchPlans: readonly MatchPlanResponse[]
  readonly matches: readonly MatchResponse[]
  readonly authoritative: boolean
}) {
  const visibility = useCourtVisibility(sessionId, courts.map(court => court.sessionCourtId), authoritative)
  const [expanded, setExpanded] = useState(false)
  const pickerId = useId()
  const pickerButton = useRef<HTMLButtonElement>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const hidden = courts.filter(court => visibility.hiddenIds.includes(court.sessionCourtId))
  const hiddenIds = new Set(hidden.map(court => court.sessionCourtId))
  const playing = hidden.filter(court => court.status === 'PLAYING' ||
    matches.some(match => match.sessionCourtId === court.sessionCourtId && match.status === 'PLAYING')).length
  const created = hidden.filter(court => matches.some(match =>
    match.sessionCourtId === court.sessionCourtId && match.status === 'CREATED')).length
  const queued = matchPlans.filter(plan => plan.status === 'QUEUED' && hiddenIds.has(plan.sessionCourtId)).length

  function setShown(id: string, shown: boolean, fromCard = false) {
    // Do not hide a card while a native dialog is open, even via programmatic activation.
    if (!shown && boardRef.current?.querySelector('dialog[open]')) return
    visibility.setShown(id, shown)
    if (fromCard) pickerButton.current?.focus()
  }

  return (
    <div ref={boardRef} className="court-visibility-board">
      <div className="court-visibility-toolbar">
        <button ref={pickerButton} type="button" className="secondary-action-button"
          aria-expanded={expanded} aria-controls={pickerId} onClick={() => setExpanded(value => !value)}>
          Hiển thị sân
        </button>
        <button type="button" className="secondary-action-button" onClick={visibility.showAll}>Hiện tất cả</button>
      </div>
      <p className="court-visibility-summary" role="status">
        Hiển thị {courts.length - hidden.length}/{courts.length} sân · Đang ẩn {hidden.length} sân
        {' · '}{playing} sân đang chơi bị ẩn · {created} sân có trận đã tạo bị ẩn · {queued} trận chờ bị ẩn
      </p>
      <p className="court-visibility-note">Chỉ lọc hiển thị trên trình duyệt này; thao tác toàn phiên vẫn áp dụng mọi sân.</p>
      {visibility.storageFailed && <p role="status" className="court-visibility-note">Không thể lưu tùy chọn; lựa chọn chỉ áp dụng đến khi tải lại.</p>}
      <fieldset id={pickerId} hidden={!expanded} className="court-visibility-picker">
        <legend>Chọn sân cần hiển thị</legend>
        {courts.map(court => (
          <label key={court.sessionCourtId}>
            <input type="checkbox" checked={!hiddenIds.has(court.sessionCourtId)}
              onChange={event => setShown(court.sessionCourtId, event.target.checked)} />
            <span>{court.name}</span>
          </label>
        ))}
      </fieldset>
      {courts.length === 0 && <p className="empty-panel">Chưa có sân nào trong phiên này.</p>}
      {courts.length > 0 && hidden.length === courts.length && (
        <p className="empty-panel">Tất cả sân đang bị ẩn. Chọn sân cần hiển thị hoặc bấm Hiện tất cả.</p>
      )}
      <div className="court-grid">
        {courts.map(court => (
          <CourtCard key={court.sessionCourtId} court={court} sessionId={sessionId}
            sessionStatus={sessionStatus} participants={participants} courts={courts} matchPlans={matchPlans}
            hidden={hiddenIds.has(court.sessionCourtId)} onHide={() => setShown(court.sessionCourtId, false, true)} />
        ))}
      </div>
    </div>
  )
}

export function LiveSessionScreen({
  state,
  now,
}: {
  readonly state: LiveSessionDataState
  readonly now: Date
}) {
  const model = useMemo(
    () =>
      state.status === 'ready'
        ? composeLiveSessionModel({ ...state.data, now })
        : null,
    [now, state],
  )
  const [showMatchPlanHistory, setShowMatchPlanHistory] = useState(false)
  const [showSessionFinance, setShowSessionFinance] = useState(false)
  const [showSessionAudit, setShowSessionAudit] = useState(false)
  const [showSessionReport, setShowSessionReport] = useState(false)
  const sessionAuditRef = useRef<HTMLDivElement>(null)

  const scrollToSessionAudit = () => {
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    sessionAuditRef.current?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'start',
    })
  }

  const openSessionAudit = () => {
    if (showSessionAudit) {
      scrollToSessionAudit()
      return
    }
    setShowSessionAudit(true)
  }

  useEffect(() => {
    if (showSessionAudit) {
      scrollToSessionAudit()
    }
  }, [showSessionAudit])

  if (state.status === 'loading') {
    return (
      <main className="route-state" aria-live="polite">
        <p className="eyebrow">Phòng điều hành phiên trực tiếp</p>
        <h1>Đang tải phiên…</h1>
        <p>Đang tải sân, người chơi và trận đấu.</p>
      </main>
    )
  }

  if (state.status === 'not-found') {
    return (
      <main className="route-state">
        <p className="eyebrow">Phòng điều hành phiên trực tiếp</p>
        <h1>Không tìm thấy phiên</h1>
        <p>Phiên bạn yêu cầu không khả dụng.</p>
      </main>
    )
  }

  if (state.status === 'error' || model === null) {
    return (
      <main className="route-state" role="alert">
        <p className="eyebrow">Phòng điều hành phiên trực tiếp</p>
        <h1>Không thể tải dữ liệu phiên trực tiếp.</h1>
        <p>Một hoặc nhiều dữ liệu bắt buộc không tải được. Hãy thử lại.</p>
        <button
          className="refresh-button"
          type="button"
          disabled={state.isRefreshing}
          onClick={() => void state.refresh()}
        >
          {state.isRefreshing ? 'Đang thử lại…' : 'Thử lại'}
        </button>
      </main>
    )
  }

  const allParticipants = [
    ...model.waitingParticipants,
    ...model.registeredParticipants,
    ...model.pausedParticipants,
    ...model.playingParticipants,
    ...model.leftParticipants,
  ]
  const unlinkedCompletedMatches = unlinkedCompletedHistoryMatches(
    state.data.session.id, state.data.matchPlans, state.data.matches,
  )

  return (
    <main className="control-room">
      <SessionHeader
        model={model}
        sessionId={state.data.session.id}
        hasPlayingMatch={state.data.matches.some(
          (match) => match.status === 'PLAYING',
        )}
        onRefresh={state.refresh}
        isRefreshing={state.isRefreshing}
      />

      <ConnectivityStatusBanner
        lastUpdatedAt={state.lastUpdatedAt}
        realtimeConnected={state.realtimeConnected}
        hasBackgroundError={state.hasBackgroundError}
        isRefreshing={state.isRefreshing}
        onRetry={state.refresh}
        terminal={model.header.status === 'COMPLETED' || model.header.status === 'CANCELLED'}
      />

      {model.warnings.length > 0 && (
        <aside className="consistency-warning" aria-live="polite">
          <strong>Dữ liệu trực tiếp có thể chưa đồng bộ. Hãy làm mới.</strong>
          <ul>
            {model.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </aside>
      )}

      <HostControlCenter
        sessionId={state.data.session.id}
        model={model}
        matchPlans={state.data.matchPlans}
        onOpenFinance={() => setShowSessionFinance(true)}
        onOpenHistory={() => setShowMatchPlanHistory(true)}
        onOpenAudit={openSessionAudit}
      />

      <FairPlayAnalyticsPanel
        participants={state.data.participants}
        players={state.data.players}
        matches={state.data.matches}
      />

      <CollapsibleSection id="court-board" className="court-board" labelledBy="court-board-heading" label="Bảng sân"
        heading={<div className="section-title section-title-large">
          <div>
            <p className="eyebrow">Khu vực thi đấu</p>
            <h2 id="court-board-heading">Bảng sân</h2>
          </div>
        </div>}>
          <div className="court-board-actions">
            <span>{model.courts.length} sân</span>
            <button
              className="secondary-action-button"
              type="button"
              onClick={() => setShowSessionFinance(true)}
            >
              Tài chính buổi chơi
            </button>
            <button
              className="secondary-action-button"
              type="button"
              onClick={() => setShowSessionReport(true)}
            >
              Báo cáo phiên
            </button>
            <button
              className="secondary-action-button"
              type="button"
              onClick={() => setShowMatchPlanHistory(true)}
            >
              Lịch sử sắp trận ({state.data.matchPlans.length + model.createdMatches.length + unlinkedCompletedMatches.length})
            </button>
          </div>
        <LiveAddCourt
          sessionId={state.data.session.id}
          sessionStatus={model.header.status}
          venueId={state.data.session.venueId}
          sport={state.data.session.sport}
          venueCourts={state.data.venueCourts}
          sessionCourts={state.data.sessionCourts}
        />
        <CourtVisibilityBoard key={state.data.session.id} sessionId={state.data.session.id}
          sessionStatus={model.header.status} courts={model.courts} participants={allParticipants}
          matchPlans={state.data.matchPlans} matches={state.data.matches}
          authoritative={!state.isRefreshing && !state.hasBackgroundError && !state.isRuntimeHydrating} />
      </CollapsibleSection>

      {showSessionFinance && (
        <SessionFinancePanel
          sessionId={state.data.session.id}
          participants={allParticipants}
          completedMatchCount={state.data.matches.filter(
            (match) => match.status === 'COMPLETED',
          ).length}
          onClose={() => setShowSessionFinance(false)}
        />
      )}

      {showSessionReport && (
        <SessionReportPanel
          session={state.data.session}
          venue={state.data.venue}
          participants={state.data.participants}
          players={state.data.players}
          matches={state.data.matches}
          now={now}
          onClose={() => setShowSessionReport(false)}
        />
      )}

      {showSessionAudit && (
        <div ref={sessionAuditRef} className="session-audit-scroll-target">
          <SessionAuditPanel
            sessionId={state.data.session.id}
            onClose={() => setShowSessionAudit(false)}
          />
        </div>
      )}

      {showMatchPlanHistory && (
        <MatchPlanHistory
          sessionId={state.data.session.id}
          sessionStatus={model.header.status}
          courts={model.courts}
          participants={allParticipants}
          plans={state.data.matchPlans}
          createdMatches={model.createdMatches}
          matches={state.data.matches}
          unlinkedCompletedMatches={unlinkedCompletedMatches}
          onClose={() => setShowMatchPlanHistory(false)}
        />
      )}

      <div className="operational-grid">
        <PeoplePanel
          model={model}
          sessionId={state.data.session.id}
          players={state.data.players}
          participants={state.data.participants}
        />

      </div>
    </main>
  )
}

export function LiveSessionPage() {
  const { sessionId = '' } = useParams()
  const state = useLiveSessionData(sessionId)
  const now = useNow()

  return <LiveSessionScreen state={state} now={now} />
}
