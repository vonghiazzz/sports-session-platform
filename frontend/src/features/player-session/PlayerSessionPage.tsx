import { CollapsibleSection } from '../../components/CollapsibleSection'
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { ConnectivityStatusBanner } from '../../components/ConnectivityStatusBanner'
import { statusLabel } from '../../lib/presentation'
import type { LiveSessionDataState } from '../live-session/useLiveSessionData'
import { useLiveSessionData } from '../live-session/useLiveSessionData'
import { PlayerNotificationOptIn } from './PlayerNotificationOptIn'
import { PlayerPwaInstallGuide } from './PlayerPwaInstallGuide'
import { PlayerQrRescanButton } from './PlayerQrRescanButton'
import {
  composePlayerSessionViewModel,
  type PlayerSessionDisplayState,
  type PlayerSessionPersonView,
} from './playerSessionModel'
import { useNextMatchAlert } from './useNextMatchAlert'
import { usePlayerTurnAlert } from './usePlayerTurnAlert'
import { PlayerTurnCallCard } from './PlayerTurnCallCard'
import { PlayerMatchHistoryPanel } from './PlayerMatchHistoryPanel'
import {
  usePlayerSessionSnapshot,
  type PlayerSessionSnapshotState,
} from './usePlayerSessionSnapshot'
import './PlayerSessionPage.css'

const DISPLAY_STATE_LABELS: Readonly<Record<PlayerSessionDisplayState, string>> = {
  REGISTERED: 'Đã đăng ký',
  WAITING: 'Đang chờ',
  QUEUED: 'Đang trong hàng đợi',
  PLAYING: 'Đang chơi',
  PAUSED: 'Tạm nghỉ',
  LEFT: 'Đã rời',
}

function PersonIdentity({ person }: { readonly person: PlayerSessionPersonView }) {
  return <>{`#${person.participantCode} ${person.displayName}`}</>
}

