import {
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { useHostSessionRealtime } from './useHostSessionRealtime'
import type {
  CourtResponse,
  MatchPlanResponse,
  MatchResponse,
  PlayerResponse,
  SessionCourtResponse,
  SessionParticipantResponse,
  SessionResponse,
  VenueResponse,
} from '../../api/contracts'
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
import {
  PLAYERS_STALE_TIME_MS,
  VENUE_STALE_TIME_MS,
} from '../../lib/queryPolicy'

export {
  PLAYERS_STALE_TIME_MS,
  VENUE_STALE_TIME_MS,
} from '../../lib/queryPolicy'

export interface LiveSessionData {
  readonly session: SessionResponse
  readonly venue: VenueResponse
  readonly sessionCourts: readonly SessionCourtResponse[]
  readonly venueCourts: readonly CourtResponse[]
  readonly participants: readonly SessionParticipantResponse[]
  readonly players: readonly PlayerResponse[]
  readonly matches: readonly MatchResponse[]
  readonly matchPlans: readonly MatchPlanResponse[]
}

interface LiveSessionQueryState {
  readonly refresh: () => Promise<void>
  readonly isRefreshing: boolean
  readonly hasBackgroundError?: boolean
}

export const LIVE_SESSION_POLL_INTERVAL_MS = 5_000
export const LIVE_SESSION_METADATA_POLL_INTERVAL_MS = 10_000

export function isTerminalSessionStatus(
  status: SessionResponse['status'] | undefined,
): boolean {
  return status === 'COMPLETED' || status === 'CANCELLED'
}

export function activeSessionPollInterval(
  status: SessionResponse['status'] | undefined,
  intervalMs: number,
): number | false {
  return isTerminalSessionStatus(status) ? false : intervalMs
}

export type LiveSessionDataState =
  | (LiveSessionQueryState & { readonly status: 'loading' })
  | (LiveSessionQueryState & { readonly status: 'not-found' })
  | (LiveSessionQueryState & { readonly status: 'error' })
  | (LiveSessionQueryState & {
      readonly status: 'ready'
      readonly data: LiveSessionData
      readonly isRuntimeHydrating?: boolean
      readonly isQueueSnapshotUnavailable?: boolean
      readonly queueSnapshotUpdatedAt?: number
      readonly lastUpdatedAt?: number
      readonly realtimeConnected?: boolean
    })

export function retryLiveSessionRead(
  failureCount: number,
  error: Error,
): boolean {
  return !(error instanceof HttpError && error.status === 404) && failureCount < 1
}

export function useLiveSessionData(
  sessionId: string,
  enabledOverride = true,
): LiveSessionDataState {
  const queryClient = useQueryClient()
  const [manualRefreshPending, setManualRefreshPending] = useState(false)
  const enabled = enabledOverride && sessionId.length > 0

  const sessionQuery = useQuery({
    queryKey: ['session', sessionId],
    queryFn: ({ signal }) => getSession(sessionId, signal),
    enabled,
    retry: retryLiveSessionRead,
    refetchInterval: (query) =>
      activeSessionPollInterval(
        (query.state.data as SessionResponse | undefined)?.status,
        LIVE_SESSION_METADATA_POLL_INTERVAL_MS,
      ),
  })
  const realtimeConnected = useHostSessionRealtime(
    sessionId,
    enabled &&
      sessionQuery.data !== undefined &&
      !isTerminalSessionStatus(sessionQuery.data.status),
  )

  const participantsQuery = useQuery({
    queryKey: ['sessionParticipants', sessionId],
    queryFn: ({ signal }) => getSessionParticipants(sessionId, signal),
    enabled,
    retry: retryLiveSessionRead,
    refetchInterval: () =>
      realtimeConnected
        ? false
        : activeSessionPollInterval(
            sessionQuery.data?.status,
            LIVE_SESSION_POLL_INTERVAL_MS,
          ),
  })
  const sessionCourtsQuery = useQuery({
    queryKey: ['sessionCourts', sessionId],
    queryFn: ({ signal }) => getSessionCourts(sessionId, signal),
    enabled,
    retry: retryLiveSessionRead,
    refetchInterval: () =>
      realtimeConnected
        ? false
        : activeSessionPollInterval(
            sessionQuery.data?.status,
            LIVE_SESSION_METADATA_POLL_INTERVAL_MS,
          ),
  })
  const playersQuery = useQuery({
    queryKey: ['players'],
    queryFn: ({ signal }) => getPlayers(signal),
    enabled,
    retry: retryLiveSessionRead,
    staleTime: PLAYERS_STALE_TIME_MS,
  })
  const matchesQuery = useQuery({
    queryKey: ['sessionMatches', sessionId],
    queryFn: ({ signal }) => getSessionMatches(sessionId, signal),
    enabled,
    retry: retryLiveSessionRead,
    refetchInterval: () =>
      realtimeConnected
        ? false
        : activeSessionPollInterval(
            sessionQuery.data?.status,
            LIVE_SESSION_POLL_INTERVAL_MS,
          ),
  })
  const matchPlansQuery = useQuery({
    queryKey: ['sessionMatchPlans', sessionId],
    queryFn: ({ signal }) => getSessionMatchPlans(sessionId, signal),
    enabled,
    retry: retryLiveSessionRead,
    refetchInterval: () =>
      realtimeConnected
        ? false
        : activeSessionPollInterval(
            sessionQuery.data?.status,
            LIVE_SESSION_POLL_INTERVAL_MS,
          ),
  })

  const venueId = sessionQuery.data?.venueId
  const venueQuery = useQuery({
    queryKey: ['venue', venueId],
    queryFn: ({ signal }) => {
      if (!venueId) {
        return Promise.reject(new Error('Venue ID is not available'))
      }
      return getVenue(venueId, signal)
    },
    enabled: enabled && venueId !== undefined,
    retry: retryLiveSessionRead,
    staleTime: VENUE_STALE_TIME_MS,
  })
  const venueCourtsQuery = useQuery({
    queryKey: ['venueCourts', venueId],
    queryFn: ({ signal }) => {
      if (!venueId) {
        return Promise.reject(new Error('Venue ID is not available'))
      }
      return getVenueCourts(venueId, signal)
    },
    enabled: enabled && venueId !== undefined,
    retry: retryLiveSessionRead,
    staleTime: VENUE_STALE_TIME_MS,
  })

  const refresh = useCallback(async () => {
    const queryKeys: QueryKey[] = [
      ['session', sessionId],
      ['sessionParticipants', sessionId],
      ['sessionCourts', sessionId],
      ['players'],
      ['sessionMatches', sessionId],
      ['sessionMatchPlans', sessionId],
    ]
    if (venueId) {
      queryKeys.push(['venue', venueId], ['venueCourts', venueId])
    }
    setManualRefreshPending(true)
    try {
      await Promise.all(
        queryKeys.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey, exact: true }),
        ),
      )
    } finally {
      setManualRefreshPending(false)
    }
  }, [queryClient, sessionId, venueId])

  const queries = [
    sessionQuery,
    participantsQuery,
    sessionCourtsQuery,
    playersQuery,
    matchesQuery,
    matchPlansQuery,
    venueQuery,
    venueCourtsQuery,
  ]
  const state = {
    refresh,
    isRefreshing: manualRefreshPending,
    hasBackgroundError: queries.some(
      (query) => query.isError && query.data !== undefined,
    ),
  }

  if (
    sessionQuery.error instanceof HttpError &&
    sessionQuery.error.status === 404 &&
    sessionQuery.data === undefined
  ) {
    return { ...state, status: 'not-found' }
  }

  if (queries.some((query) => query.isError && query.data === undefined)) {
    return { ...state, status: 'error' }
  }

  const coreQueries = [
    sessionQuery,
    participantsQuery,
    sessionCourtsQuery,
    playersQuery,
    matchesQuery,
    matchPlansQuery,
  ]
  if (
    coreQueries.some((query) => query.isPending) ||
    (sessionQuery.data !== undefined &&
      (venueQuery.isPending || venueCourtsQuery.isPending))
  ) {
    return { ...state, status: 'loading' }
  }

  if (
    !sessionQuery.data ||
    !venueQuery.data ||
    !sessionCourtsQuery.data ||
    !venueCourtsQuery.data ||
    !participantsQuery.data ||
    !playersQuery.data ||
    !matchesQuery.data ||
    !matchPlansQuery.data
  ) {
    return { ...state, status: 'error' }
  }

  return {
    ...state,
    status: 'ready',
    isRuntimeHydrating: !participantsQuery.isFetchedAfterMount || !matchesQuery.isFetchedAfterMount
      || !participantsQuery.isSuccess || !matchesQuery.isSuccess,
    isQueueSnapshotUnavailable: !sessionQuery.isFetchedAfterMount || !sessionQuery.isSuccess
      || !matchPlansQuery.isFetchedAfterMount || !matchPlansQuery.isSuccess
      || matchPlansQuery.fetchStatus === 'paused',
    queueSnapshotUpdatedAt: matchPlansQuery.dataUpdatedAt,
    lastUpdatedAt: Math.max(
      sessionQuery.dataUpdatedAt,
      participantsQuery.dataUpdatedAt,
      sessionCourtsQuery.dataUpdatedAt,
      matchesQuery.dataUpdatedAt,
      matchPlansQuery.dataUpdatedAt,
    ),
    realtimeConnected,
    data: {
      session: sessionQuery.data,
      venue: venueQuery.data,
      sessionCourts: sessionCourtsQuery.data,
      venueCourts: venueCourtsQuery.data,
      participants: participantsQuery.data,
      players: playersQuery.data,
      matches: matchesQuery.data,
      matchPlans: matchPlansQuery.data,
    },
  }
}
