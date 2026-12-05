import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  HOST_SESSION_SSE_INITIAL_RETRY_MS,
  hostRealtimeQueryKeys,
  useHostSessionRealtime,
} from './useHostSessionRealtime'

class FakeEventSource {
  static instances: FakeEventSource[] = []
  readonly url: string
  readonly listeners = new Map<string, Array<(event: MessageEvent<string>) => void>>()
  onerror: ((event: Event) => void) | null = null
  closed = false

  constructor(url: string | URL) {
    this.url = String(url)
    FakeEventSource.instances.push(this)
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    const current = this.listeners.get(type) ?? []
    current.push(listener as (event: MessageEvent<string>) => void)
    this.listeners.set(type, current)
  }

  close() {
    this.closed = true
  }

  emit(type: string, data = '', lastEventId = '') {
    const event = { data, lastEventId } as MessageEvent<string>
    for (const listener of this.listeners.get(type) ?? []) listener(event)
  }

  fail() {
    this.onerror?.(new Event('error'))
  }
}

function renderRealtime(enabled = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  function Wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  const rendered = renderHook(
    () => useHostSessionRealtime('session/1', enabled),
    { wrapper: Wrapper },
  )
  return { ...rendered, client, invalidate }
}

describe('useHostSessionRealtime', () => {
  beforeEach(() => {
    FakeEventSource.instances = []
    vi.stubGlobal('EventSource', FakeEventSource)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('maps match lifecycle to only runtime query groups', () => {
    expect(hostRealtimeQueryKeys('s1', 'MATCH_STARTED')).toEqual([
      ['sessionParticipants', 's1'],
      ['sessionCourts', 's1'],
      ['sessionMatches', 's1'],
      ['sessionMatchPlans', 's1'],
      ['sessionTurnCalls', 's1'],
    ])
    expect(hostRealtimeQueryKeys('s1', 'PARTICIPANT_UPDATED')).toEqual([
      ['sessionParticipants', 's1'],
      ['players'],
    ])
    expect(hostRealtimeQueryKeys('s1', 'COURT_UPDATED')).toEqual([
      ['sessionCourts', 's1'],
    ])
    expect(hostRealtimeQueryKeys('s1', 'TURN_CALL_CREATED')).toEqual([
      ['sessionTurnCalls', 's1'],
    ])
    expect(hostRealtimeQueryKeys('s1', 'TURN_CALL_ACKNOWLEDGED')).toEqual([
      ['sessionTurnCalls', 's1'],
    ])
    expect(hostRealtimeQueryKeys('s1', 'TURN_CALL_UPDATED')).toEqual([
      ['sessionTurnCalls', 's1'],
    ])
  })

  it('connects, invalidates a baseline and deduplicates event ids', () => {
    const { result, client, invalidate } = renderRealtime()
    const source = FakeEventSource.instances[0]
    expect(source.url).toBe('/api/sessions/session%2F1/events')

    act(() => source.emit('connected'))
    expect(result.current).toBe(true)
    expect(invalidate).toHaveBeenCalledTimes(6)
    invalidate.mockClear()

    act(() => {
      source.emit(
        'session-invalidated',
        JSON.stringify({ reason: 'PARTICIPANT_UPDATED' }),
        'event-1',
      )
      source.emit(
        'session-invalidated',
        JSON.stringify({ reason: 'PARTICIPANT_UPDATED' }),
        'event-1',
      )
    })
    expect(invalidate).toHaveBeenCalledTimes(2)
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ['sessionParticipants', 'session/1'],
      exact: true,
    })
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ['players'],
      exact: true,
    })
    client.clear()
  })

  it('reconnects with polling fallback after stream error', () => {
    vi.useFakeTimers()
    const { result, client } = renderRealtime()
    const first = FakeEventSource.instances[0]
    act(() => first.emit('connected'))
    expect(result.current).toBe(true)

    act(() => first.fail())
    expect(first.closed).toBe(true)
    expect(result.current).toBe(false)
    act(() => vi.advanceTimersByTime(HOST_SESSION_SSE_INITIAL_RETRY_MS))
    expect(FakeEventSource.instances).toHaveLength(2)
    act(() => first.fail())
    expect(FakeEventSource.instances[1].closed).toBe(false)
    client.clear()
  })

  it('does not connect when disabled', () => {
    const { result, client } = renderRealtime(false)
    expect(result.current).toBe(false)
    expect(FakeEventSource.instances).toHaveLength(0)
    client.clear()
  })
})
