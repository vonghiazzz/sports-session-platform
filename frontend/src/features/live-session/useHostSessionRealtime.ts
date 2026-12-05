import { useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { apiUrl } from '../../api/apiConfig'

export const HOST_SESSION_SSE_INITIAL_RETRY_MS = 1_000
export const HOST_SESSION_SSE_MAX_RETRY_MS = 30_000

type RealtimeReason =
  | 'SESSION_UPDATED'
  | 'PARTICIPANT_UPDATED'
  | 'COURT_UPDATED'
  | 'MATCH_PLAN_UPDATED'
  | 'MATCH_STARTED'
  | 'MATCH_FINISHED'
  | 'MATCH_CANCELLED'
  | 'PLAYER_REPLACED'
  | 'TURN_CALL_CREATED'
  | 'TURN_CALL_ACKNOWLEDGED'
  | 'TURN_CALL_CANCELLED'
  | 'TURN_CALL_UPDATED'

interface RealtimeEventPayload {
  readonly reason: RealtimeReason | null
}

export function hostRealtimeQueryKeys(
  sessionId: string,
  reason: RealtimeReason | null,
): readonly QueryKey[] {
  if (reason === 'SESSION_UPDATED') return [['session', sessionId]]
  if (reason === 'PARTICIPANT_UPDATED') {
    return [
      ['sessionParticipants', sessionId],
      ['players'],
    ]
  }
  if (reason === 'COURT_UPDATED') {
    return [['sessionCourts', sessionId]]
  }
  if (reason === 'MATCH_PLAN_UPDATED') {
    return [['sessionMatchPlans', sessionId]]
  }
  if (reason === 'PLAYER_REPLACED') {
    return [
      ['sessionParticipants', sessionId],
      ['sessionMatches', sessionId],
      ['sessionTurnCalls', sessionId],
    ]
  }
  if (
    reason === 'TURN_CALL_CREATED' ||
    reason === 'TURN_CALL_ACKNOWLEDGED' ||
    reason === 'TURN_CALL_CANCELLED' || reason === 'TURN_CALL_UPDATED'
  ) {
    return [['sessionTurnCalls', sessionId]]
  }
  if (
    reason === 'MATCH_STARTED' ||
    reason === 'MATCH_FINISHED' ||
    reason === 'MATCH_CANCELLED'
  ) {
    return [
      ['sessionParticipants', sessionId],
      ['sessionCourts', sessionId],
      ['sessionMatches', sessionId],
      ['sessionMatchPlans', sessionId],
      ['sessionTurnCalls', sessionId],
    ]
  }
  if (reason === null) {
    return [
      ['session', sessionId],
      ['sessionParticipants', sessionId],
      ['sessionCourts', sessionId],
      ['sessionMatches', sessionId],
      ['sessionMatchPlans', sessionId],
      ['sessionTurnCalls', sessionId],
    ]
  }
  return []
}

export function useHostSessionRealtime(
  sessionId: string,
  enabled: boolean,
): boolean {
  const queryClient = useQueryClient()
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    if (!enabled || sessionId.length === 0 || typeof EventSource !== 'function') {
      return
    }

    let stopped = false
    let source: EventSource | null = null
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    let retryMs = HOST_SESSION_SSE_INITIAL_RETRY_MS
    let lastEventId = ''

    const invalidate = (reason: RealtimeReason | null) =>
      Promise.all(
        hostRealtimeQueryKeys(sessionId, reason).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey, exact: true }),
        ),
      )

    const connect = () => {
      if (stopped) return
      lastEventId = ''
      const current = new EventSource(
        apiUrl(`/api/sessions/${encodeURIComponent(sessionId)}/events`),
      )
      source = current
      current.addEventListener('connected', () => {
        if (stopped || source !== current) return
        retryMs = HOST_SESSION_SSE_INITIAL_RETRY_MS
        setConnected(true)
        void invalidate(null)
      })
      current.addEventListener('session-invalidated', (rawEvent) => {
        if (stopped || source !== current) return
        const event = rawEvent as MessageEvent<string>
        if (event.lastEventId.length > 0) {
          if (event.lastEventId === lastEventId) return
          lastEventId = event.lastEventId
        }
        try {
          const payload = JSON.parse(event.data) as RealtimeEventPayload
          void invalidate(payload.reason)
        } catch {
          void invalidate(null)
        }
      })
      current.onerror = () => {
        if (stopped || source !== current) return
        current.close()
        source = null
        setConnected(false)
        const delay = retryMs
        retryMs = Math.min(retryMs * 2, HOST_SESSION_SSE_MAX_RETRY_MS)
        retryTimer = setTimeout(connect, delay)
      }
    }

    connect()
    return () => {
      stopped = true
      if (retryTimer !== null) clearTimeout(retryTimer)
      source?.close()
    }
  }, [enabled, queryClient, sessionId])

  return enabled && typeof EventSource === 'function' ? connected : false
}