export function PlayerSessionScreen({
  state,
  sessionParticipantId,
  personalAccessToken,
  phoneLast4,
  profileNotice,
}: {
  readonly state: LiveSessionDataState | PlayerSessionSnapshotState
  readonly sessionParticipantId: string
  readonly personalAccessToken?: string
  readonly phoneLast4?: string | null
  readonly profileNotice?: ReactNode
}) {
  const model = useMemo(() => {
    if (state.status !== 'ready') return null
    return 'model' in state
      ? state.model
      : composePlayerSessionViewModel(state.data, sessionParticipantId)
  }, [sessionParticipantId, state])
  const observedModel = state.status === 'ready' && !state.isRuntimeHydrating ? model : null
  const { primeAudio, testAudio, alertedMatchId, audioStatus, testStatus, callAudioStatus, notifyCall } = usePlayerTurnAlert(
    observedModel?.displayState ?? null,
    observedModel?.playingMatchId ?? null,
    !personalAccessToken,
  )
  const queuedMatch = state.status === 'ready' && !state.isQueueSnapshotUnavailable
    ? observedModel?.queuedMatch ?? null
    : null
  const snapshotTurnCall = state.status === 'ready' && 'turnCall' in state
    ? state.turnCall
    : undefined
  const showNextMatch = useNextMatchAlert(
    observedModel?.sessionId,
    sessionParticipantId,
    queuedMatch,
    state.status === 'ready' ? state.queueSnapshotUpdatedAt : undefined,
  )

  const [historyOpen, setHistoryOpen] = useState(false)
  const lastFocusedTurn = useRef<{ key: string; expiry: number } | null>(null)
  const canFocusTurn = observedModel !== null && !state.hasBackgroundError &&
    !(state.status === 'ready' && 'turnCall' in state && state.isQueueSnapshotUnavailable)
  const focusNewTurn = useCallback((id: string) => {
    const expiry = Date.parse(id.slice(id.indexOf(':') + 1))
    const last = lastFocusedTurn.current
    if (!canFocusTurn || !Number.isFinite(expiry) || (last && (last.key === id || last.expiry >= expiry))) return
    lastFocusedTurn.current = { key: id, expiry }
    setHistoryOpen(false)
  }, [canFocusTurn])
  const showHistory = Boolean(personalAccessToken) && historyOpen

  if (state.status === 'loading') {
    return (
      <main className="player-session-state" aria-live="polite">
        <p className="eyebrow">Trạng thái trong phiên</p>
        <h1>Đang tải trạng thái của bạn…</h1>
      </main>
    )
  }

  if (state.status === 'not-found') {
    return (
      <main className="player-session-state">
        <p className="eyebrow">Trạng thái trong phiên</p>
        <h1>Không tìm thấy phiên</h1>
        <p>Phiên bạn yêu cầu không khả dụng.</p>
      </main>
    )
  }

  if (state.status === 'error') {
    return (
      <main className="player-session-state" role="alert">
        <p className="eyebrow">Trạng thái trong phiên</p>
        <h1>Không thể tải trạng thái trong phiên.</h1>
        <button
          className="player-session-refresh"
          type="button"
          disabled={state.isRefreshing}
          onClick={() => void state.refresh()}
        >
          {state.isRefreshing ? 'Đang thử lại…' : 'Thử lại'}
        </button>
      </main>
    )
  }

  if (model === null) {
    return (
      <main className="player-session-state">
        <p className="eyebrow">Trạng thái trong phiên</p>
        <h1>Không tìm thấy người tham gia</h1>
        <p>Người tham gia không thuộc phiên này hoặc không còn khả dụng.</p>
      </main>
    )
  }

  return (
    <main className="player-session-page">
      <header className="player-session-header">
        <div>
          <p className="eyebrow">Trạng thái trong phiên</p>
          <h1>
            <PersonIdentity person={model.participant} />
          </h1>
          <p>{model.sessionTitle}</p>
          {phoneLast4 != null && (
            <p className="player-phone-mask">SĐT •••• {phoneLast4}</p>
          )}
          <div className="player-session-header-actions">
            <button
              className="player-session-refresh"
              type="button"
              disabled={state.isRefreshing}
              onClick={() => void state.refresh()}
            >
              {state.isRefreshing ? 'Đang làm mới…' : 'Làm mới'}
            </button>
            <PlayerQrRescanButton />
          </div>
        </div>
        <dl>
          <div>
            <dt>Trạng thái của bạn</dt>
            <dd data-player-state={model.displayState}>
              {DISPLAY_STATE_LABELS[model.displayState]}
            </dd>
          </div>
          <div>
            <dt>Trạng thái phiên</dt>
            <dd>{statusLabel(model.sessionStatus)}</dd>
          </div>
        </dl>
      </header>

      <ConnectivityStatusBanner
        lastUpdatedAt={state.status === 'ready' ? state.lastUpdatedAt : undefined}
        realtimeConnected={state.status === 'ready' ? state.realtimeConnected : false}
        hasBackgroundError={state.hasBackgroundError}
        isRefreshing={state.isRefreshing}
        onRetry={state.refresh}
        terminal={model.sessionStatus === 'COMPLETED' || model.sessionStatus === 'CANCELLED'}
      />

      {profileNotice}

      {(model.sessionStatus === 'COMPLETED' || model.sessionStatus === 'CANCELLED') && (
        <section className="player-session-ended" role="status">
          <strong>Phiên này đã kết thúc.</strong>
          <span>Để tham gia phiên mới, hãy quét QR mới do người tổ chức cung cấp.</span>
          <PlayerQrRescanButton label="Quét QR phiên mới" />
        </section>
      )}

      <div className="player-session-turn-alert" aria-live="polite" aria-atomic="true">
        {alertedMatchId !== null && model.playingMatchId === alertedMatchId && (
          <>
            <strong>Đang thi đấu</strong>
            {model.activity && <span>{model.activity.courtName}</span>}
          </>
        )}
        {showNextMatch && queuedMatch && (
          <>
            <strong>Sắp tới lượt</strong>
            <span>Bạn là trận kế tiếp ở {queuedMatch.courtName}.</span>
          </>
        )}
      </div>

      {personalAccessToken && model.sessionStatus === 'IN_PROGRESS' && (
        <PlayerTurnCallCard
          token={personalAccessToken}
          call={snapshotTurnCall}
          onActiveTurn={focusNewTurn}
          onSlot={notifyCall}
          fresh={canFocusTurn}
        />
      )}

      {personalAccessToken && (
        <div className="player-history-tabs" role="tablist" aria-label="Player View"
          onKeyDown={(event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
            event.preventDefault()
            const next = event.key === 'Home' ? false : event.key === 'End' ? true : !showHistory
            setHistoryOpen(next)
            event.currentTarget.querySelector<HTMLButtonElement>(next ? '#player-history-tab' : '#player-notifications-tab')?.focus()
          }}>
          <button id="player-notifications-tab" role="tab" type="button" aria-selected={!showHistory}
            aria-controls="player-notifications-panel" tabIndex={showHistory ? -1 : 0}
            onClick={() => setHistoryOpen(false)}>Thông báo</button>
          <button id="player-history-tab" role="tab" type="button" aria-selected={showHistory}
            aria-controls="player-history-panel" tabIndex={showHistory ? 0 : -1}
            onClick={() => setHistoryOpen(true)}>Lịch sử chơi</button>
        </div>
      )}
      <div id={personalAccessToken ? 'player-notifications-panel' : undefined}
        role={personalAccessToken ? 'tabpanel' : undefined}
        aria-labelledby={personalAccessToken ? 'player-notifications-tab' : undefined}
        hidden={showHistory}>
      {model.activity !== null && (
        <CollapsibleSection className="player-session-activity" labelledBy="activity-heading" label="Thông tin trận"
        heading={<div>
            <p className="eyebrow">Sắp xếp thi đấu</p>
            <h2 id="activity-heading">
              {model.displayState === 'PLAYING'
                ? 'Trận đang chơi'
                : 'Trận trong hàng đợi'}
            </h2>
            {queuedMatch && <p>Vị trí hàng chờ: {queuedMatch.position}</p>}
          </div>}>
          <dl className="player-session-details">
            <div>
              <dt>Sân</dt>
              <dd>{model.activity.courtName}</dd>
            </div>
            <div>
              <dt>Đồng đội</dt>
              <dd>
                {model.activity.teammate === null ? (
                  'Chưa có dữ liệu'
                ) : (
                  <PersonIdentity person={model.activity.teammate} />
                )}
              </dd>
            </div>
            <div>
              <dt>Đối thủ</dt>
              <dd>
                {model.activity.opponents.length === 0 ? (
                  'Chưa có dữ liệu'
                ) : (
                  <ul aria-label="Đối thủ">
                    {model.activity.opponents.map((opponent) => (
                      <li key={opponent.sessionParticipantId}>
                        <PersonIdentity person={opponent} />
                      </li>
                    ))}
                  </ul>
                )}
              </dd>
            </div>
          </dl>
        </CollapsibleSection>
      )}

      {model.detailsIncomplete && (
        <p className="player-session-warning" role="status">
          Một phần thông tin trận chưa đầy đủ. Dữ liệu sẽ được cập nhật lại tự động.
        </p>
      )}
      </div>
      {personalAccessToken && (
        <section id="player-history-panel" role="tabpanel" aria-labelledby="player-history-tab" hidden={!showHistory}>
          {showHistory && <PlayerMatchHistoryPanel key={personalAccessToken} token={personalAccessToken} />}
        </section>
      )}
      {personalAccessToken && <PlayerPwaInstallGuide />}
      {personalAccessToken && (
        <div>
          <button className="player-session-notification-action" type="button" onClick={testAudio}>
            Bật âm thanh trong ứng dụng
          </button>
          <p className="player-session-notification-status" role="status">
            {{
              off: 'Âm thanh chưa bật. Bật âm thanh không yêu cầu quyền thông báo.',
              ready: 'Bộ âm thanh đang hoạt động. Hãy nghe chuông thử để kiểm tra loa.',
              activating: 'Đang khôi phục bộ âm thanh…',
              suspended: 'Âm thanh đang tạm dừng. Hãy bấm bật lại nếu cần.',
              interrupted: 'Âm thanh bị gián đoạn. Hãy quay lại trang và bấm bật lại.',
              closed: 'Bộ âm thanh đã đóng. Hãy bấm bật lại.',
              blocked: 'Chưa thể kích hoạt âm thanh. Hãy bấm bật lại khi đang mở trang.',
              unsupported: 'Trình duyệt không hỗ trợ âm thanh trong ứng dụng.',
              background: 'Âm thanh trong trang tạm dừng khi ứng dụng ở nền.',
            }[audioStatus]}
          </p>
          {testStatus !== 'idle' && (
            <p className="player-session-notification-status" role="status">
              {{
                scheduled: 'Đã yêu cầu phát chuông thử.',
                completed: 'Trình duyệt đã phát xong chuông thử. Nếu không nghe, kiểm tra âm lượng, chế độ im lặng và đầu ra âm thanh.',
                failed: 'Chuông thử không phát được. Hãy bấm bật lại.',
                interrupted: 'Chuông thử đã bị gián đoạn. Hãy thử lại khi đang mở trang.',
                skipped: 'Chuông thử chưa phát được khi âm thanh chưa sẵn sàng.',
                busy: 'Đang phát chuông gọi sân. Hãy thử lại sau.',
              }[testStatus]}
            </p>
          )}
          {callAudioStatus !== 'idle' && (
            <p className="player-session-notification-status" role="status">
              {{
                scheduled: 'Đã yêu cầu phát chuông gọi sân.',
                completed: 'Trình duyệt đã phát xong chuông gọi sân.',
                failed: 'Đã nhận lệnh gọi sân nhưng không phát được âm thanh.',
                interrupted: 'Chuông gọi sân đã dừng.',
                skipped: 'Đã nhận lệnh gọi sân nhưng bỏ qua chuông vì âm thanh chưa sẵn sàng hoặc đã lỡ mốc.',
                busy: 'Đang xử lý chuông gọi sân.',
              }[callAudioStatus]}
            </p>
          )}
          <PlayerNotificationOptIn token={personalAccessToken} primeAudio={primeAudio} />
        </div>
      )}
      <p className="player-session-read-only">
        Đây là màn hình chỉ xem. Mọi thay đổi trạng thái do người tổ chức thực
        hiện.
      </p>
    </main>
  )
}

