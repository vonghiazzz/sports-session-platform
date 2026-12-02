import { afterEach, describe, expect, it, vi } from 'vitest'
import { getSessionAuditEvents } from './sessionAuditApi'

describe('sessionAuditApi', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('reads recent audit events from the encoded Session path', async () => {
    const fetchMock = vi.fn(async () =>
      new Response('[]', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(getSessionAuditEvents('session/1', undefined, 50)).resolves.toEqual([])
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/sessions/session%2F1/audit-events?limit=50',
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: undefined,
      },
    )
  })
})
