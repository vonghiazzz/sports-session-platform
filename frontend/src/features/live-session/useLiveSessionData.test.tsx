import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '../../api/http'
import {
  getPlayers,
  getSession,
  getSessionCourts,
  getSessionMatches,
  getSessionParticipants,
  getVenue,
  getVenueCourts,
} from '../../api/liveSessionApi'
import { getSessionMatchPlans } from '../../api/matchPlanApi'
import { createLiveSessionInput } from '../../test/liveSessionFixtures'
import {
  LIVE_SESSION_METADATA_POLL_INTERVAL_MS,
  LIVE_SESSION_POLL_INTERVAL_MS,
  PLAYERS_STALE_TIME_MS,
  VENUE_STALE_TIME_MS,
  activeSessionPollInterval,
  isTerminalSessionStatus,
  useLiveSessionData,
} from './useLiveSessionData'

vi.mock('../../api/liveSessionApi', () => ({
  getPlayers: vi.fn(),
  getSession: vi.fn(),
  getSessionCourts: vi.fn(),
  getSessionMatches: vi.fn(),
  getSessionParticipants: vi.fn(),
  getVenue: vi.fn(),
  getVenueCourts: vi.fn(),
}))
vi.mock('../../api/matchPlanApi', () => ({
  getSessionMatchPlans: vi.fn(),
}))

const SESSION_ID = 'session-1'

const getPlayersMock = vi.mocked(getPlayers)
const getSessionMock = vi.mocked(getSession)
const getSessionCourtsMock = vi.mocked(getSessionCourts)
const getSessionMatchesMock = vi.mocked(getSessionMatches)
const getSessionParticipantsMock = vi.mocked(getSessionParticipants)
const getVenueMock = vi.mocked(getVenue)
const getVenueCourtsMock = vi.mocked(getVenueCourts)
const getSessionMatchPlansMock = vi.mocked(getSessionMatchPlans)

function deferred<T>() {
  let resolvePromise: (value: T | PromiseLike<T>) => void = () => {
    throw new Error('Deferred promise resolver is unavailable')
  }
  const promise = new Promise<T>((resolve) => {
    resolvePromise = resolve
  })
  return { promise, resolve: resolvePromise }
}

function arrangeSuccessfulReads() {
  const input = createLiveSessionInput()

  getSessionMock.mockResolvedValue(input.session)
  getSessionParticipantsMock.mockResolvedValue(input.participants)
  getSessionCourtsMock.mockResolvedValue(input.sessionCourts)
  getPlayersMock.mockResolvedValue(input.players)
  getSessionMatchesMock.mockResolvedValue(input.matches)
  getSessionMatchPlansMock.mockResolvedValue(input.matchPlans)
  getVenueMock.mockResolvedValue(input.venue)
  getVenueCourtsMock.mockResolvedValue(input.venueCourts)

  return input
}

function renderLiveSessionData(sessionId = SESSION_ID, cached?: ReturnType<typeof createLiveSessionInput>) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })
  if (cached) {
    queryClient.setQueryData(['session', sessionId], cached.session)
    queryClient.setQueryData(['sessionParticipants', sessionId], cached.participants)
    queryClient.setQueryData(['sessionCourts', sessionId], cached.sessionCourts)
    queryClient.setQueryData(['players'], cached.players)
    queryClient.setQueryData(['sessionMatches', sessionId], cached.matches)
    queryClient.setQueryData(['sessionMatchPlans', sessionId], cached.matchPlans)
    queryClient.setQueryData(['venue', cached.venue.id], cached.venue)
    queryClient.setQueryData(['venueCourts', cached.venue.id], cached.venueCourts)
  }

  function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    )
  }

  const rendered = renderHook(() => useLiveSessionData(sessionId), {
    wrapper: Wrapper,
  })

  return { ...rendered, queryClient }
}

