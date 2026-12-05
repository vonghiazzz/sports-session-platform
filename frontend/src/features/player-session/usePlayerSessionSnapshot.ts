import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import type {
  PlayerSessionSnapshotResponse,
  TurnCallResponse,
} from '../../api/contracts'
import { HttpError } from '../../api/http'
import { apiUrl } from '../../api/apiConfig'
import { getPlayerSessionSnapshot } from '../../api/playerSessionAccessApi'
import {
  composePlayerSessionSnapshotViewModel,
  type PlayerSessionViewModel,
} from './playerSessionModel'

export const PLAYER_SESSION_SNAPSHOT_POLL_INTERVAL_MS = 5_000
export const PLAYER_SESSION_SNAPSHOT_SCHEMA_VERSION = 2
export const PLAYER_SESSION_SSE_RETRY_MAX_MS = 30_000

interface PlayerSessionSnapshotQueryState {
  readonly refresh: () => Promise<void>
  readonly isRefreshing: boolean
  readonly hasBackgroundError?: boolean
}

export type PlayerSessionSnapshotState =
  | (PlayerSessionSnapshotQueryState & { readonly status: 'loading' })
  | (PlayerSessionSnapshotQueryState & { readonly status: 'not-found' })
  | (PlayerSessionSnapshotQueryState & { readonly status: 'fallback' })
  | (PlayerSessionSnapshotQueryState & {
      readonly status: 'ready'
      readonly model: PlayerSessionViewModel
      readonly turnCall: TurnCallResponse | null
      readonly isRuntimeHydrating: boolean
      readonly isQueueSnapshotUnavailable: boolean
      readonly queueSnapshotUpdatedAt: number
      readonly lastUpdatedAt: number
      readonly realtimeConnected: boolean
    })

function isTerminalSnapshot(snapshot: PlayerSessionSnapshotResponse): boolean {
  return (
    snapshot.session.status === 'COMPLETED' ||
    snapshot.session.status === 'CANCELLED'
  )
}

function canUseSnapshot(snapshot: PlayerSessionSnapshotResponse): boolean {
  return snapshot.schemaVersion >= PLAYER_SESSION_SNAPSHOT_SCHEMA_VERSION
}

export function retryPlayerSessionSnapshot(
  failureCount: number,
  error: Error,
): boolean {
  return !(error instanceof HttpError && error.status === 404) && failureCount < 1
}

function realtimeUrl(token: string): string {
  return apiUrl(`/api/player-session-access/${encodeURIComponent(token)}/events`)
}

export function usePlayerSessionSnapshot(
  token: string,
  enabled: boolean,
): PlayerSessionSnapshotState {
  const [manualRefreshPending, setManualRefreshPending] = useState(false)
  const [realtimeConnectedToken, setRealtimeConnectedToken] = useState<string | null>(null)
  const [realtimeRecoveringToken, setRealtimeRecoveringToken] = useState<string | null>(null)
  const realtimeConnected = realtimeConnectedToken === token
  const realtimeRecovering = realtimeRecoveringToken === token

  const query = useQuery({
    queryKey: ['playerSessionSnapshot', token],
    queryFn: ({ signal }) => getPlayerSessionSnapshot(token, signal),
    enabled: enabled && token.length > 0,
    retry: retryPlayerSessionSnapshot,
    refetchInterval: (current) => {
      const snapshot = current.state.data as
        | PlayerSessionSnapshotResponse
        | undefined
      if (snapshot !== undefined && isTerminalSnapshot(snapshot)) return false
      // A slow safety poll covers lost SSE invalidations; active calls use the normal fallback interval.
      return realtimeConnected && snapshot?.turnCall == null ? 15_000 : PLAYER_SESSION_SNAPSHOT_POLL_INTERVAL_MS
    },
  })
  const refetch = query.refetch
  const snapshotRealtimeReady = query.data !== undefined
    && canUseSnapshot(query.data)
  const terminal = snapshotRealtimeReady && isTerminalSnapshot(query.data)

  useEffect(() => {
    if (
      !enabled ||
      token.length === 0 ||
      !snapshotRealtimeReady ||
      terminal ||
      typeof EventSource !== 'function'
    ) {
      return
    }

    let stopped = false
    let source: EventSource | null = null
    let retryTimer: number | undefined
    let retryDelayMs = 1_000
    let hasOpened = false
    let lastEventId = ''

    const connect = () => {
      if (stopped) return
      lastEventId = ''
      const current = new EventSource(realtimeUrl(token))
      source = current
      current.onopen = () => {
        if (stopped || source !== current) return
        const isReconnect = hasOpened
        hasOpened = true
        retryDelayMs = 1_000
        setRealtimeConnectedToken(token)
        if (isReconnect) setRealtimeRecoveringToken(token)
        // Close the initial snapshot-to-subscribe gap as well as reconnect gaps.
        void refetch().finally(() => {
          if (!stopped) setRealtimeRecoveringToken(null)
        })
      }
      current.addEventListener('snapshot-invalidated', (rawEvent) => {
        if (stopped || source !== current) return
        const event = rawEvent as MessageEvent
        if (event.lastEventId.length > 0) {
          if (event.lastEventId === lastEventId) return
          lastEventId = event.lastEventId
        }
        void refetch()
      })
      current.onerror = () => {
        if (stopped || source !== current) return
        current.close()
        source = null
        setRealtimeConnectedToken(null)
        if (stopped) return
        const retryAfter = retryDelayMs
        retryDelayMs = Math.min(
          retryDelayMs * 2,
          PLAYER_SESSION_SSE_RETRY_MAX_MS,
        )
        retryTimer = window.setTimeout(connect, retryAfter)
      }
    }

    connect()
    return () => {
      stopped = true
      if (retryTimer !== undefined) window.clearTimeout(retryTimer)
      source?.close()
    }
  }, [enabled, refetch, snapshotRealtimeReady, terminal, token])

  const refresh = useCallback(async () => {
    if (!enabled || token.length === 0) return
    setManualRefreshPending(true)
    try {
      await query.refetch()
    } finally {
      setManualRefreshPending(false)
    }
  }, [enabled, query, token])

  const state = {
    refresh,
    isRefreshing: manualRefreshPending,
    hasBackgroundError: query.isError && query.data !== undefined,
  }

  if (!enabled || token.length === 0) {
    return { ...state, status: 'fallback' }
  }

  if (
    query.error instanceof HttpError &&
    query.error.status === 404 &&
    query.data === undefined
  ) {
    return { ...state, status: 'not-found' }
  }

  if (query.isPending) {
    return { ...state, status: 'loading' }
  }

  if (query.data === undefined || !canUseSnapshot(query.data)) {
    return { ...state, status: 'fallback' }
  }

  return {
    ...state,
    status: 'ready',
    model: composePlayerSessionSnapshotViewModel(query.data),
    turnCall: query.data.turnCall,
    isRuntimeHydrating: false,
    isQueueSnapshotUnavailable:
      query.fetchStatus === 'paused' || realtimeRecovering,
    queueSnapshotUpdatedAt: query.dataUpdatedAt,
    lastUpdatedAt: query.dataUpdatedAt,
    realtimeConnected,
  }
}
