import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  classifyRuntimeRoute,
  reportFrontendRuntimeError,
} from './runtimeErrorTelemetry'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('classifyRuntimeRoute', () => {
  it.each([
    ['/', 'HOST_HOME'],
    ['/sessions/new', 'SESSION_SETUP'],
    ['/sessions/123', 'LIVE_SESSION'],
    ['/sessions/123/check-in', 'CHECK_IN'],
    ['/sessions/123/player/456', 'PLAYER_SESSION'],
    ['/player-session/00000000-0000-0000-0000-000000000001', 'PLAYER_CAPABILITY'],
    ['/player-app', 'PLAYER_APP'],
    ['/players', 'PLAYERS'],
    ['/players/123', 'PLAYER_DETAIL'],
    ['/unknown', 'OTHER'],
  ])('maps %s without exposing dynamic identifiers', (path, expected) => {
    expect(classifyRuntimeRoute(path)).toBe(expected)
  })
})

describe('reportFrontendRuntimeError', () => {
  it('sends only bounded enums and never the token or raw error details', async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(null, { status: 204 }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const token = '00000000-0000-0000-0000-000000000001'

    await reportFrontendRuntimeError(
      'WINDOW_ERROR',
      `/player-session/${token}`,
    )

    expect(fetchMock).toHaveBeenCalledOnce()
    const [, init] = fetchMock.mock.calls[0]
    const body = String(init?.body)
    expect(JSON.parse(body)).toEqual({
      kind: 'WINDOW_ERROR',
      routeGroup: 'PLAYER_CAPABILITY',
    })
    expect(body).not.toContain(token)
    expect(body).not.toContain('stack')
    expect(body).not.toContain('message')
  })

  it('contains telemetry network failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))

    await expect(
      reportFrontendRuntimeError('UNHANDLED_REJECTION', '/sessions/123'),
    ).resolves.toBeUndefined()
  })
})
