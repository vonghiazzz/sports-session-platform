import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import type { PlayerPushSubscriptionRequest } from '../../api/contracts'
import { HttpError } from '../../api/http'
import { savePlayerPushSubscription } from '../../api/playerSessionAccessApi'
import { getPlayerPwaEnvironment } from '../../lib/playerPwaEnvironment'
import {
  enablePlayerPush,
  getPlayerPushStatus,
  serializePlayerPushSubscription,
} from './playerWebPush'

type OptInStatus = ReturnType<typeof getPlayerPushStatus>
  | 'enabling' | 'enabled' | 'save-error' | 'conflict'

const PUSH_STATUS_MESSAGE: Record<Exclude<OptInStatus, 'unsupported' | 'denied'>, string> = {
  unconfigured: 'Thông báo tới lượt chưa được cấu hình.',
  idle: 'Chưa bật thông báo tới lượt trên trình duyệt này.',
  enabling: 'Đang bật thông báo tới lượt…',
  enabled: 'Đã bật thông báo tới lượt trên thiết bị này.',
  error: 'Không thể bật thông báo lúc này. Vui lòng thử lại.',
  'save-error': 'Chưa lưu được đăng ký thông báo. Vui lòng thử lại.',
  conflict: 'Trình duyệt này đã đăng ký thông báo cho người tham gia khác. Hãy dùng hồ sơ trình duyệt hoặc thiết bị khác.',
}

function pushStatusMessage(status: OptInStatus): string {
  const environment = getPlayerPwaEnvironment()
  if (status === 'unsupported' && environment.isIos && !environment.isStandalone) {
    return 'Trên iPhone, hãy thêm màn hình Người chơi vào Màn hình chính, mở ứng dụng “Người chơi”, rồi bật thông báo.'
  }
  if (status === 'denied' && environment.isIos && environment.isStandalone) {
    return 'Thông báo đang bị tắt. Mở Cài đặt iPhone > Thông báo > Người chơi > bật Cho phép thông báo, rồi mở lại ứng dụng.'
  }
  if (status === 'denied') {
    return 'Trình duyệt đã chặn thông báo. Hãy mở cài đặt thông báo của trình duyệt hoặc ứng dụng rồi cấp lại quyền.'
  }
  if (status === 'unsupported') {
    return 'Trình duyệt này chưa hỗ trợ thông báo tới lượt. Bạn vẫn có thể xem trạng thái phiên.'
  }
  return PUSH_STATUS_MESSAGE[status]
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
        {pushStatusMessage(status)}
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
