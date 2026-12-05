import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { createLiveSessionInput } from '../../test/liveSessionFixtures'
import type { LiveSessionDataState } from '../live-session/useLiveSessionData'
import type { TurnCallResponse } from '../../api/contracts'
import { PlayerSessionScreen } from './PlayerSessionPage'

vi.mock('./PlayerNotificationOptIn', () => ({ PlayerNotificationOptIn: () => <span>Opt-in retained</span> }))
vi.mock('./PlayerPwaInstallGuide', () => ({ PlayerPwaInstallGuide: () => <span>PWA retained</span> }))

const call: TurnCallResponse = {
  id: 'call-1', matchId: 'match-playing', sessionParticipantId: 'participant-5',
  playerDisplayName: 'An Nguyen', courtName: 'Sân 2', status: 'NOT_ACKNOWLEDGED',
  createdAt: '2026-12-04T10:00:00Z', acknowledgedAt: null, arrivedAt: null,
  expiresAt: '2026-12-04T10:00:30Z', reminderCount: 1,
}
const ready: LiveSessionDataState = {
  status: 'ready', data: createLiveSessionInput(), refresh: async () => undefined, isRefreshing: false,
}
afterEach(() => { vi.unstubAllGlobals() })

it('keeps urgent ACK visible and switches only once for a new active turn', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const fetch = vi.fn(async (url: string) => url.includes('match-history')
    ? new Response(null, { status: 500 })
    : new Response(JSON.stringify([]), { status: 200 }))
  vi.stubGlobal('fetch', fetch)
  render(<QueryClientProvider client={client}>
    <PlayerSessionScreen state={ready} sessionParticipantId="participant-5" personalAccessToken="token-a" />
  </QueryClientProvider>)
  expect(screen.getByRole('tab', { name: 'Thông báo' })).toHaveAttribute('aria-selected', 'true')
  await waitFor(() => expect(client.getQueryState(['playerTurnCalls', 'token-a'])?.status).toBe('success'))
  expect(fetch.mock.calls.some(([url]) => url.includes('match-history'))).toBe(false)
  fireEvent.click(screen.getByRole('tab', { name: 'Lịch sử chơi' }))
  expect(await screen.findByText('Không thể tải lịch sử chơi.')).toBeVisible()
  act(() => { client.setQueryData(['playerTurnCalls', 'token-a'], [call]) })
  await waitFor(() => expect(screen.getByRole('tab', { name: 'Thông báo' })).toHaveAttribute('aria-selected', 'true'))
  expect(screen.getByRole('button', { name: 'TÔI ĐÃ THẤY' })).toBeVisible()
  fireEvent.click(screen.getByRole('tab', { name: 'Lịch sử chơi' }))
  act(() => { client.setQueryData(['playerTurnCalls', 'token-a'], [{ ...call, reminderCount: 2 }]) })
  expect(screen.getByRole('tab', { name: 'Lịch sử chơi' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getByRole('button', { name: 'TÔI ĐÃ THẤY' })).toBeVisible()
  expect(screen.getByText('Opt-in retained')).toBeVisible()
  expect(screen.getByText('PWA retained')).toBeVisible()
  act(() => { client.setQueryData(['playerTurnCalls', 'token-a'], [{ ...call, createdAt: '2026-12-04T10:00:30Z', expiresAt: '2026-12-04T10:01:00Z', reminderCount: 1 }]) })
  await waitFor(() => expect(screen.getByRole('tab', { name: 'Thông báo' })).toHaveAttribute('aria-selected', 'true'))
})

it('does not expose history on the legacy route without a capability', () => {
  render(<PlayerSessionScreen state={ready} sessionParticipantId="participant-1" />)
  expect(screen.queryByRole('tab', { name: 'Lịch sử chơi' })).not.toBeInTheDocument()
})
