import { useMemo } from 'react'
import { readPlayerPwaBinding } from '../../lib/playerPwaIdentity'
import { PlayerSessionAccessPage } from './PlayerSessionAccessPage'

export function PlayerPwaLaunchPage() {
  const binding = useMemo(() => readPlayerPwaBinding(), [])

  if (binding === null) {
    return (
      <main className="player-session-state">
        <p className="eyebrow">Người chơi — Phiên thể thao</p>
        <h1>Cần quét lại QR</h1>
        <p>
          Thiết bị này chưa khôi phục được danh tính người chơi đã xác minh.
        </p>
        <p>
          Hãy mở camera hoặc trình quét QR trên iPhone và quét lại mã cá nhân
          do host cung cấp. Không cần nhập lại số điện thoại nếu hồ sơ đã có.
        </p>
      </main>
    )
  }

  return <PlayerSessionAccessPage tokenOverride={binding.token} />
}