function expectRootReadsOnce() {
  expect(getSessionMock).toHaveBeenCalledTimes(1)
  expect(getSessionMock.mock.calls[0]?.[0]).toBe(SESSION_ID)
  expect(getSessionParticipantsMock).toHaveBeenCalledTimes(1)
  expect(getSessionParticipantsMock.mock.calls[0]?.[0]).toBe(SESSION_ID)
  expect(getSessionCourtsMock).toHaveBeenCalledTimes(1)
  expect(getSessionCourtsMock.mock.calls[0]?.[0]).toBe(SESSION_ID)
  expect(getPlayersMock).toHaveBeenCalledTimes(1)
  expect(getSessionMatchesMock).toHaveBeenCalledTimes(1)
  expect(getSessionMatchesMock.mock.calls[0]?.[0]).toBe(SESSION_ID)
  expect(getSessionMatchPlansMock).toHaveBeenCalledTimes(1)
  expect(getSessionMatchPlansMock.mock.calls[0]?.[0]).toBe(SESSION_ID)
}

describe('useLiveSessionData', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('does not start legacy reads when snapshot mode disables the hook', async () => {
    const disabledClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    function DisabledWrapper({ children }: PropsWithChildren) {
      return (
        <QueryClientProvider client={disabledClient}>
          {children}
        </QueryClientProvider>
      )
    }
    const disabled = renderHook(() => useLiveSessionData(SESSION_ID, false), {
      wrapper: DisabledWrapper,
    })

    expect(disabled.result.current.status).toBe('loading')
    await act(async () => Promise.resolve())
    expect(getSessionMock).not.toHaveBeenCalled()
    expect(getSessionParticipantsMock).not.toHaveBeenCalled()
    expect(getSessionCourtsMock).not.toHaveBeenCalled()
    expect(getPlayersMock).not.toHaveBeenCalled()
    expect(getSessionMatchesMock).not.toHaveBeenCalled()
    expect(getSessionMatchPlansMock).not.toHaveBeenCalled()
    expect(getVenueMock).not.toHaveBeenCalled()
    expect(getVenueCourtsMock).not.toHaveBeenCalled()
    disabled.unmount()
    disabledClient.clear()
  })

  it('starts the six root reads from the Session ID before venue data is available', async () => {
    const input = arrangeSuccessfulReads()
    const sessionRead = deferred<typeof input.session>()
    getSessionMock.mockReturnValue(sessionRead.promise)

    const { result, queryClient } = renderLiveSessionData()

    await waitFor(expectRootReadsOnce)
    expect(getVenueMock).not.toHaveBeenCalled()
    expect(getVenueCourtsMock).not.toHaveBeenCalled()

    sessionRead.resolve(input.session)
    await waitFor(() => expect(result.current.status).toBe('ready'))
    queryClient.clear()
  })

  it('waits for Session venueId before starting Venue and Venue Courts reads', async () => {
    const input = arrangeSuccessfulReads()
    const sessionRead = deferred<typeof input.session>()
    getSessionMock.mockReturnValue(sessionRead.promise)

    const { result, queryClient } = renderLiveSessionData()

    await waitFor(() => expect(getSessionMock).toHaveBeenCalledTimes(1))
    expect(getVenueMock).not.toHaveBeenCalled()
    expect(getVenueCourtsMock).not.toHaveBeenCalled()

    sessionRead.resolve(input.session)

    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(getVenueMock.mock.calls[0]?.[0]).toBe(input.session.venueId)
    expect(getVenueCourtsMock.mock.calls[0]?.[0]).toBe(input.session.venueId)
    queryClient.clear()
  })

  it('performs exactly eight logical API reads for a normal ready load', async () => {
    const input = arrangeSuccessfulReads()
    const { result, queryClient } = renderLiveSessionData()

    await waitFor(() => expect(result.current.status).toBe('ready'))

    expectRootReadsOnce()
    expect(getVenueMock).toHaveBeenCalledTimes(1)
    expect(getVenueMock.mock.calls[0]?.[0]).toBe(input.session.venueId)
    expect(getVenueCourtsMock).toHaveBeenCalledTimes(1)
    expect(getVenueCourtsMock.mock.calls[0]?.[0]).toBe(input.session.venueId)
    queryClient.clear()
  })

  it('distinguishes a cached ready view from its first fresh participant and Match reads', async () => {
    const input = arrangeSuccessfulReads()
    const participantRead = deferred<typeof input.participants>()
    const matchRead = deferred<typeof input.matches>()
    const queueRead = deferred<typeof input.matchPlans>()
    getSessionParticipantsMock.mockReturnValueOnce(participantRead.promise)
    getSessionMatchesMock.mockReturnValueOnce(matchRead.promise)
    getSessionMatchPlansMock.mockReturnValueOnce(queueRead.promise)
    const { result, queryClient } = renderLiveSessionData(SESSION_ID, input)

    expect(result.current).toMatchObject({ status: 'ready', isRuntimeHydrating: true })
    await act(async () => participantRead.resolve(input.participants))
    expect(result.current).toMatchObject({ status: 'ready', isRuntimeHydrating: true })
    await act(async () => matchRead.resolve(input.matches))
    await waitFor(() => {
      expect(result.current).toMatchObject({
        status: 'ready', isRuntimeHydrating: false, isQueueSnapshotUnavailable: true,
      })
    })
    await act(async () => queueRead.resolve(input.matchPlans))
    await waitFor(() => {
      expect(result.current).toMatchObject({ status: 'ready', isQueueSnapshotUnavailable: false })
    })
    getSessionMatchPlansMock.mockRejectedValue(new HttpError(404, 'Queue unavailable'))
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ['sessionMatchPlans', SESSION_ID], exact: true })
    })
    await waitFor(() => {
      expect(result.current).toMatchObject({
        status: 'ready', isRuntimeHydrating: false, isQueueSnapshotUnavailable: true,
      })
    })
    queryClient.clear()
  })

  it('uses adaptive polling functions only for session-scoped runtime queries', async () => {
    arrangeSuccessfulReads()
    const { result, queryClient } = renderLiveSessionData()

    await waitFor(() => expect(result.current.status).toBe('ready'))

    const optionsFor = (queryKey: readonly string[]) =>
      queryClient.getQueryCache().find({ queryKey, exact: true })?.options as
        | {
            readonly refetchInterval?: unknown
            readonly staleTime?: number
          }
        | undefined

    expect(typeof optionsFor(['session', SESSION_ID])?.refetchInterval).toBe('function')
    expect(typeof optionsFor(['sessionParticipants', SESSION_ID])?.refetchInterval).toBe('function')
    expect(typeof optionsFor(['sessionCourts', SESSION_ID])?.refetchInterval).toBe('function')
    expect(typeof optionsFor(['sessionMatches', SESSION_ID])?.refetchInterval).toBe('function')
    expect(typeof optionsFor(['sessionMatchPlans', SESSION_ID])?.refetchInterval).toBe('function')

    expect(optionsFor(['players'])?.refetchInterval).toBeUndefined()
    expect(optionsFor(['players'])?.staleTime).toBe(PLAYERS_STALE_TIME_MS)
    expect(optionsFor(['venue', 'venue-1'])?.refetchInterval).toBeUndefined()
    expect(optionsFor(['venue', 'venue-1'])?.staleTime).toBe(VENUE_STALE_TIME_MS)
    expect(optionsFor(['venueCourts', 'venue-1'])?.refetchInterval).toBeUndefined()
    expect(optionsFor(['venueCourts', 'venue-1'])?.staleTime).toBe(VENUE_STALE_TIME_MS)
    queryClient.clear()
  })

  it('stops adaptive polling for terminal sessions', () => {
    expect(isTerminalSessionStatus('COMPLETED')).toBe(true)
    expect(isTerminalSessionStatus('CANCELLED')).toBe(true)
    expect(isTerminalSessionStatus('IN_PROGRESS')).toBe(false)
    expect(activeSessionPollInterval('IN_PROGRESS', LIVE_SESSION_POLL_INTERVAL_MS)).toBe(
      LIVE_SESSION_POLL_INTERVAL_MS,
    )
    expect(
      activeSessionPollInterval('IN_PROGRESS', LIVE_SESSION_METADATA_POLL_INTERVAL_MS),
    ).toBe(LIVE_SESSION_METADATA_POLL_INTERVAL_MS)
    expect(
      activeSessionPollInterval('COMPLETED', LIVE_SESSION_POLL_INTERVAL_MS),
    ).toBe(false)
    expect(
      activeSessionPollInterval('CANCELLED', LIVE_SESSION_METADATA_POLL_INTERVAL_MS),
    ).toBe(false)
  })

  it('keeps cached data ready after a transient background refetch failure', async () => {
    const input = arrangeSuccessfulReads()
    const { result, queryClient } = renderLiveSessionData()
    await waitFor(() => expect(result.current.status).toBe('ready'))

    getSessionMock.mockRejectedValue(new HttpError(404, 'temporarily unavailable'))
    await act(async () => {
      await queryClient.refetchQueries({
        queryKey: ['session', SESSION_ID],
        exact: true,
      })
    })

    await waitFor(() => {
      expect(result.current.status).toBe('ready')
      expect(result.current.hasBackgroundError).toBe(true)
    })
    if (result.current.status === 'ready') {
      expect(result.current.data.session).toEqual(input.session)
    }
    queryClient.clear()
  })

  it('re-reads all eight active queries after manual Refresh', async () => {
    arrangeSuccessfulReads()
    const { result, queryClient } = renderLiveSessionData()

    await waitFor(() => expect(result.current.status).toBe('ready'))

    await act(async () => {
      await result.current.refresh()
    })

    await waitFor(() => {
      expect(getSessionMock).toHaveBeenCalledTimes(2)
      expect(getSessionParticipantsMock).toHaveBeenCalledTimes(2)
      expect(getSessionCourtsMock).toHaveBeenCalledTimes(2)
      expect(getPlayersMock).toHaveBeenCalledTimes(2)
      expect(getSessionMatchesMock).toHaveBeenCalledTimes(2)
      expect(getSessionMatchPlansMock).toHaveBeenCalledTimes(2)
      expect(getVenueMock).toHaveBeenCalledTimes(2)
      expect(getVenueCourtsMock).toHaveBeenCalledTimes(2)
    })
    queryClient.clear()
  })

  it('does not start Venue reads when the Session read fails', async () => {
    arrangeSuccessfulReads()
    getSessionMock.mockRejectedValue(
      new HttpError(404, 'Session not found'),
    )

    const { result, queryClient } = renderLiveSessionData()

    await waitFor(() => expect(result.current.status).toBe('not-found'))
    expect(getSessionMock).toHaveBeenCalledTimes(1)
    expect(getVenueMock).not.toHaveBeenCalled()
    expect(getVenueCourtsMock).not.toHaveBeenCalled()
    queryClient.clear()
  })

  it('activates dependent Venue reads after Session retry succeeds', async () => {
    const input = arrangeSuccessfulReads()
    getSessionMock
      .mockRejectedValueOnce(new HttpError(404, 'Session not found'))
      .mockResolvedValue(input.session)

    const { result, queryClient } = renderLiveSessionData()

    await waitFor(() => expect(result.current.status).toBe('not-found'))
    expect(getVenueMock).not.toHaveBeenCalled()
    expect(getVenueCourtsMock).not.toHaveBeenCalled()

    await act(async () => {
      await result.current.refresh()
    })

    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(getSessionMock).toHaveBeenCalledTimes(2)
    expect(getVenueMock.mock.calls[0]?.[0]).toBe(input.session.venueId)
    expect(getVenueCourtsMock.mock.calls[0]?.[0]).toBe(input.session.venueId)
    queryClient.clear()
  })

  it('retries known Venue context after a Venue read failure', async () => {
    const input = arrangeSuccessfulReads()
    getVenueMock
      .mockRejectedValueOnce(new HttpError(404, 'Venue not found'))
      .mockResolvedValue(input.venue)

    const { result, queryClient } = renderLiveSessionData()

    await waitFor(() => expect(result.current.status).toBe('error'))
    expect(getVenueMock).toHaveBeenCalledTimes(1)
    expect(getVenueCourtsMock).toHaveBeenCalledTimes(1)

    await act(async () => {
      await result.current.refresh()
    })

    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(getVenueMock).toHaveBeenCalledTimes(2)
    expect(getVenueCourtsMock).toHaveBeenCalledTimes(2)
    queryClient.clear()
  })
})
