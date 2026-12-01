import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import {
  resolvePlayerSessionAccess,
  setPlayerPhoneNumber,
} from '../../api/playerSessionAccessApi'
import { HttpError } from '../../api/http'
import { rememberPlayerPwaBinding } from '../../lib/playerPwaIdentity'
import { PlayerSessionView } from './PlayerSessionPage'

export function PlayerSessionAccessPage({
  tokenOverride,
}: {
  readonly tokenOverride?: string
} = {}) {
  const { token: routeToken = '' } = useParams()
  const token = tokenOverride ?? routeToken
  const [phoneNumber, setPhoneNumber] = useState('')
  const accessQuery = useQuery({
    queryKey: ['playerSessionAccess', token],
    queryFn: ({ signal }) => resolvePlayerSessionAccess(token, signal),
    enabled: token.length > 0,
    retry: false,
  })
  const phoneMutation = useMutation({
    mutationFn: () => setPlayerPhoneNumber(token, phoneNumber),
    retry: false,
  })

  useEffect(() => {
    if (accessQuery.data === undefined) return
    if (!rememberPlayerPwaBinding(token, accessQuery.data)) return
    if (!window.location.pathname.startsWith('/player-session/')) return
    try {
      window.history.replaceState(window.history.state, '', '/player-app')
    } catch {
      // Player View still works if history replacement is unavailable.
    }
  }, [accessQuery.data, token])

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

  const access = phoneMutation.data ?? accessQuery.data
  const phoneLast4 = typeof access.phoneLast4 === 'string'
    ? access.phoneLast4
    : null

  const submitPhone = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (phoneNumber.trim().length === 0 || phoneMutation.isPending) return
    phoneMutation.mutate()
  }

  const profileNotice = access.phoneLast4 === null ? (
    <section
      className="player-phone-optional"
      aria-labelledby="optional-phone-heading"
    >
      <div>
        <p className="eyebrow">Thông tin liên hệ</p>
        <h2 id="optional-phone-heading">
          Thêm số điện thoại (không bắt buộc)
        </h2>
        <p>
          Bạn có thể bỏ qua bước này và vẫn xem trạng thái, nhận thông báo
          và xác nhận đã thấy bình thường. Số điện thoại chỉ giúp host nhận
          diện người chơi rõ hơn.
        </p>
      </div>
      <form className="player-phone-form" onSubmit={submitPhone}>
        <label htmlFor="player-phone-number">Số điện thoại</label>
        <input
          id="player-phone-number"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          placeholder="Ví dụ: 0912345678"
          value={phoneNumber}
          disabled={phoneMutation.isPending}
          onChange={(event) => setPhoneNumber(event.target.value)}
        />
        <button
          className="player-session-refresh"
          disabled={phoneMutation.isPending || phoneNumber.trim().length === 0}
        >
          {phoneMutation.isPending ? 'Đang lưu…' : 'Lưu số điện thoại'}
        </button>
      </form>
      {phoneMutation.isError && (
        <p className="player-session-warning" role="alert">
          {phoneMutation.error instanceof HttpError
            ? phoneMutation.error.message
            : 'Không thể lưu số điện thoại. Hãy thử lại.'}
        </p>
      )}
    </section>
  ) : undefined

  return (
    <PlayerSessionView
      sessionId={access.sessionId}
      sessionParticipantId={access.sessionParticipantId}
      personalAccessToken={token}
      phoneLast4={phoneLast4}
      profileNotice={profileNotice}
    />
  )
}
