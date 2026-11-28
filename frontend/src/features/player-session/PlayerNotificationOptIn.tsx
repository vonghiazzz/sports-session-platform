import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import type { PlayerPushSubscriptionRequest } from '../../api/contracts'
import { HttpError } from '../../api/http'
import { savePlayerPushSubscription } from '../../api/playerSessionAccessApi'
import {
  enablePlayerPush,
  getPlayerPushStatus,
  serializePlayerPushSubscription,
} from './playerWebPush'

type OptInStatus = ReturnType<typeof getPlayerPushStatus>
  | 'enabling' | 'enabled' | 'save-error' | 'conflict'

const PUSH_STATUS_MESSAGE: Record<OptInStatus, string> = {
  unsupported: 'Trình duyệt này chưa hỗ trợ thông báo tới lượt. Bạn vẫn có thể xem trạng thái phiên.',
  unconfigured: 'Thông báo tới lượt chưa được cấu hình.',
  idle: 'Chưa bật thông báo tới lượt trên trình duyệt này.',
  enabling: 'Đang bật thông báo tới lượt…',
  enabled: 'Đã bật thông báo tới lượt trên thiết bị này.',
  denied: 'Trình duyệt đã chặn thông báo. Bạn có thể đổi quyền trong cài đặt trình duyệt rồi tải lại trang.',
  error: 'Không thể bật thông báo lúc này. Vui lòng thử lại.',
  'save-error': 'Chưa lưu được đăng ký thông báo. Vui lòng thử lại.',
  conflict: 'Trình duyệt này đã đăng ký thông báo cho người tham gia khác. Hãy dùng hồ sơ trình duyệt hoặc thiết bị khác.',
}

export function PlayerNotificationOptIn({
  token,
  primeAudio,
}: {
  readonly token: string
  readonly primeAudio?: () => void
}) {
  const [status, setStatus] = useState<OptInStatus>(getPlayerPushStatus)
  const busy = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const { mutateAsync: save, reset } = useMutation({
    mutationFn: (subscription: PlayerPushSubscriptionRequest) =>
      savePlayerPushSubscription(token, subscription),
    retry: false,
    gcTime: 0,
  })
  const showAction = status === 'idle' || status === 'enabling' || status === 'error'
    || status === 'save-error' || status === 'conflict'

  async function handleEnable() {
    if (busy.current) return
    busy.current = true
    setStatus('enabling')
    try {
      primeAudio?.()
      const result = await enablePlayerPush()
      if (!mounted.current) return
      if (typeof result === 'string') {
        setStatus(result)
        return
      }

      await save(serializePlayerPushSubscription(result))
      if (mounted.current) setStatus('enabled')
    } catch (error) {
      if (mounted.current) {
        setStatus(error instanceof HttpError && error.status === 409 ? 'conflict' : 'save-error')
      }
    } finally {
      if (mounted.current) reset()
      busy.current = false
    }
  }

  return (
    <div>
      <p className="player-session-notification-status" aria-live="polite">
        {PUSH_STATUS_MESSAGE[status]}
      </p>
      {showAction && (
        <button
          className="player-session-notification-action"
          type="button"
          disabled={status === 'enabling'}
          onClick={() => void handleEnable()}
        >
          Bật thông báo tới lượt
        </button>
      )}
    </div>
  )
}
