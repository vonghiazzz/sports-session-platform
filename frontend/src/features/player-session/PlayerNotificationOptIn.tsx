import { useState } from 'react'
import {
  enablePlayerPush,
  getPlayerPushStatus,
  type PlayerPushStatus,
} from './playerWebPush'

const PUSH_STATUS_MESSAGE: Record<PlayerPushStatus, string> = {
  unsupported: 'Trình duyệt này chưa hỗ trợ thông báo tới lượt. Bạn vẫn có thể xem trạng thái phiên.',
  unconfigured: 'Thông báo tới lượt chưa được cấu hình.',
  idle: 'Chưa bật thông báo tới lượt trên trình duyệt này.',
  enabling: 'Đang bật thông báo tới lượt…',
  enabled: 'Đã bật thông báo trên trình duyệt này. Chức năng gửi thông báo chưa hoạt động.',
  denied: 'Trình duyệt đã chặn thông báo. Bạn có thể đổi quyền trong cài đặt trình duyệt rồi tải lại trang.',
  error: 'Không thể bật thông báo lúc này. Vui lòng thử lại.',
}

export function PlayerNotificationOptIn() {
  const [status, setStatus] = useState(getPlayerPushStatus)
  const showAction = status === 'idle' || status === 'enabling' || status === 'error'

  async function handleEnable() {
    setStatus('enabling')
    setStatus(await enablePlayerPush())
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
