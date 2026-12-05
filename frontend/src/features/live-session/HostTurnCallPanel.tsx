import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { getSessionTurnCalls, replaceMatchParticipant, resendTurnCall } from '../../api/liveSessionApi'
import type { TurnCallResponse } from '../../api/contracts'
import { sortPlayersByName } from '../../lib/playerNameOrder'
import type { ParticipantView, TeamMemberView } from './liveSessionModel'

type Replacement = {
  matchId: string
  oldId: string
  newId: string
  slotLabel: string
  oldName: string
  newName: string
}

export function HostTurnCallPanel({
  sessionId,
  matchId,
  courtName,
  matchMembers,
  replacementCandidates,
}: {
  readonly sessionId: string
  readonly matchId: string
  readonly courtName?: string
  readonly matchMembers: readonly TeamMemberView[]
  readonly replacementCandidates: readonly ParticipantView[]
}) {
  const queryClient = useQueryClient()
  const callsKey = ['sessionTurnCalls', sessionId] as const
  // Observe the global query without adding per-court GETs.
  const calls = useQuery({ queryKey: callsKey, queryFn: ({ signal }) => getSessionTurnCalls(sessionId, signal), enabled: false })
  const resendLocked = useRef(false)
  const resend = useMutation({
    retry: false,
    mutationFn: (call: TurnCallResponse) => resendTurnCall(sessionId, call.id, call.expiresAt),
    onSettled: async () => {
      try { await queryClient.invalidateQueries({ queryKey: callsKey, exact: true }) }
      finally { resendLocked.current = false }
    },
  })
  const headingId = useId()
  const descriptionId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const locked = useRef(false)
  const [selection, setSelection] = useState<Replacement | null>(null)
  const [busy, setBusy] = useState(false)
  const [needsRefresh, setNeedsRefresh] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const candidates = sortPlayersByName(replacementCandidates.filter(candidate =>
    candidate.status === 'WAITING' && !candidate.dataUnavailable &&
    !matchMembers.some(member => member.sessionParticipantId === candidate.sessionParticipantId),
  ))
  const replacement = useMutation({
    retry: false,
    mutationFn: (choice: Replacement) => replaceMatchParticipant(
      choice.matchId, choice.oldId, { replacementSessionParticipantId: choice.newId },
    ),
  })
  const stale = selection !== null && (
    selection.matchId !== matchId ||
    !matchMembers.some(member => member.sessionParticipantId === selection.oldId && member.slotLabel === selection.slotLabel && !member.dataUnavailable) ||
    !candidates.some(candidate => candidate.sessionParticipantId === selection.newId)
  )

  useEffect(() => {
    const element = dialog.current
    if (selection && element && !element.open) element.showModal()
    return () => { if (element?.open) element.close() }
  }, [selection])

  async function refreshAuthoritative() {
    const results = await Promise.allSettled([
      queryClient.invalidateQueries({ queryKey: ['sessionMatches', sessionId], exact: true }, { throwOnError: true }),
      queryClient.invalidateQueries({ queryKey: ['sessionParticipants', sessionId], exact: true }, { throwOnError: true }),
    ])
    // An offline/paused query can resolve without fetching. Do not silently unlock.
    const current = ['sessionMatches', 'sessionParticipants'].map(key => queryClient.getQueryState([key, sessionId]))
    return results.every(result => result.status === 'fulfilled') && current.every(state =>
      state === undefined || (state.status === 'success' && state.fetchStatus === 'idle' && !state.isInvalidated),
    )
  }

  function cancelSelection() {
    if (locked.current) return
    setSelection(null)
  }

  async function confirmSelection() {
    if (!selection || stale || locked.current || needsRefresh) return
    // Ref is synchronous, so even two clicks before the next render cannot submit twice.
    locked.current = true
    setBusy(true)
    setFeedback(null)
    let succeeded = false
    let mutationError: unknown
    try {
      await replacement.mutateAsync(selection)
      succeeded = true
    } catch (error) {
      mutationError = error
    }
    try {
      const refreshed = await refreshAuthoritative()
      setNeedsRefresh(!refreshed)
      if (!refreshed) {
        setFeedback(succeeded
          ? 'Đã gửi yêu cầu đổi người nhưng chưa đồng bộ được dữ liệu. Hãy làm mới trước khi đổi tiếp.'
          : 'Không thể xác nhận kết quả đổi người. Hãy làm mới dữ liệu trước khi thử lại.')
      } else if (!succeeded) {
        setFeedback(`Không thể đổi người: ${mutationError instanceof Error ? mutationError.message : 'hãy kiểm tra lại danh sách.'}`)
      }
    } finally {
      setSelection(null)
      setBusy(false)
      locked.current = false
    }
  }

  async function retryRefresh() {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    try {
      const refreshed = await refreshAuthoritative()
      setNeedsRefresh(!refreshed)
      setFeedback(refreshed ? null : 'Chưa đồng bộ được dữ liệu. Hãy thử làm mới lại.')
    } finally {
      setBusy(false)
      locked.current = false
    }
  }

  return (
    <section className="host-turn-calls" aria-labelledby={`turn-calls-${matchId}`}>
      <h4 id={`turn-calls-${matchId}`}>Đang thi đấu</h4>
      <p className="turn-call-note">
        Xác nhận đã thấy chỉ theo dõi lệnh gọi; không thay đổi trạng thái trận đang chơi.
      </p>
      <ul>
        {matchMembers.map(member => {
          const participantId = member.sessionParticipantId
          const call = Array.isArray(calls.data) ? calls.data.find(item =>
            item.matchId === matchId && item.sessionParticipantId === participantId) : undefined
          const pending = call && call.acknowledgedAt === null && call.arrivedAt === null &&
            (call.status === 'NOT_ACKNOWLEDGED' || call.status === 'OVERDUE')
          return (
            <li key={`${member.teamSide}-${member.teamSlot}`}>
              <span className="turn-call-player">
                <strong>{member.slotLabel}</strong> {member.displayName}
              </span>
              {call && call.status !== 'CANCELLED' && (
                <span className="turn-call-note" role="status">
                  {call.status === 'ARRIVED' ? 'Đã tới sân' : call.status === 'ACKNOWLEDGED' ? 'Đã thấy'
                    : call.status === 'OVERDUE' ? 'Quá hạn · Chưa thấy' : 'Chưa thấy'}
                </span>
              )}
              {pending && (
                <button type="button" className="secondary-action-button"
                  aria-label={`Gửi lại cho ${member.displayName}`}
                  disabled={resend.isPending || calls.isError || calls.isFetching || busy || needsRefresh}
                  onClick={() => {
                    if (resendLocked.current || resend.isPending || calls.isError || calls.isFetching) return
                    resendLocked.current = true
                    resend.mutate(call)
                  }}>Gửi lại</button>
              )}
              {participantId !== null && !member.dataUnavailable && (
                <div className="turn-call-replacement">
                  <select
                    aria-label={`Người thay cho ${member.displayName}`}
                    value={selection?.oldId === participantId ? selection.newId : ''}
                    disabled={busy || needsRefresh || candidates.length === 0}
                    onChange={event => {
                      if (locked.current || needsRefresh) return
                      const candidate = candidates.find(item => item.sessionParticipantId === event.target.value)
                      if (!candidate) return
                      setFeedback(null)
                      setSelection({ matchId, oldId: participantId, newId: candidate.sessionParticipantId,
                        slotLabel: member.slotLabel, oldName: member.displayName, newName: candidate.displayName })
                    }}
                  >
                    <option value="">Đổi người</option>
                    {candidates.map(candidate => (
                      <option key={candidate.sessionParticipantId} value={candidate.sessionParticipantId}>
                        {candidate.displayName} (#{candidate.participantCode})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {candidates.length === 0 && <p className="turn-call-note">Hiện không có người chơi đang chờ để thay.</p>}
      {resend.isError && <p className="action-feedback" role="alert">Chưa xác minh được lần gửi lại. Kiểm tra trạng thái trước khi thử lại.</p>}
      {feedback && <p className="action-feedback" role="alert">{feedback}</p>}
      {needsRefresh && <button className="secondary-action-button" type="button" disabled={busy} onClick={() => void retryRefresh()}>Làm mới dữ liệu</button>}
      {selection && (
        <dialog ref={dialog} className="turn-call-replacement-dialog" aria-labelledby={headingId} aria-describedby={descriptionId}
          onCancel={event => { event.preventDefault(); cancelSelection() }}>
          <h4 id={headingId}>Xác nhận đổi người</h4>
          <p id={descriptionId}>Bạn có muốn thay <strong>{selection.oldName}</strong> bằng <strong>{selection.newName}</strong> không?</p>
          <p className="turn-call-note">{courtName ? `${courtName} · ` : ''}Vị trí {selection.slotLabel}</p>
          {stale && <p role="alert">Danh sách đã thay đổi. Hãy hủy và chọn lại người thay.</p>}
          {busy && <p role="status">Đang đổi người và đồng bộ dữ liệu…</p>}
          <div className="turn-call-dialog-actions">
            <button className="secondary-action-button" type="button" disabled={busy} onClick={cancelSelection}>Hủy</button>
            <button className="primary-action-button" type="button" disabled={busy || stale || needsRefresh} onClick={() => void confirmSelection()}>Xác nhận đổi</button>
          </div>
        </dialog>
      )}
    </section>
  )
}
