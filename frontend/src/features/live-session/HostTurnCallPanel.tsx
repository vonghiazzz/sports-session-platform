import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import type { TurnCallResponse } from '../../api/contracts'
import {
  getSessionTurnCalls,
  replaceMatchParticipant,
} from '../../api/liveSessionApi'
import type { ParticipantView, TeamMemberView } from './liveSessionModel'
import { LIVE_SESSION_POLL_INTERVAL_MS } from './useLiveSessionData'

function notificationLabel(status: TurnCallResponse['status']) {
  return status === 'ACKNOWLEDGED' || status === 'ARRIVED'
    ? 'Đã thấy'
    : 'Chưa thấy'
}

export function HostTurnCallPanel({
  sessionId,
  matchId,
  matchMembers,
  replacementCandidates,
}: {
  readonly sessionId: string
  readonly matchId: string
  readonly matchMembers: readonly TeamMemberView[]
  readonly replacementCandidates: readonly ParticipantView[]
}) {
  const queryClient = useQueryClient()
  const queryKey = ['sessionTurnCalls', sessionId] as const
  const [replacementByParticipant, setReplacementByParticipant] = useState<
    Readonly<Record<string, string>>
  >({})
  const calls = useQuery({
    queryKey,
    queryFn: ({ signal }) => getSessionTurnCalls(sessionId, signal),
    refetchInterval: LIVE_SESSION_POLL_INTERVAL_MS,
  })
  const replacement = useMutation({
    mutationFn: ({
      replacedSessionParticipantId,
      replacementSessionParticipantId,
    }: {
      readonly replacedSessionParticipantId: string
      readonly replacementSessionParticipantId: string
    }) => replaceMatchParticipant(
      matchId,
      replacedSessionParticipantId,
      { replacementSessionParticipantId },
    ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['sessionTurnCalls', sessionId],
          exact: true,
        }),
        queryClient.invalidateQueries({
          queryKey: ['sessionMatches', sessionId],
          exact: true,
        }),
        queryClient.invalidateQueries({
          queryKey: ['sessionParticipants', sessionId],
          exact: true,
        }),
      ])
    },
  })

  const callByParticipantId = useMemo(
    () => new Map(
      (calls.data ?? [])
        .filter((call) => call.matchId === matchId)
        .map((call) => [call.sessionParticipantId, call]),
    ),
    [calls.data, matchId],
  )

  if (calls.isPending) {
    return <p className="turn-call-loading">Đang tải trạng thái thông báo…</p>
  }
  if (calls.isError) {
    return <p className="action-feedback" role="status">Không thể tải trạng thái thông báo.</p>
  }

  return (
    <section className="host-turn-calls" aria-labelledby={`turn-calls-${matchId}`}>
      <h4 id={`turn-calls-${matchId}`}>Trạng thái thông báo</h4>
      <p className="turn-call-note">
        Có thể đổi bất kỳ người đang chơi nào, không phụ thuộc trạng thái “Đã thấy” hay “Chưa thấy”.
      </p>
      <ul>
        {matchMembers.map((member) => {
          const participantId = member.sessionParticipantId
          const call = participantId === null
            ? undefined
            : callByParticipantId.get(participantId)
          const selected = participantId === null
            ? ''
            : replacementByParticipant[participantId] ?? ''

          return (
            <li key={`${member.teamSide}-${member.teamSlot}`}>
              <span className="turn-call-player">
                <strong>{member.slotLabel}</strong> {member.displayName}
              </span>
              <span
                className={`turn-call-badge ${
                  call && (call.status === 'ACKNOWLEDGED' || call.status === 'ARRIVED')
                    ? 'turn-call-seen'
                    : 'turn-call-unseen'
                }`}
              >
                {call ? notificationLabel(call.status) : 'Chưa thấy'}
              </span>
              {participantId !== null && (
                <div className="turn-call-replacement">
                  <select
                    aria-label={`Người thay cho ${member.displayName}`}
                    value={selected}
                    disabled={replacement.isPending}
                    onChange={(event) =>
                      setReplacementByParticipant((current) => ({
                        ...current,
                        [participantId]: event.target.value,
                      }))
                    }
                  >
                    <option value="">Chọn người thay</option>
                    {replacementCandidates.map((candidate) => (
                      <option
                        key={candidate.sessionParticipantId}
                        value={candidate.sessionParticipantId}
                      >
                        {candidate.displayName}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={replacement.isPending || selected === ''}
                    onClick={() => {
                      if (selected === '') return
                      replacement.mutate({
                        replacedSessionParticipantId: participantId,
                        replacementSessionParticipantId: selected,
                      })
                    }}
                  >
                    Đổi người
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {replacementCandidates.length === 0 && (
        <p className="turn-call-note">Hiện không có người chơi đang chờ để thay.</p>
      )}
      {replacement.isError && (
        <p className="action-feedback" role="status">
          Không thể đổi người: {replacement.error instanceof Error
            ? replacement.error.message
            : 'hãy thử lại.'}
        </p>
      )}
    </section>
  )
}
