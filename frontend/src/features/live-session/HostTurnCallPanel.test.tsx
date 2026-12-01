import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { TurnCallResponse } from '../../api/contracts'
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

afterEach(() => vi.unstubAllGlobals())

it('shows host badges and reconciles the session-scoped ARRIVED action', async () => {
  const arrived = { ...calls[1], status: 'ARRIVED', arrivedAt: '2026-11-30T10:00:35Z' }
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify(calls), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify(arrived), { status: 200 }))
  vi.stubGlobal('fetch', fetch)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <HostTurnCallPanel sessionId="session-1" matchId="match-1" />
    </QueryClientProvider>,
  )

  expect(await screen.findByText('Đã thấy')).toBeVisible()
  expect(screen.getByText('Quá 30 giây — chưa tới sân')).toBeVisible()
  const buttons = screen.getAllByRole('button', { name: 'Đã tới sân' })
  fireEvent.click(buttons[1])
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  const playerBRow = screen.getByText('Player B').closest('li')
  expect(playerBRow).not.toBeNull()
  expect(within(playerBRow!).getByText('Đã tới sân')).toBeVisible()
  expect(fetch.mock.calls[1][0]).toBe('/api/sessions/session-1/turn-calls/call-b/arrive')
})
