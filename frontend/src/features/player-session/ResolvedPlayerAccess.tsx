import { useMutation } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { handlePlayerTurnSoundMessage } from './playerTurnSound'
import type { PlayerSessionAccessResponse } from '../../api/contracts'
import { HttpError } from '../../api/http'
import { setPlayerPhoneNumber } from '../../api/playerSessionAccessApi'
import { PlayerSessionView } from './PlayerSessionPage'

export function ResolvedPlayerAccess({
  initialAccess,
  token,
}: {
  readonly initialAccess: PlayerSessionAccessResponse
  readonly token: string
}) {
  // Both QR bootstrap and installed /player-app use this verified Player view.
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

  const [access, setAccess] = useState(initialAccess)
  const [phoneNumber, setPhoneNumber] = useState('')
  const phoneMutation = useMutation({
    mutationFn: () => setPlayerPhoneNumber(token, phoneNumber),
    retry: false,
    onSuccess: setAccess,
  })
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
          và xác nhận đã thấy bình thường. Số điện thoại chỉ giúp người tổ chức nhận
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
