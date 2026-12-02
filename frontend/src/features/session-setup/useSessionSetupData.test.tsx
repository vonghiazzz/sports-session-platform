import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getSetupPlayers,
  getSetupVenueCourts,
  getVenues,
} from '../../api/sessionSetupApi'
import {
  PLAYERS_STALE_TIME_MS,
  VENUE_STALE_TIME_MS,
} from '../../lib/queryPolicy'
import { createLiveSessionInput } from '../../test/liveSessionFixtures'
import { useSessionSetupData } from './useSessionSetupData'

vi.mock('../../api/sessionSetupApi', () => ({
  createCourt: vi.fn(),
  createPlayer: vi.fn(),
  createVenue: vi.fn(),
  getSetupPlayers: vi.fn(),
  getSetupVenueCourts: vi.fn(),
  getVenues: vi.fn(),
}))

const getSetupPlayersMock = vi.mocked(getSetupPlayers)
const getSetupVenueCourtsMock = vi.mocked(getSetupVenueCourts)
const getVenuesMock = vi.mocked(getVenues)

function wrapperFor(queryClient: QueryClient) {
  return function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
  }
}

describe('useSessionSetupData reference query policy', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('reuses fresh Player, Venue and Court caches without duplicate reads', async () => {
    const input = createLiveSessionInput()
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    queryClient.setQueryData(['venues'], [input.venue])
    queryClient.setQueryData(['players'], input.players)
    queryClient.setQueryData(['venueCourts', input.venue.id], input.venueCourts)

    const { result } = renderHook(
      () => useSessionSetupData(input.venue.id),
      { wrapper: wrapperFor(queryClient) },
    )

    await waitFor(() => {
      expect(result.current.venues).toHaveLength(1)
      expect(result.current.players).toHaveLength(input.players.length)
      expect(result.current.courts).toHaveLength(input.venueCourts.length)
    })

    expect(getVenuesMock).not.toHaveBeenCalled()
    expect(getSetupPlayersMock).not.toHaveBeenCalled()
    expect(getSetupVenueCourtsMock).not.toHaveBeenCalled()

    const optionsFor = (queryKey: readonly string[]) =>
      queryClient.getQueryCache().find({ queryKey, exact: true })?.options as
        | { readonly staleTime?: number }
        | undefined

    expect(optionsFor(['venues'])?.staleTime).toBe(VENUE_STALE_TIME_MS)
    expect(optionsFor(['players'])?.staleTime).toBe(PLAYERS_STALE_TIME_MS)
    expect(optionsFor(['venueCourts', input.venue.id])?.staleTime).toBe(
      VENUE_STALE_TIME_MS,
    )
    queryClient.clear()
  })

  it('still reads reference data when the cache is empty', async () => {
    const input = createLiveSessionInput()
    getVenuesMock.mockResolvedValue([input.venue])
    getSetupPlayersMock.mockResolvedValue(input.players)
    getSetupVenueCourtsMock.mockResolvedValue(input.venueCourts)

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const { result } = renderHook(
      () => useSessionSetupData(input.venue.id),
      { wrapper: wrapperFor(queryClient) },
    )

    await waitFor(() => {
      expect(result.current.venues).toHaveLength(1)
      expect(result.current.players).toHaveLength(input.players.length)
      expect(result.current.courts).toHaveLength(input.venueCourts.length)
    })

    expect(getVenuesMock).toHaveBeenCalledTimes(1)
    expect(getSetupPlayersMock).toHaveBeenCalledTimes(1)
    expect(getSetupVenueCourtsMock).toHaveBeenCalledTimes(1)
    queryClient.clear()
  })
})
