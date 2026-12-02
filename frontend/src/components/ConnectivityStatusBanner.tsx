import { useEffect, useMemo, useState } from 'react'
import './ConnectivityStatusBanner.css'

export const CONNECTIVITY_STALE_AFTER_MS = 20_000
export const CONNECTIVITY_RECONNECTED_NOTICE_MS = 8_000

function onlineNow(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine
}

function formatClock(timestamp: number | undefined): string {
  if (!timestamp || timestamp <= 0) return 'chưa có dữ liệu'
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(timestamp))
}

export function ConnectivityStatusBanner({
  lastUpdatedAt,
  realtimeConnected = false,
  hasBackgroundError = false,
  isRefreshing,
  onRetry,
  terminal = false,
}: {
  readonly lastUpdatedAt?: number
  readonly realtimeConnected?: boolean
  readonly hasBackgroundError?: boolean
  readonly isRefreshing: boolean
  readonly onRetry: () => void | Promise<void>
  readonly terminal?: boolean
}) {
  const [online, setOnline] = useState(onlineNow)
  const [reconnectedAt, setReconnectedAt] = useState<number | null>(null)
  const [clock, setClock] = useState(() => Date.now())

  useEffect(() => {
    const handleOffline = () => {
      setOnline(false)
      setReconnectedAt(null)
      setClock(Date.now())
    }
    const handleOnline = () => {
      setOnline(true)
      const now = Date.now()
      setReconnectedAt(now)
      setClock(now)
    }
    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    return () => {
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
    }
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 5_000)
    return () => window.clearInterval(timer)
  }, [])

  const reconnected =
    online &&
    reconnectedAt !== null &&
    clock - reconnectedAt < CONNECTIVITY_RECONNECTED_NOTICE_MS
  const stale = useMemo(
    () =>
      online &&
      !terminal &&
      !realtimeConnected &&
      lastUpdatedAt !== undefined &&
      lastUpdatedAt > 0 &&
      clock - lastUpdatedAt > CONNECTIVITY_STALE_AFTER_MS,
    [clock, lastUpdatedAt, online, realtimeConnected, terminal],
  )
  const lastUpdatedLabel = formatClock(lastUpdatedAt)

  let tone: 'offline' | 'recovering' | 'warning' | 'healthy' | 'idle' = 'idle'
  let title = terminal ? 'Phiên đã kết thúc' : 'Đang đồng bộ dữ liệu'
  let detail = terminal
    ? `Dữ liệu cuối cùng lúc ${lastUpdatedLabel}.`
    : `Cập nhật gần nhất ${lastUpdatedLabel}.`

  if (!online) {
    tone = 'offline'
    title = 'Mất kết nối mạng'
    detail = `Đang hiển thị dữ liệu gần nhất. Cập nhật cuối lúc ${lastUpdatedLabel}.`
  } else if (reconnected) {
    tone = 'recovering'
    title = 'Đã kết nối lại'
    detail = 'Hệ thống đang đồng bộ dữ liệu mới nhất.'
  } else if (hasBackgroundError) {
    tone = 'warning'
    title = 'Đồng bộ nền chưa ổn định'
    detail = `Dữ liệu gần nhất vẫn được giữ lại. Cập nhật cuối lúc ${lastUpdatedLabel}.`
  } else if (stale) {
    tone = 'warning'
    title = 'Dữ liệu có thể đang cũ'
    detail = `Realtime chưa kết nối; đồng bộ gần nhất lúc ${lastUpdatedLabel}.`
  } else if (realtimeConnected && !terminal) {
    tone = 'healthy'
    title = 'Realtime đang kết nối'
    detail = `Cập nhật dữ liệu gần nhất lúc ${lastUpdatedLabel}.`
  } else if (!terminal) {
    title = 'Đang dùng đồng bộ dự phòng'
    detail = `Polling vẫn hoạt động. Cập nhật gần nhất lúc ${lastUpdatedLabel}.`
  }

  const allowRetry = online && !terminal && tone !== 'healthy'

  return (
    <aside
      className={`connectivity-status-banner ${tone}`}
      role={tone === 'offline' || tone === 'warning' ? 'alert' : 'status'}
      aria-live="polite"
    >
      <div>
        <strong>{title}</strong>
        <span>{detail}</span>
      </div>
      {allowRetry && (
        <button
          type="button"
          disabled={isRefreshing}
          onClick={() => void onRetry()}
        >
          {isRefreshing ? 'Đang đồng bộ…' : 'Thử đồng bộ lại'}
        </button>
      )}
    </aside>
  )
}
