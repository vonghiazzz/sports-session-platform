import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolvePlayerSessionAccess, savePlayerPushSubscription } from './playerSessionAccessApi'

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
