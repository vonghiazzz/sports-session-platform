import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { TurnCallResponse } from '../../api/contracts'
import { PlayerTurnCallCard } from './PlayerTurnCallCard'

const call: TurnCallResponse = {
  id: 'call-1',
  matchId: 'match-1',
  sessionParticipantId: 'participant-1',
  playerDisplayName: 'An Nguyen',
  courtName: 'Sân 2',
  status: 'NOT_ACKNOWLEDGED',
  createdAt: '2026-11-30T10:00:00Z',
  acknowledgedAt: null,
  arrivedAt: null,
  expiresAt: '2026-11-30T10:00:30Z',
  reminderCount: 1,
}

function renderCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <PlayerTurnCallCard token="player-token" />
    </QueryClientProvider>,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

it('renders the authoritative active call and reconciles one ACK request', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify([call]), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({
      ...call,
      status: 'ACKNOWLEDGED',
      acknowledgedAt: '2026-11-30T10:00:04Z',
    }), { status: 200 }))
  vi.stubGlobal('fetch', fetch)
  renderCard()

  expect(await screen.findByRole('heading', { name: 'TỚI LƯỢT BẠN' })).toBeVisible()
  expect(screen.getByText('Sân 2')).toBeVisible()
  const button = screen.getByRole('button', { name: 'TÔI ĐÃ THẤY' })
  fireEvent.click(button)
  fireEvent.click(button)

  expect(await screen.findByText('Đã xác nhận')).toBeVisible()
  expect(fetch.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1)
  expect(fetch.mock.calls[1][0]).toBe(
    '/api/player-session-access/player-token/turn-calls/call-1/ack',
  )
  expect(screen.queryByRole('button', { name: 'TÔI ĐÃ THẤY' })).not.toBeInTheDocument()
})

it('lets the Player acknowledge arrival through their own capability token', async () => {
  const arrived = {
    ...call,
    status: 'ARRIVED' as const,
    acknowledgedAt: '2026-11-30T10:00:03Z',
    arrivedAt: '2026-11-30T10:00:03Z',
  }
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify([call]), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify(arrived), { status: 200 }))
  vi.stubGlobal('fetch', fetch)
  renderCard()

  expect(await screen.findByRole('button', { name: 'ĐÃ THẤY VÀ VÀO SÂN' })).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'ĐÃ THẤY VÀ VÀO SÂN' }))

  expect(await screen.findByText('Đã tới sân')).toBeVisible()
  expect(fetch.mock.calls[1][0]).toBe(
    '/api/player-session-access/player-token/turn-calls/call-1/arrive',
  )
})

it('shows ARRIVED without an ACK control and renders nothing without an active call', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify([{ ...call, status: 'ARRIVED', arrivedAt: '2026-11-30T10:00:03Z' }]), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify([]), { status: 200 }))
  vi.stubGlobal('fetch', fetch)
  const rendered = renderCard()
  expect(await screen.findByText('Đã tới sân')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'TÔI ĐÃ THẤY' })).not.toBeInTheDocument()
  rendered.unmount()
  renderCard()
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  expect(screen.queryByRole('heading', { name: 'TỚI LƯỢT BẠN' })).not.toBeInTheDocument()
})

it('reconciles a late acknowledgement to ACKNOWLEDGED after 30 seconds', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify([{ ...call, status: 'OVERDUE' }]), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({
      ...call,
      status: 'ACKNOWLEDGED',
      acknowledgedAt: '2026-11-30T10:00:35Z',
    }), { status: 200 }))
  vi.stubGlobal('fetch', fetch)
  renderCard()

  expect(await screen.findByText('Quá 30 giây — chưa xác nhận đã thấy')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'TÔI ĐÃ THẤY' }))

  await vi.waitFor(() => expect(fetch.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1))
  expect(await screen.findByText('Đã xác nhận')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'TÔI ĐÃ THẤY' })).not.toBeInTheDocument()
})


it('uses a snapshot TurnCall without starting the legacy polling GET', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  const fetch = vi.fn().mockResolvedValueOnce(
    new Response(JSON.stringify({
      ...call,
      status: 'ACKNOWLEDGED',
      acknowledgedAt: '2026-11-30T10:00:04Z',
    }), { status: 200 }),
  )
  vi.stubGlobal('fetch', fetch)

  render(
    <QueryClientProvider client={client}>
      <PlayerTurnCallCard token="player-token" call={call} />
    </QueryClientProvider>,
  )

  expect(screen.getByRole('heading', { name: 'TỚI LƯỢT BẠN' })).toBeVisible()
  expect(fetch).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: 'TÔI ĐÃ THẤY' }))

  expect(await screen.findByText('Đã xác nhận')).toBeVisible()
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(fetch.mock.calls[0][0]).toBe(
    '/api/player-session-access/player-token/turn-calls/call-1/ack',
  )
  expect(fetch.mock.calls[0][1]?.method).toBe('POST')
  expect(invalidate).toHaveBeenCalledWith({
    queryKey: ['playerSessionSnapshot', 'player-token'],
    exact: true,
  })
})
