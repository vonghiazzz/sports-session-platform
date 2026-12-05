import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlayerSessionSnapshotResponse } from '../../api/contracts'
import { HttpError } from '../../api/http'
import { getPlayerSessionSnapshot } from '../../api/playerSessionAccessApi'
import { usePlayerSessionSnapshot } from './usePlayerSessionSnapshot'

vi.mock('../../api/playerSessionAccessApi', () => ({
  getPlayerSessionSnapshot: vi.fn(),
}))

const getSnapshotMock = vi.mocked(getPlayerSessionSnapshot)

class FakeEventSource {
  static instances: FakeEventSource[] = []

  readonly url: string
  onopen: ((event: Event) => void) | null = null
  onerror: ((event: Event) => void) | null = null
  closed = false
  private readonly listeners = new Map<string, Array<(event: MessageEvent) => void>>()

  constructor(url: string | URL) {
    this.url = String(url)
    FakeEventSource.instances.push(this)
  }

  addEventListener(type: string, listener: (event: MessageEvent) => void) {
    const listeners = this.listeners.get(type) ?? []
    listeners.push(listener)
    this.listeners.set(type, listeners)
  }

  close() {
    this.closed = true
  }

  open() {
    this.onopen?.(new Event('open'))
  }

  fail() {
    this.onerror?.(new Event('error'))
  }

  invalidate(lastEventId: string) {
    const event = new MessageEvent('snapshot-invalidated', { lastEventId })
    for (const listener of this.listeners.get('snapshot-invalidated') ?? []) {
      listener(event)
    }
  }
}

function snapshot(schemaVersion = 2): PlayerSessionSnapshotResponse {
  return {
    schemaVersion,
    snapshotAt: '2026-12-02T00:00:00Z',
    session: {
      id: 'session-1',
      title: 'Wednesday Badminton',
      status: 'IN_PROGRESS',
      version: 1,
      updatedAt: '2026-12-02T00:00:00Z',
    },
    participant: {
      id: 'participant-1',
      participantCode: 1,
      status: 'WAITING',
      playerDisplayName: 'An Nguyen',
      phoneLast4: '5678',
      version: 1,
      updatedAt: '2026-12-02T00:00:00Z',
    },
    activeMatch: null,
    queuedMatchPlan: {
      id: 'plan-1',
      sessionCourtId: 'session-court-2',
      courtName: 'Court Two',
      status: 'QUEUED',
      queuePosition: 1,
      participants: [
        { sessionParticipantId: 'participant-1', participantCode: 1, displayName: 'An Nguyen', teamSide: 'A', teamSlot: 1 },
        { sessionParticipantId: 'participant-2', participantCode: 2, displayName: 'Bao Tran', teamSide: 'A', teamSlot: 2 },
        { sessionParticipantId: 'participant-3', participantCode: 3, displayName: 'Chi Le', teamSide: 'B', teamSlot: 1 },
        { sessionParticipantId: 'participant-4', participantCode: 4, displayName: 'Dung Pham', teamSide: 'B', teamSlot: 2 },
      ],
      version: 1,
      updatedAt: '2026-12-02T00:00:00Z',
    },
    turnCall: null,
  }
}

function renderSnapshot(enabled = true) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  function Wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  const rendered = renderHook(
    () => usePlayerSessionSnapshot('player-token', enabled),
    { wrapper: Wrapper },
  )
  return { ...rendered, client }
}

describe('usePlayerSessionSnapshot', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    FakeEventSource.instances = []
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('uses schema v2 snapshot as the Player View source', async () => {
    getSnapshotMock.mockResolvedValue(snapshot())
    const { result, client } = renderSnapshot()

    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(getSnapshotMock).toHaveBeenCalledTimes(1)
    expect(getSnapshotMock.mock.calls[0]?.[0]).toBe('player-token')
    if (result.current.status === 'ready') {
      expect(result.current.model.displayState).toBe('QUEUED')
      expect(result.current.model.activity?.courtName).toBe('Court Two')
      expect(result.current.turnCall).toBeNull()
    }
    client.clear()
  })

  it('falls back for an older snapshot schema without exposing partial data', async () => {
    getSnapshotMock.mockResolvedValue(snapshot(1))
    const { result, client } = renderSnapshot()

    await waitFor(() => expect(result.current.status).toBe('fallback'))
    client.clear()
  })

  it('treats an invalid token as not-found instead of bypassing through fallback', async () => {
    getSnapshotMock.mockRejectedValue(new HttpError(404, 'not found'))
    const { result, client } = renderSnapshot()

    await waitFor(() => expect(result.current.status).toBe('not-found'))
    client.clear()
  })

  it('does not read the snapshot when disabled', () => {
    const { result, client } = renderSnapshot(false)

    expect(result.current.status).toBe('fallback')
    expect(getSnapshotMock).not.toHaveBeenCalled()
    client.clear()
  })

  it('refetches on SSE invalidation and ignores a duplicate event id', async () => {
    vi.stubGlobal(
      'EventSource',
      FakeEventSource as unknown as typeof EventSource,
    )
    getSnapshotMock.mockResolvedValue(snapshot())
    const { result, client } = renderSnapshot()

    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(FakeEventSource.instances).toHaveLength(1)
    expect(FakeEventSource.instances[0].url).toBe(
      '/api/player-session-access/player-token/events',
    )
    act(() => FakeEventSource.instances[0].open())
    await waitFor(() => expect(getSnapshotMock).toHaveBeenCalledTimes(2))
    const before = getSnapshotMock.mock.calls.length

    act(() => FakeEventSource.instances[0].invalidate('evt-1'))
    await waitFor(() => expect(getSnapshotMock).toHaveBeenCalledTimes(before + 1))

    act(() => FakeEventSource.instances[0].invalidate('evt-1'))
    await act(async () => Promise.resolve())
    expect(getSnapshotMock).toHaveBeenCalledTimes(before + 1)
    client.clear()
  })

  it('reconnects after an SSE error and refreshes the reconnect baseline', async () => {
    vi.stubGlobal(
      'EventSource',
      FakeEventSource as unknown as typeof EventSource,
    )
    getSnapshotMock.mockResolvedValue(snapshot())
    const { result, client } = renderSnapshot()

    await waitFor(() => expect(result.current.status).toBe('ready'))
    act(() => FakeEventSource.instances[0].open())
    const beforeReconnect = getSnapshotMock.mock.calls.length
    act(() => FakeEventSource.instances[0].fail())
    expect(FakeEventSource.instances[0].closed).toBe(true)

    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(2), {
      timeout: 2_000,
    })
    act(() => FakeEventSource.instances[1].open())
    act(() => FakeEventSource.instances[0].fail()) // stale closed stream must not close the new stream
    expect(FakeEventSource.instances[1].closed).toBe(false)
    await waitFor(() =>
      expect(getSnapshotMock.mock.calls.length).toBeGreaterThan(beforeReconnect),
    )
    client.clear()
  })

  it('does not open SSE for a terminal snapshot', async () => {
    vi.stubGlobal(
      'EventSource',
      FakeEventSource as unknown as typeof EventSource,
    )
    const terminal = snapshot()
    getSnapshotMock.mockResolvedValue({
      ...terminal,
      session: { ...terminal.session, status: 'COMPLETED' },
    })
    const { result, client } = renderSnapshot()

    await waitFor(() => expect(result.current.status).toBe('ready'))
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(0))
    client.clear()
  })

})
