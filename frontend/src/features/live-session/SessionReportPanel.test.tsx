import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import type {
  SessionFinanceResponse,
  SessionResponse,
  VenueResponse,
} from '../../api/contracts'
import { SessionReportPanel } from './SessionReportPanel'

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
