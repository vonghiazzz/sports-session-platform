import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { HttpError } from '../../api/http'
import { resolvePlayerSessionAccess } from '../../api/playerSessionAccessApi'
import { rememberPlayerPwaBinding } from '../../lib/playerPwaIdentity'
import { handlePlayerTurnSoundMessage } from './playerTurnSound'
import { ResolvedPlayerAccess } from './ResolvedPlayerAccess'
import { usePlayerPwaMetadata } from './usePlayerPwaMetadata'

function replaceBootstrapUrlIfSafe(): void {
  if (!window.location.pathname.startsWith('/player-session/')) return
  try {
    window.history.replaceState(window.history.state, '', '/player-app')
  } catch {
    // The current Player View remains usable if history replacement is blocked.
  }
}

export function PlayerSessionAccessPage() {
  usePlayerPwaMetadata()
  const { token = '' } = useParams()
  const accessQuery = useQuery({
    queryKey: ['playerSessionAccess', token],
    queryFn: ({ signal }) => resolvePlayerSessionAccess(token, signal),
    enabled: token.length > 0,
    retry: false,
  })

  useEffect(() => {
    if (accessQuery.data === undefined) return
    if (rememberPlayerPwaBinding(token, accessQuery.data)) {
      replaceBootstrapUrlIfSafe()
    }
  }, [accessQuery.data, token])

  useEffect(() => {
    const worker = navigator.serviceWorker
    if (typeof worker?.addEventListener !== 'function' ||
        typeof worker.removeEventListener !== 'function') return
    const onMessage = (event: MessageEvent<unknown>) => {
      handlePlayerTurnSoundMessage(event.data)
    }
    worker.addEventListener('message', onMessage)
    return () => worker.removeEventListener('message', onMessage)
  }, [])

  if (accessQuery.isPending) {
    return (
      <main className="player-session-state" aria-live="polite">
        <p className="eyebrow">Trạng thái trong phiên</p>
        <h1>Đang xác minh liên kết của bạn…</h1>
      </main>
    )
  }

  if (accessQuery.isError) {
    const notFound = accessQuery.error instanceof HttpError
      && accessQuery.error.status === 404
    return (
      <main className="player-session-state" role={notFound ? undefined : 'alert'}>
        <p className="eyebrow">Trạng thái trong phiên</p>
        <h1>{notFound ? 'Không tìm thấy liên kết' : 'Không thể mở liên kết'}</h1>
        <p>
          {notFound
            ? 'Liên kết bạn yêu cầu không khả dụng.'
            : 'Không thể xác minh liên kết lúc này.'}
        </p>
        {!notFound && (
          <button
            className="player-session-refresh"
            type="button"
            disabled={accessQuery.isFetching}
            onClick={() => void accessQuery.refetch()}
          >
            {accessQuery.isFetching ? 'Đang thử lại…' : 'Thử lại'}
          </button>
        )}
      </main>
    )
  }

  return (
    <ResolvedPlayerAccess
      key={accessQuery.data.sessionParticipantId}
      initialAccess={accessQuery.data}
      token={token}
    />
  )
}
