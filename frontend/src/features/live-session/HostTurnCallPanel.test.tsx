import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { ParticipantView, TeamMemberView } from './liveSessionModel'
import { HostTurnCallPanel } from './HostTurnCallPanel'

const members: readonly TeamMemberView[] = [
  { sessionParticipantId: 'participant-a', teamSide: 'A', teamSlot: 1, slotLabel: 'A1', displayName: 'Player A', dataUnavailable: false },
  { sessionParticipantId: 'participant-b', teamSide: 'A', teamSlot: 2, slotLabel: 'A2', displayName: 'Player B', dataUnavailable: false },
]

const waiting: readonly ParticipantView[] = [
  {
    sessionParticipantId: 'participant-c', participantCode: 3, buddyPairId: null,
    displayName: 'Player C', status: 'WAITING', skillLevel: 'INTERMEDIATE',
    skillLabel: 'Trung bình', waitingSince: '2026-11-30T09:55:00Z',
    waitingDuration: '5 phút', dataUnavailable: false, completedMatchCount: 0,
    plannedMatchCount: 0, planningLabel: null,
  },
]

afterEach(() => vi.unstubAllGlobals())

it('allows replacing a player even after they acknowledged the notification', async () => {
  const replacementResponse = {
    id: 'match-1', sessionId: 'session-1', sessionCourtId: 'court-1',
    status: 'PLAYING', source: 'MANUAL', winnerTeam: null,
    teamAScore: null, teamBScore: null, resultVersion: 0,
    participants: [], createdAt: '2026-11-30T09:59:00Z',
    startedAt: '2026-11-30T10:00:00Z', completedAt: null,
    cancelledAt: null, updatedAt: '2026-11-30T10:00:00Z', version: 0,
  }
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify(replacementResponse), { status: 200 }))
  vi.stubGlobal('fetch', fetch)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  render(
    <QueryClientProvider client={client}>
      <HostTurnCallPanel
        sessionId="session-1"
        matchId="match-1"
        matchMembers={members}
        replacementCandidates={waiting}
      />
    </QueryClientProvider>,
  )

  expect(screen.getByRole('heading', { name: 'Đang thi đấu' })).toBeVisible()
  expect(screen.getAllByText('Đang thi đấu')).toHaveLength(3)
  expect(screen.queryByText('Đã thấy')).not.toBeInTheDocument()
  expect(screen.queryByText('Chưa thấy')).not.toBeInTheDocument()

  fireEvent.change(screen.getByRole('combobox', { name: 'Người thay cho Player A' }), {
    target: { value: 'participant-c' },
  })
  fireEvent.click(screen.getAllByRole('button', { name: 'Đổi người' })[0])

  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  expect(fetch.mock.calls[0][0]).toBe(
    '/api/matches/match-1/participants/participant-a/replace',
  )
  expect(fetch.mock.calls[0][1]).toMatchObject({
    method: 'POST',
    body: JSON.stringify({ replacementSessionParticipantId: 'participant-c' }),
  })
})
