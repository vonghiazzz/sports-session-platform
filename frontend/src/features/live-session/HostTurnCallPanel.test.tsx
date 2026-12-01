import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { TurnCallResponse } from '../../api/contracts'
import type { ParticipantView, TeamMemberView } from './liveSessionModel'
import { HostTurnCallPanel } from './HostTurnCallPanel'

const calls: readonly TurnCallResponse[] = [
  {
    id: 'call-a', matchId: 'match-1', sessionParticipantId: 'participant-a',
    playerDisplayName: 'Player A', courtName: 'Sân 2', status: 'ACKNOWLEDGED',
    createdAt: '2026-11-30T10:00:00Z', acknowledgedAt: '2026-11-30T10:00:05Z',
    arrivedAt: null, expiresAt: '2026-11-30T10:00:30Z', reminderCount: 2,
  },
  {
    id: 'call-b', matchId: 'match-1', sessionParticipantId: 'participant-b',
    playerDisplayName: 'Player B', courtName: 'Sân 2', status: 'OVERDUE',
    createdAt: '2026-11-30T10:00:00Z', acknowledgedAt: null, arrivedAt: null,
    expiresAt: '2026-11-30T10:00:30Z', reminderCount: 6,
  },
]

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
    .mockResolvedValueOnce(new Response(JSON.stringify(calls), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify(replacementResponse), { status: 200 }))
    .mockResolvedValue(new Response(JSON.stringify(calls), { status: 200 }))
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

  expect(await screen.findByText('Đã thấy')).toBeVisible()
  expect(screen.getByText('Chưa thấy')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Đã tới sân' })).not.toBeInTheDocument()

  fireEvent.change(screen.getByRole('combobox', { name: 'Người thay cho Player A' }), {
    target: { value: 'participant-c' },
  })
  fireEvent.click(screen.getAllByRole('button', { name: 'Đổi người' })[0])

  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3))
  expect(fetch.mock.calls[1][0]).toBe(
    '/api/matches/match-1/participants/participant-a/replace',
  )
  expect(fetch.mock.calls[1][1]).toMatchObject({
    method: 'POST',
    body: JSON.stringify({ replacementSessionParticipantId: 'participant-c' }),
  })
})
