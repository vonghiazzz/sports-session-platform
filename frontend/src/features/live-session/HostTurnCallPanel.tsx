import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { replaceMatchParticipant } from '../../api/liveSessionApi'
import type { ParticipantView, TeamMemberView } from './liveSessionModel'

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
  const [replacementByParticipant, setReplacementByParticipant] = useState<
    Readonly<Record<string, string>>
  >({})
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

  return (
    <section className="host-turn-calls" aria-labelledby={`turn-calls-${matchId}`}>
      <h4 id={`turn-calls-${matchId}`}>Đang thi đấu</h4>
      <p className="turn-call-note">
        Trạng thái trận đấu là nguồn sự thật. Lịch sử “Đã thấy/Chưa thấy” vẫn được giữ để audit nhưng không còn là hành động bắt buộc khi trận đã bắt đầu.
      </p>
      <ul>
        {matchMembers.map((member) => {
          const participantId = member.sessionParticipantId
          const selected = participantId === null
            ? ''
            : replacementByParticipant[participantId] ?? ''

          return (
            <li key={`${member.teamSide}-${member.teamSlot}`}>
              <span className="turn-call-player">
                <strong>{member.slotLabel}</strong> {member.displayName}
              </span>
              <span className="turn-call-badge turn-call-seen">
                Đang thi đấu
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
