import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import {
  acknowledgeTurnCall,
  getPlayerTurnCalls,
} from '../../api/playerSessionAccessApi'
import type { TurnCallResponse } from '../../api/contracts'

const POLL_INTERVAL_MS = 5_000

function stateLabel(call: TurnCallResponse): string {
  switch (call.status) {
    case 'ACKNOWLEDGED':
      return 'Đã xác nhận'
    case 'ARRIVED':
      return 'Đã tới sân'
    case 'OVERDUE':
      return 'Quá 30 giây — chưa xác nhận đã thấy'
    case 'CANCELLED':
      return 'Lệnh gọi đã hủy'
    case 'NOT_ACKNOWLEDGED':
      return 'Vui lòng xác nhận bạn đã thấy thông báo'
  }
}

export function PlayerTurnCallCard({
  token,
  call: snapshotCall,
  onActiveTurn,
}: {
  readonly token: string
  readonly call?: TurnCallResponse | null
  readonly onActiveTurn?: (id: string) => void
}) {
  const queryClient = useQueryClient()
  const acknowledging = useRef(false)
  const queryKey = ['playerTurnCalls', token] as const
  const calls = useQuery({
    queryKey,
    queryFn: ({ signal }) => getPlayerTurnCalls(token, signal),
    enabled: snapshotCall === undefined,
    retry: false,
    refetchInterval: snapshotCall === undefined ? POLL_INTERVAL_MS : false,
  })
  const acknowledgement = useMutation({
    mutationFn: (turnCallId: string) => acknowledgeTurnCall(token, turnCallId),
    onSuccess: (updated) => {
      if (snapshotCall === undefined) {
        queryClient.setQueryData<readonly TurnCallResponse[]>(queryKey, (current) =>
          (current ?? []).map((call) => (call.id === updated.id ? updated : call)),
        )
      } else {
        void queryClient.invalidateQueries({
          queryKey: ['playerSessionSnapshot', token],
          exact: true,
        })
      }
    },
    onSettled: () => {
      acknowledging.current = false
    },
  })
  const sourceCall = snapshotCall === undefined ? calls.data?.[0] : snapshotCall
  const call = acknowledgement.data?.id === sourceCall?.id
    ? acknowledgement.data
    : sourceCall

  const authoritative = snapshotCall !== undefined || (calls.isSuccess && !calls.isFetching && !calls.isError)
  const activeId = authoritative && call && call.acknowledgedAt === null &&
    (call.status === 'NOT_ACKNOWLEDGED' || call.status === 'OVERDUE') ? call.id : null
  useEffect(() => {
    if (activeId !== null) onActiveTurn?.(activeId)
  }, [activeId, onActiveTurn])

  if (call == null || call.status === 'CANCELLED') {
    return null
  }

  return (
    <section
      className={`player-turn-call player-turn-call-${call.status.toLowerCase()}`}
      aria-live="polite"
      aria-labelledby="player-turn-call-heading"
    >
      <p className="eyebrow">Lệnh gọi vào sân</p>
      <h2 id="player-turn-call-heading">TỚI LƯỢT BẠN</h2>
      <p className="player-turn-call-court">{call.courtName ?? 'Sân thi đấu'}</p>
      <p>{stateLabel(call)}</p>
      {call.acknowledgedAt === null && call.status !== 'ARRIVED' && (
        <button
          className="primary-action-button"
          type="button"
          disabled={acknowledgement.isPending}
          onClick={() => {
            if (acknowledging.current) return
            acknowledging.current = true
            acknowledgement.mutate(call.id)
          }}
        >
          {acknowledgement.isPending ? 'ĐANG XÁC NHẬN…' : 'TÔI ĐÃ THẤY'}
        </button>
      )}
      {acknowledgement.isError && (
        <p className="player-session-warning" role="alert">
          Chưa thể xác nhận. Vui lòng thử lại.
        </p>
      )}
    </section>
  )
}
