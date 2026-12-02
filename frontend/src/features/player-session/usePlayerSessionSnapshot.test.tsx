import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlayerSessionSnapshotResponse } from '../../api/contracts'
import { HttpError } from '../../api/http'
import { getPlayerSessionSnapshot } from '../../api/playerSessionAccessApi'
import { usePlayerSessionSnapshot } from './usePlayerSessionSnapshot'

vi.mock('../../api/playerSessionAccessApi', () => ({
  getPlayerSessionSnapshot: vi.fn(),
}))

const getSnapshotMock = vi.mocked(getPlayerSessionSnapshot)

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
})
