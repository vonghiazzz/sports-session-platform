import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getPlayers,
  getSession,
  getSessionParticipants,
} from '../../api/liveSessionApi'
import { PLAYERS_STALE_TIME_MS } from '../../lib/queryPolicy'
import { createLiveSessionInput } from '../../test/liveSessionFixtures'
import { LIVE_SESSION_POLL_INTERVAL_MS } from '../live-session/useLiveSessionData'
import { useHostCheckInData } from './useHostCheckInData'

vi.mock('../../api/liveSessionApi', () => ({
  getPlayers: vi.fn(),
  getSession: vi.fn(),
  getSessionParticipants: vi.fn(),
}))

const getPlayersMock = vi.mocked(getPlayers)
const getSessionMock = vi.mocked(getSession)
const getSessionParticipantsMock = vi.mocked(getSessionParticipants)

function renderData() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
  }
  const rendered = renderHook(() => useHostCheckInData('session-1'), {
    wrapper: Wrapper,
  })
  return { ...rendered, queryClient }
}

describe('useHostCheckInData', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    const input = createLiveSessionInput()
    getSessionMock.mockResolvedValue(input.session)
    getSessionParticipantsMock.mockResolvedValue(input.participants)
    getPlayersMock.mockResolvedValue(input.players)
  })

  it('loads only the three Check-In Desk sources and shares runtime query keys', async () => {
    const { result, queryClient } = renderData()

    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(getSessionMock).toHaveBeenCalledWith('session-1', expect.anything())
    expect(getSessionParticipantsMock).toHaveBeenCalledWith(
      'session-1',
      expect.anything(),
    )
    expect(getPlayersMock).toHaveBeenCalledWith(expect.anything())

    const optionsFor = (queryKey: readonly string[]) =>
      queryClient.getQueryCache().find({ queryKey, exact: true })?.options as
        | {
            readonly refetchInterval?: unknown
            readonly staleTime?: number
          }
        | undefined
    expect(typeof optionsFor(['session', 'session-1'])?.refetchInterval).toBe(
      'function',
    )
    expect(
      typeof optionsFor(['sessionParticipants', 'session-1'])?.refetchInterval,
    ).toBe('function')
    expect(optionsFor(['players'])?.refetchInterval).toBeUndefined()
    expect(optionsFor(['players'])?.staleTime).toBe(PLAYERS_STALE_TIME_MS)
    queryClient.clear()
  })

  it('reuses a fresh shared Player cache while runtime Check-In data refetches', async () => {
    const input = createLiveSessionInput()
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    queryClient.setQueryData(['players'], input.players)

    function Wrapper({ children }: PropsWithChildren) {
      return (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      )
    }

    const { result } = renderHook(() => useHostCheckInData('session-1'), {
      wrapper: Wrapper,
    })

    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(getSessionMock).toHaveBeenCalledTimes(1)
    expect(getSessionParticipantsMock).toHaveBeenCalledTimes(1)
    expect(getPlayersMock).not.toHaveBeenCalled()
    queryClient.clear()
  })

  it('keeps ready data visible when a background runtime refresh fails', async () => {
    const { result, queryClient } = renderData()
    await waitFor(() => expect(result.current.status).toBe('ready'))

    getSessionParticipantsMock.mockRejectedValue(new Error('offline'))
    await queryClient.invalidateQueries({
      queryKey: ['sessionParticipants', 'session-1'],
      exact: true,
    })

    await waitFor(() => expect(result.current.hasBackgroundError).toBe(true))
    expect(result.current.status).toBe('ready')
    queryClient.clear()
  })
})
