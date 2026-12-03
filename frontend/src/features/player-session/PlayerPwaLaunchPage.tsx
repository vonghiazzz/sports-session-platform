import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { HttpError } from '../../api/http'
import { resolvePlayerSessionAccess } from '../../api/playerSessionAccessApi'
import {
  bindingMatchesAccess,
  clearPlayerPwaBinding,
  readPlayerPwaBinding,
} from '../../lib/playerPwaIdentity'
import { ResolvedPlayerAccess } from './ResolvedPlayerAccess'
import { PlayerQrRescanButton } from './PlayerQrRescanButton'
import { usePlayerPwaMetadata } from './usePlayerPwaMetadata'

function RecoveryView({
  title,
  message,
}: {
  readonly title: string
  readonly message: string
}) {
  return (
    <main className="player-session-state">
      <p className="eyebrow">Người chơi — Phiên thể thao</p>
      <h1>{title}</h1>
      <p>{message}</p>
      <p>
        Quét lại mã cá nhân do người quản lý cung cấp. Màn hình Người chơi sẽ tự lưu lại phiên
        mới nếu trình duyệt cho phép.
      </p>
      <PlayerQrRescanButton label="Mở camera quét QR" />
    </main>
  )
}

export function PlayerPwaLaunchPage() {
  usePlayerPwaMetadata()
  const [binding] = useState(readPlayerPwaBinding)
  const accessQuery = useQuery({
    queryKey: ['playerPwaLaunch', binding?.sessionParticipantId],
    queryFn: ({ signal }) => resolvePlayerSessionAccess(binding!.token, signal),
    enabled: binding !== null,
    retry: false,
  })

  if (binding === null) {
    return (
      <RecoveryView
        title="Cần quét lại QR"
        message="Thiết bị này chưa có thông tin người chơi đã lưu."
      />
    )
  }

  if (accessQuery.isPending) {
    return (
      <main className="player-session-state" aria-live="polite">
        <p className="eyebrow">Người chơi — Phiên thể thao</p>
        <h1>Đang khôi phục màn hình Người chơi…</h1>
      </main>
    )
  }

  if (accessQuery.isError) {
    const expired = accessQuery.error instanceof HttpError
      && accessQuery.error.status === 404
    if (expired) clearPlayerPwaBinding()
    return (
      <RecoveryView
        title={expired ? 'Phiên cũ không còn khả dụng' : 'Chưa thể khôi phục màn hình Người chơi'}
        message={
          expired
            ? 'Liên kết người chơi đã lưu không còn hợp lệ. Hãy quét QR của phiên mới.'
            : 'Không thể xác minh người chơi lúc này. Hãy kiểm tra mạng rồi mở lại ứng dụng.'
        }
      />
    )
  }

  if (!bindingMatchesAccess(binding, accessQuery.data)) {
    clearPlayerPwaBinding()
    return (
      <RecoveryView
        title="Cần xác minh lại người chơi"
        message="Thông tin đã lưu không khớp với màn hình Người chơi hiện tại."
      />
    )
  }

  return (
    <ResolvedPlayerAccess
      key={binding.sessionParticipantId}
      initialAccess={accessQuery.data}
      token={binding.token}
    />
  )
}
