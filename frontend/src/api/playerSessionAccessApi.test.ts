import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getPlayerSessionSnapshot,
  resolvePlayerSessionAccess,
  savePlayerPushSubscription,
} from './playerSessionAccessApi'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Player Session access API', () => {
  it('resolves an opaque token to the internal Session locator', async () => {
    const response = {
      sessionId: '68b18f04-51f2-40eb-bbab-d551003574aa',
      sessionParticipantId: '6634a800-982c-4b1a-ad5a-ae2522e39d40',
    }
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify(response), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      resolvePlayerSessionAccess('token/with-reserved-character'),
    ).resolves.toEqual(response)
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/player-session-access/token%2Fwith-reserved-character',
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: undefined,
      },
    )
  })

  it('reads the versioned Player snapshot from the encoded token path', async () => {
    const response = {
      schemaVersion: 2,
      snapshotAt: '2026-12-02T00:00:00Z',
      session: {
        id: 'session-1',
        title: 'Session',
        status: 'IN_PROGRESS',
        version: 1,
        updatedAt: '2026-12-02T00:00:00Z',
      },
      participant: {
        id: 'participant-1',
        participantCode: 1,
        status: 'WAITING',
        playerDisplayName: 'Player',
        phoneLast4: null,
        version: 1,
        updatedAt: '2026-12-02T00:00:00Z',
      },
      activeMatch: null,
      queuedMatchPlan: null,
      turnCall: null,
    }
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify(response), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      getPlayerSessionSnapshot('token/with-reserved-character'),
    ).resolves.toEqual(response)
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/player-session-access/token%2Fwith-reserved-character/snapshot',
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: undefined,
      },
    )
  })

  it('POSTs endpoint and keys to the encoded token path and accepts 204', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)
    const subscription = {
      endpoint: 'https://push.example.test/device',
      keys: { p256dh: 'device-key', auth: 'auth-key' },
    }

    await expect(savePlayerPushSubscription('route/token', subscription)).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      '/api/player-session-access/route%2Ftoken/push-subscriptions',
      {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        signal: undefined,
        body: JSON.stringify(subscription),
      },
    )
  })
})
