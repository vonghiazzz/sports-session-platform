import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { TurnCallResponse, TurnCallStatus } from '../../api/contracts'
import {
  getSessionTurnCalls,
  markTurnCallArrived,
} from '../../api/liveSessionApi'
import { LIVE_SESSION_POLL_INTERVAL_MS } from './useLiveSessionData'

const LABELS: Readonly<Record<TurnCallStatus, string>> = {
  NOT_ACKNOWLEDGED: 'Chưa xác nhận',
  ACKNOWLEDGED: 'Đã thấy',
  ARRIVED: 'Đã tới sân',
  OVERDUE: 'Quá 30 giây — chưa tới sân',
  CANCELLED: 'Đã hủy',
}

export function HostTurnCallPanel({
  sessionId,
  matchId,
}: {
  readonly sessionId: string
  readonly matchId: string
}) {
  const queryClient = useQueryClient()
  const queryKey = ['sessionTurnCalls', sessionId] as const
  const calls = useQuery({
    queryKey,
    queryFn: ({ signal }) => getSessionTurnCalls(sessionId, signal),
    refetchInterval: LIVE_SESSION_POLL_INTERVAL_MS,
  })
  const arrival = useMutation({
    mutationFn: (turnCallId: string) => markTurnCallArrived(sessionId, turnCallId),
    onSuccess: (updated) => {
      queryClient.setQueryData<readonly TurnCallResponse[]>(queryKey, (current) =>
        (current ?? []).map((call) => (call.id === updated.id ? updated : call)),
      )
    },
  })
  const matchCalls = (calls.data ?? []).filter((call) => call.matchId === matchId)

  if (calls.isPending) {
    return <p className="turn-call-loading">Đang tải xác nhận người chơi…</p>
  }
  if (calls.isError) {
    return <p className="action-feedback" role="status">Không thể tải trạng thái vào sân.</p>
  }

  return (
    <section className="host-turn-calls" aria-labelledby={`turn-calls-${matchId}`}>
      <h4 id={`turn-calls-${matchId}`}>Xác nhận vào sân</h4>
      <ul>
        {matchCalls.map((call) => (
          <li key={call.id}>
            <span>{call.playerDisplayName}</span>
            <span className={`turn-call-badge turn-call-${call.status.toLowerCase()}`}>
              {LABELS[call.status]}
            </span>
            {call.status !== 'ARRIVED' && call.status !== 'CANCELLED' && (
              <button
                type="button"
                disabled={arrival.isPending}
                onClick={() => arrival.mutate(call.id)}
              >
                Đã tới sân
              </button>
            )}
          </li>
        ))}
      </ul>
      {matchCalls.length === 0 && <p>Chưa có lệnh gọi vào sân.</p>}
      {arrival.isError && <p className="action-feedback" role="status">Chưa thể cập nhật trạng thái tới sân.</p>}
    </section>
  )
}
