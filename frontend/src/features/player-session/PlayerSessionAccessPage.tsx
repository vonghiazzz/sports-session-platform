import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import {
  resolvePlayerSessionAccess,
  setPlayerPhoneNumber,
} from '../../api/playerSessionAccessApi'
import { HttpError } from '../../api/http'
import { PlayerSessionView } from './PlayerSessionPage'

export function PlayerSessionAccessPage() {
  const { token = '' } = useParams()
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

  if (access.phoneLast4 === null) {
    const submitPhone = (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      if (phoneNumber.trim().length === 0 || phoneMutation.isPending) return
      phoneMutation.mutate()
    }

    return (
      <main className="player-session-state">
        <p className="eyebrow">Xác nhận người chơi</p>
        <h1>{access.playerDisplayName ?? 'Người chơi'}</h1>
        <p>
          Hồ sơ này chưa có số điện thoại. Nhập số điện thoại để xác nhận
          danh tính trước khi mở trạng thái trong phiên.
        </p>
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
            {phoneMutation.isPending ? 'Đang lưu…' : 'Lưu và tiếp tục'}
          </button>
        </form>
        {phoneMutation.isError && (
          <p className="player-session-warning" role="alert">
            {phoneMutation.error instanceof HttpError
              ? phoneMutation.error.message
              : 'Không thể lưu số điện thoại. Hãy thử lại.'}
          </p>
        )}
      </main>
    )
  }

  return (
    <PlayerSessionView
      sessionId={access.sessionId}
      sessionParticipantId={access.sessionParticipantId}
      personalAccessToken={token}
      phoneLast4={phoneLast4}
    />
  )
}