export function PlayerSessionPage() {
  const { sessionId = '', sessionParticipantId = '' } = useParams()

  return (
    <PlayerSessionView
      sessionId={sessionId}
      sessionParticipantId={sessionParticipantId}
    />
  )
}

export function PlayerSessionView({
  sessionId,
  sessionParticipantId,
  personalAccessToken,
  phoneLast4,
  profileNotice,
}: {
  readonly sessionId: string
  readonly sessionParticipantId: string
  readonly personalAccessToken?: string
  readonly phoneLast4?: string | null
  readonly profileNotice?: ReactNode
}) {
  const snapshotEnabled =
    personalAccessToken !== undefined && personalAccessToken.length > 0
  const snapshotState = usePlayerSessionSnapshot(
    personalAccessToken ?? '',
    snapshotEnabled,
  )
  const useLegacyData = !snapshotEnabled || snapshotState.status === 'fallback'
  const legacyState = useLiveSessionData(sessionId, useLegacyData)
  const state = snapshotEnabled && snapshotState.status !== 'fallback'
    ? snapshotState
    : legacyState

  return (
    <PlayerSessionScreen
      key={JSON.stringify([sessionId, sessionParticipantId, personalAccessToken])}
      state={state}
      sessionParticipantId={sessionParticipantId}
      personalAccessToken={personalAccessToken}
      phoneLast4={phoneLast4}
      profileNotice={profileNotice}
    />
  )
}
