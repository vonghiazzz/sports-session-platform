import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { PlayerMatchHistoryPanel } from './PlayerMatchHistoryPanel'
import type { PlayerMatchHistory } from '../../api/playerMatchHistoryApi'

const history: PlayerMatchHistory = {
  summary: { totalMatches: 11, wins: 7, losses: 4, winRate: 63.6 },
  page: 0, size: 10, totalElements: 11, totalPages: 2,
  items: [{
    matchId: 'match-1', courtName: 'Sân 1',
    startedAt: '2026-12-04T12:00:00Z', completedAt: '2026-12-04T12:20:00Z',
    teammates: [{ displayName: 'Minh', participantCode: 2 }],
    opponents: [{ displayName: 'Minh', participantCode: 3 }, { displayName: 'An', participantCode: 4 }],
    outcome: 'WIN', score: { ownTeam: 21, opponentTeam: 16 },
  }],
}
const reply = (data: unknown) => new Response(JSON.stringify(data), { status: 200 })
const empty = { summary: { totalMatches: 0, wins: 0, losses: 0, winRate: null },
  page: 0, size: 10, totalElements: 0, totalPages: 0, items: [] }
function mount(token = 'token-a') {
  const client = new QueryClient()
  const element = (id: string) => <QueryClientProvider client={client}>
    <PlayerMatchHistoryPanel key={id} token={id} />
  </QueryClientProvider>
  return { ...render(element(token)), element, client }
}

afterEach(() => { vi.unstubAllGlobals() })

it('renders scoped stats, names, score and paging with private GET', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(reply(history)).mockResolvedValueOnce(reply({
    ...history, page: 1, items: [{ ...history.items[0], matchId: 'match-2', score: null, outcome: 'LOSS' }],
  }))
  vi.stubGlobal('fetch', fetch)
  mount()
  expect(await screen.findByText('Sân 1')).toBeVisible()
  expect(screen.getByText('63,6%')).toBeVisible()
  expect(screen.getByText('#2 Minh')).toBeVisible()
  expect(screen.getByText('#3 Minh')).toBeVisible()
  expect(screen.getByText('21 – 16 (đội bạn trước)')).toBeVisible()
  expect(fetch.mock.calls[0][0]).toContain('/token-a/match-history?page=0&size=10')
  expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'GET', cache: 'no-store', referrerPolicy: 'no-referrer' })
  fireEvent.click(screen.getByRole('button', { name: 'Sau' }))
  expect(await screen.findByText('Chưa nhập tỷ số')).toBeVisible()
  expect(fetch.mock.calls[1][0]).toContain('page=1&size=10')
})

it('never invents a win rate in an empty history', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply(empty)))
  mount()
  expect(await screen.findByText('Bạn chưa có trận hoàn thành trong phiên này.')).toBeVisible()
  expect(screen.getByText('—')).toBeVisible()
})

it('aborts the old token request and never renders it for the new token', async () => {
  let resolveOld!: (value: Response) => void
  const fetch = vi.fn().mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveOld = resolve }))
    .mockResolvedValueOnce(reply(empty))
  vi.stubGlobal('fetch', fetch)
  const view = mount()
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  const signal = fetch.mock.calls[0][1].signal as AbortSignal
  view.rerender(view.element('token-b'))
  expect(await screen.findByText('Bạn chưa có trận hoàn thành trong phiên này.')).toBeVisible()
  expect(signal.aborted).toBe(true)
  resolveOld(reply(history))
  await waitFor(() => expect(view.client.getQueriesData({ queryKey: ['playerMatchHistory', 'token-a'] })).toHaveLength(0))
  expect(screen.queryByText('Sân 1')).not.toBeInTheDocument()
})

it('fails closed for invalid access without repeated requests', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 404 }))
  vi.stubGlobal('fetch', fetch)
  mount()
  expect(await screen.findByText('Không thể truy cập lịch sử của phiên này.')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Thử lại lịch sử' })).not.toBeInTheDocument()
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('handles malformed successful payload as an isolated history error', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply({ summary: null })))
  mount()
  expect(await screen.findByText('Không thể tải lịch sử chơi.')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Thử lại lịch sử' })).toBeEnabled()
})

it('honors Retry-After without automatic retries', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 429, headers: { 'Retry-After': '60' } }))
  vi.stubGlobal('fetch', fetch)
  mount()
  expect(await screen.findByText('Vui lòng chờ trước khi thử lại.')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Thử lại lịch sử' })).toBeDisabled()
  expect(fetch).toHaveBeenCalledTimes(1)
})
