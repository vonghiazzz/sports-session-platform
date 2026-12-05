import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import type {
  MatchResponse,
  SessionFinanceResponse,
  SessionResponse,
  VenueResponse,
} from '../../api/contracts'
import { SessionReportPanel } from './SessionReportPanel'
import { createLiveSessionInput } from '../../test/liveSessionFixtures'

const session: SessionResponse = {
  id: 'session-1',
  venueId: 'venue-1',
  title: 'Buổi tối',
  sport: 'BADMINTON',
  matchFormat: 'DOUBLES',
  plannedStartAt: '2026-12-02T10:00:00Z',
  plannedEndAt: '2026-12-02T12:00:00Z',
  status: 'COMPLETED',
  startedAt: '2026-12-02T10:00:00Z',
  completedAt: '2026-12-02T12:00:00Z',
  cancelledAt: null,
  version: 1,
  createdAt: '2026-12-02T09:00:00Z',
  updatedAt: '2026-12-02T12:00:00Z',
}

const venue: VenueResponse = {
  id: 'venue-1',
  name: 'Sân Trung Tâm',
  locationText: null,
  active: true,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
}

const finance: SessionFinanceResponse = {
  sessionId: session.id,
  maleCount: 0,
  maleFeePerPerson: 0,
  maleRevenue: 0,
  femaleCount: 0,
  femaleFeePerPerson: 0,
  femaleRevenue: 0,
  participantRevenue: 0,
  courtCount: 0,
  courtHours: 0,
  courtHourlyRate: 0,
  courtCost: 0,
  shuttleItems: [],
  shuttleCost: 0,
  totalExpense: 0,
  netAmount: 0,
  participantPayments: [],
  totalOwed: 0,
  totalPaid: 0,
  outstandingAmount: 0,
  closed: false,
  closedAt: null,
  createdAt: null,
  updatedAt: null,
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('renders printable/exportable session report without mutating session data', async () => {
  const user = userEvent.setup()
  const fetch = vi.fn(async () =>
    new Response(JSON.stringify(finance), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
  vi.stubGlobal('fetch', fetch)
  const print = vi.spyOn(window, 'print').mockImplementation(() => {})

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <SessionReportPanel
        session={session}
        venue={venue}
        participants={[]}
        players={[]}
        matches={[]}
        now={new Date('2026-12-02T12:00:00Z')}
        onClose={vi.fn()}
      />
    </QueryClientProvider>,
  )

  expect(
    screen.getByRole('heading', { name: 'Tổng kết phiên' }),
  ).toBeVisible()
  expect(screen.getByText(/Sân Trung Tâm/)).toBeVisible()
  expect(screen.getByText(/Trạng thái:/)).toHaveTextContent('Đã kết thúc')
  expect(screen.getByText('Điểm công bằng')).toBeVisible()
  expect(
    screen.getByRole('heading', { name: 'Công bằng & mức tải thi đấu' }),
  ).toBeVisible()
  expect(screen.queryByText('COMPLETED')).not.toBeInTheDocument()
  expect(
    screen.queryByText(/Fairness|workload|check-in|rating history|methodology/i),
  ).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Xuất CSV' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'In báo cáo' })).toBeVisible()
  expect((await screen.findAllByText('0 ₫')).length).toBeGreaterThan(0)

  await user.click(screen.getByRole('button', { name: 'In báo cáo' }))
  expect(print).toHaveBeenCalledTimes(1)
  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each([
  { winner: 'A', a: 21, b: 0, result: 'Đội A thắng · Đội B thua', sideA: 'Đội A — Thắng', sideB: 'Đội B — Thua', score: 'Tỷ số A–B: 21–0' },
  { winner: 'B', a: 0, b: 21, result: 'Đội B thắng · Đội A thua', sideA: 'Đội A — Thua', sideB: 'Đội B — Thắng', score: 'Tỷ số A–B: 0–21' },
  { winner: 'A', a: null, b: null, result: 'Đội A thắng · Đội B thua', sideA: 'Đội A — Thắng', sideB: 'Đội B — Thua', score: null },
  { winner: 'B', a: null, b: null, result: 'Đội B thắng · Đội A thua', sideA: 'Đội A — Thua', sideB: 'Đội B — Thắng', score: null },
  { winner: null, a: 21, b: 10, result: 'Chưa xác định kết quả', sideA: 'Đội A', sideB: 'Đội B', score: 'Tỷ số A–B: 21–10' },
  { winner: 'A', a: 21, b: null, result: 'Đội A thắng · Đội B thua', sideA: 'Đội A — Thắng', sideB: 'Đội B — Thua', score: null },
] as const)('shows authoritative result and optional scores: $result / $score', async ({ winner, a, b, result, sideA, sideB, score }) => {
  const fixture = createLiveSessionInput()
  const fetch = vi.fn(async (url: string, _init?: RequestInit) =>
    new Response(JSON.stringify(url.includes('/finance') ? finance : { events: [] }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    }),
  )
  vi.stubGlobal('fetch', fetch)
  const players = fixture.players.map(player =>
    player.id === 'player-5' || player.id === 'player-7'
      ? { ...player, displayName: 'TênTrùngRấtDàiKhôngCóKhoảngTrắng' }
      : player,
  )
  const completed: MatchResponse = {
    ...fixture.matches[0], id: 'result-completed', status: 'COMPLETED',
    completedAt: session.completedAt, winnerTeam: winner, teamAScore: a, teamBScore: b,
  }
  // Exclude non-completed records even if malformed legacy data carries a winner.
  const matches: MatchResponse[] = [completed,
    { ...completed, id: 'result-cancelled', status: 'CANCELLED', completedAt: null },
    { ...completed, id: 'result-created', status: 'CREATED', completedAt: null },
    { ...completed, id: 'result-playing', status: 'PLAYING', completedAt: null },
  ]
  const snapshot = JSON.stringify({ matches, players, participants: fixture.participants })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = render(
    <QueryClientProvider client={client}>
      <SessionReportPanel session={session} venue={venue} participants={fixture.participants}
        players={players} matches={matches} now={new Date('2026-12-02T12:00:00Z')} onClose={vi.fn()} />
    </QueryClientProvider>,
  )
  try {
    const table = screen.getByRole('table', { name: 'Kết quả trận đã hoàn tất' })
    expect(within(table).getAllByRole('row')).toHaveLength(2)
    const cells = within(within(table).getAllByRole('row')[1]).getAllByRole('cell')
    expect(cells[1]).toHaveTextContent(sideA)
    expect(cells[2]).toHaveTextContent(sideB)
    expect(cells[1]).toHaveTextContent('#5 TênTrùngRấtDàiKhôngCóKhoảngTrắng')
    expect(cells[2]).toHaveTextContent('#7 TênTrùngRấtDàiKhôngCóKhoảngTrắng')
    expect(cells[3]).toHaveTextContent(result)
    if (score === null) {
      expect(cells[3]).not.toHaveTextContent('Tỷ số')
      expect(cells[3]).not.toHaveTextContent('0–0')
    } else {
      expect(cells[3]).toHaveTextContent(score)
    }
    if (winner === null) {
      expect(cells[1]).not.toHaveTextContent(/Thắng|Thua/)
      expect(cells[2]).not.toHaveTextContent(/Thắng|Thua/)
    }
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(5))
    expect(fetch.mock.calls.every(([, init]) => (init?.method ?? 'GET') === 'GET')).toBe(true)
    expect(JSON.stringify({ matches, players, participants: fixture.participants })).toBe(snapshot)
  } finally {
    view.unmount()
    client.clear()
  }
})
