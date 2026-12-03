import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { LiveSessionModel } from './liveSessionModel'
import { HostControlCenter } from './HostControlCenter'

const model: LiveSessionModel = {
  header: {
    title: 'Wednesday Badminton',
    venueName: 'Riverside',
    venueLocation: null,
    status: 'IN_PROGRESS',
    sport: 'BADMINTON',
    matchFormat: 'DOUBLES',
    plannedStartAtLabel: '18:00',
    plannedEndAtLabel: '21:00',
    startedAtLabel: '18:02',
  },
  courts: [
    {
      sessionCourtId: 'court-1',
      name: 'Sân 1',
      status: 'PLAYING',
      dataUnavailable: false,
      activeMatch: {
        id: 'match-1',
        sessionCourtId: 'court-1',
        status: 'PLAYING',
        source: 'MANUAL',
        sourceLabel: 'Thủ công',
        courtName: 'Sân 1',
        teamA: [],
        teamB: [],
        createdAtLabel: '18:00',
        startedAtLabel: '18:05',
        elapsedLabel: '10 phút',
      },
    },
    {
      sessionCourtId: 'court-2',
      name: 'Sân 2',
      status: 'AVAILABLE',
      dataUnavailable: false,
      activeMatch: null,
    },
  ],
  waitingParticipants: [
    {
      sessionParticipantId: 'participant-1',
      participantCode: 7,
      buddyPairId: null,
      displayName: 'An Nguyen',
      status: 'WAITING',
      skillLevel: 'INTERMEDIATE',
      skillLabel: 'Trung bình',
      waitingSince: '2026-12-02T10:00:00Z',
      waitingDuration: '22 phút',
      dataUnavailable: false,
      completedMatchCount: 1,
      plannedMatchCount: 0,
      planningLabel: null,
    },
  ],
  registeredParticipants: [],
  pausedParticipants: [],
  playingParticipants: [],
  leftParticipants: [],
  participantCount: 1,
  createdMatches: [],
  resolvedMatchCount: 0,
  warnings: [],
}

const queuedPlan = {
  id: 'plan-1',
  sessionId: 'session-1',
  sessionCourtId: 'court-2',
  source: 'MANUAL' as const,
  status: 'QUEUED' as const,
  queuePosition: 1,
  startedMatchId: null,
  participants: [],
  createdAt: '2026-12-02T10:00:00Z',
  startedAt: null,
  cancelledAt: null,
  updatedAt: '2026-12-02T10:00:00Z',
  version: 0,
}

afterEach(() => vi.unstubAllGlobals())

it('shows operational exceptions, queue, finance and opens existing panels', async () => {
  const fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith('/turn-calls')) {
      return new Response(JSON.stringify([
        {
          id: 'call-1', matchId: 'match-1', sessionParticipantId: 'participant-1',
          playerDisplayName: 'An Nguyen', courtName: 'Sân 1', status: 'OVERDUE',
          createdAt: '2026-12-02T10:00:00Z', acknowledgedAt: null,
          arrivedAt: null, expiresAt: '2026-12-02T10:00:30Z', reminderCount: 3,
        },
        {
          id: 'call-2', matchId: 'match-2', sessionParticipantId: 'participant-2',
          playerDisplayName: 'Binh Tran', courtName: 'Sân 2', status: 'OVERDUE',
          createdAt: '2026-12-02T10:01:00Z', acknowledgedAt: null,
          arrivedAt: null, expiresAt: '2026-12-02T10:01:30Z', reminderCount: 3,
        },
      ]), { status: 200 })
    }
    if (url.endsWith('/finance')) {
      return new Response(JSON.stringify({
        sessionId: 'session-1', maleCount: 2, maleFeePerPerson: 100000,
        maleRevenue: 200000, femaleCount: 1, femaleFeePerPerson: 80000,
        femaleRevenue: 80000, participantRevenue: 280000, courtCount: 1,
        courtHours: 2, courtHourlyRate: 50000, courtCost: 100000,
        shuttleItems: [], shuttleCost: 0, totalExpense: 100000,
        netAmount: 180000, createdAt: null, updatedAt: null,
      }), { status: 200 })
    }
    return new Response('{}', { status: 404 })
  })
  vi.stubGlobal('fetch', fetch)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const onOpenFinance = vi.fn()
  const onOpenHistory = vi.fn()
  const onOpenAudit = vi.fn()

  render(
    <QueryClientProvider client={client}>
      <HostControlCenter
        sessionId="session-1"
        model={model}
        matchPlans={[queuedPlan]}
        onOpenFinance={onOpenFinance}
        onOpenHistory={onOpenHistory}
        onOpenAudit={onOpenAudit}
      />
    </QueryClientProvider>,
  )

  expect(screen.getByRole('heading', { name: 'Trung tâm điều hành' })).toBeVisible()
  expect(screen.queryByText('Control Center')).not.toBeInTheDocument()
  await waitFor(() => expect(screen.getByText(/Quá hạn xác nhận/)).toBeVisible())
  const alertColumn = screen.getByRole('heading', { name: 'Cần xử lý' }).parentElement
  expect(alertColumn).not.toBeNull()
  expect(within(alertColumn!).getByText('Binh Tran')).toBeVisible()
  expect(within(alertColumn!).queryByText('An Nguyen')).not.toBeInTheDocument()
  expect(screen.getByText('22 phút')).toBeVisible()
  expect(screen.getByText('Sân 2 • vị trí 1')).toBeVisible()
  await waitFor(() => expect(screen.getByText(/180\.000/)).toBeVisible())
  expect(screen.getByText('Cần chú ý')).toBeVisible()

  fireEvent.click(screen.getByRole('button', { name: 'Xem kế hoạch' }))
  fireEvent.click(screen.getByRole('button', { name: 'Nhật ký' }))
  fireEvent.click(screen.getByRole('button', { name: 'Tài chính' }))
  expect(onOpenHistory).toHaveBeenCalledTimes(1)
  expect(onOpenAudit).toHaveBeenCalledTimes(1)
  expect(onOpenFinance).toHaveBeenCalledTimes(1)
  client.clear()
})
