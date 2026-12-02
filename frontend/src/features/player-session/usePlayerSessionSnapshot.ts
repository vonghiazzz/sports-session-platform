import { useQuery } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import type {
  PlayerSessionSnapshotResponse,
  TurnCallResponse,
} from '../../api/contracts'
import { HttpError } from '../../api/http'
import { getPlayerSessionSnapshot } from '../../api/playerSessionAccessApi'
import {
  composePlayerSessionSnapshotViewModel,
  type PlayerSessionViewModel,
} from './playerSessionModel'

export const PLAYER_SESSION_SNAPSHOT_POLL_INTERVAL_MS = 5_000
export const PLAYER_SESSION_SNAPSHOT_SCHEMA_VERSION = 2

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

export function usePlayerSessionSnapshot(
  token: string,
  enabled: boolean,
): PlayerSessionSnapshotState {
  const [manualRefreshPending, setManualRefreshPending] = useState(false)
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
      return PLAYER_SESSION_SNAPSHOT_POLL_INTERVAL_MS
    },
  })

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
    isQueueSnapshotUnavailable: query.fetchStatus === 'paused',
    queueSnapshotUpdatedAt: query.dataUpdatedAt,
  }
}
