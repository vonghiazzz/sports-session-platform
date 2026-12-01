/// <reference types="node" />
// @vitest-environment node

import { existsSync, readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

const publicDir = new URL('../../public/', import.meta.url)
const source = readFileSync(new URL('sw.js', publicDir), 'utf8')
const origin = 'https://sports.example'
const otherPlayer = '/player-session/24efb732-449b-46d9-a3bc-be9ac9038f04'
const turn = {
  type: 'PLAYER_TURN',
  matchId: '550e8400-e29b-41d4-a716-446655440000',
  title: 'Tới lượt bạn!',
  body: 'Vui lòng vào Sân 2.',
  courtName: 'Sân 2',
  url: '/player-session/274a166c-b9d9-43f4-a1d2-058721849b04',
}
const tag = `player-turn:${turn.matchId}`

function worker() {
  const handlers = new Map<string, (event: unknown) => void>()
  const showNotification = vi.fn().mockResolvedValue(undefined)
  const matchAll = vi.fn().mockResolvedValue([])
  const openWindow = vi.fn().mockResolvedValue(undefined)
  const waitUntil = vi.fn()
  const close = vi.fn()
  runInNewContext(source, {
    URL,
    self: {
      addEventListener: (type: string, handle: (event: unknown) => void) => handlers.set(type, handle),
      registration: { showNotification },
      location: { origin },
      clients: { matchAll, openWindow },
    },
  })
  function push(data?: { json: () => unknown }) {
    handlers.get('push')!({ data, waitUntil })
  }
  function click(data?: unknown, notificationTag = tag) {
    handlers.get('notificationclick')!({ notification: { close, data, tag: notificationTag }, waitUntil })
  }
  return { handlers, push, click, showNotification, waitUntil, close, matchAll, openWindow }
}

describe('player turn service worker', () => {
  it('shows the exact title and court body with the existing icon and persistent tag', async () => {
    const { push, showNotification, waitUntil } = worker()
    push({ json: () => turn })

    expect(showNotification).toHaveBeenCalledExactlyOnceWith(turn.title, {
      body: turn.body,
      icon: '/icons/sports-192.png',
      tag,
      renotify: true,
      data: { url: turn.url },
    })
    expect(existsSync(new URL('icons/sports-192.png', publicDir))).toBe(true)
    expect(waitUntil).toHaveBeenCalledOnce()
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined()
  })

  it('ignores absent, malformed, unrelated, and incomplete messages', () => {
    const { push, showNotification, waitUntil } = worker()
    push()
    push({ json: () => { throw new SyntaxError() } })
    push({ json: () => ({ ...turn, type: 'OTHER' }) })
    push({ json: () => ({ ...turn, matchId: 'invalid' }) })
    push({ json: () => ({ ...turn, body: '' }) })
    expect(showNotification).not.toHaveBeenCalled()
    expect(waitUntil).not.toHaveBeenCalled()
  })

  it('contains a browser rejection and registers only the push and notificationclick events', async () => {
    const { handlers, push, showNotification, waitUntil } = worker()
    showNotification.mockRejectedValueOnce(new Error('Blocked'))
    push({ json: () => turn })
    expect([...handlers.keys()]).toEqual(['push', 'notificationclick'])
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined()
  })

  it.each([
    undefined, null, 123,
    'https://evil.example', '//evil.example', 'javascript:alert(1)',
    `${origin}${turn.url}`, '/host', '/player-session/not-a-uuid',
    `${turn.url}?next=/host`, `${turn.url}#fragment`, `${turn.url}?`, `${turn.url}#`,
    `${turn.url}/`, `${turn.url}\n`, `/other/..${turn.url}`,
    turn.url.replace('/player-session/', '/player-session/%32'),
  ])('displays the notification without allowing navigation for URL %s', (url) => {
    const { push, click, showNotification, close, matchAll, openWindow, waitUntil } = worker()
    push({ json: () => ({ ...turn, url }) })
    expect(showNotification).toHaveBeenCalledExactlyOnceWith(turn.title, {
      body: turn.body, icon: '/icons/sports-192.png', tag, renotify: true,
    })
    waitUntil.mockClear()
    click({ url })
    expect(close).toHaveBeenCalledOnce()
    expect(waitUntil).not.toHaveBeenCalled()
    expect(matchAll).not.toHaveBeenCalled()
    expect(openWindow).not.toHaveBeenCalled()
  })

  it('focuses only the exact matching player tab, including uncontrolled windows', async () => {
    const { click, close, matchAll, openWindow, waitUntil } = worker()
    const focus = vi.fn()
    const unrelatedFocus = vi.fn()
    matchAll.mockResolvedValueOnce([
      ...['invalid', `${origin}/host`, origin + otherPlayer, `https://evil.example${turn.url}`,
        `${origin}${turn.url}?`, `${origin}${turn.url}#`, `https://user@sports.example${turn.url}`]
        .map((url) => ({ url, focus: unrelatedFocus })),
      { url: `https://SPORTS.example:443${turn.url}`, focus },
    ])

    click({ url: turn.url })
    expect(close).toHaveBeenCalledOnce()
    expect(matchAll).toHaveBeenCalledExactlyOnceWith({ type: 'window', includeUncontrolled: true })
    await waitUntil.mock.calls[0][0]
    expect(focus).toHaveBeenCalledOnce()
    expect(unrelatedFocus).not.toHaveBeenCalled()
    expect(openWindow).not.toHaveBeenCalled()
  })

  it('opens the correct relative route once when all open tabs are unrelated', async () => {
    const { click, close, matchAll, openWindow, waitUntil } = worker()
    const focus = vi.fn()
    matchAll.mockResolvedValueOnce([{ url: origin + turn.url, focus }, { url: `${origin}/host`, focus }])

    click({ url: otherPlayer })
    await waitUntil.mock.calls[0][0]
    expect(close).toHaveBeenCalledOnce()
    expect(focus).not.toHaveBeenCalled()
    expect(openWindow).toHaveBeenCalledExactlyOnceWith(otherPlayer)
  })

  it('ignores other notification tags and closes a player turn with missing navigation data', () => {
    const { click, close, matchAll, openWindow, waitUntil } = worker()
    click({ url: turn.url }, 'another-notification')
    click({ url: turn.url }, 'player-turn:malformed')
    expect(close).not.toHaveBeenCalled()
    click()
    expect(close).toHaveBeenCalledOnce()
    expect(waitUntil).not.toHaveBeenCalled()
    expect(matchAll).not.toHaveBeenCalled()
    expect(openWindow).not.toHaveBeenCalled()
  })

  it('contains an open-window rejection', async () => {
    const { click, openWindow, waitUntil } = worker()
    openWindow.mockRejectedValueOnce(new Error('Blocked'))
    click({ url: turn.url })
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined()
    expect(openWindow).toHaveBeenCalledExactlyOnceWith(turn.url)
  })

  it('contains a focus rejection without opening a duplicate', async () => {
    const { click, matchAll, openWindow, waitUntil } = worker()
    const focus = vi.fn().mockRejectedValueOnce(new Error('Blocked'))
    matchAll.mockResolvedValueOnce([{ url: origin + turn.url, focus }])
    click({ url: turn.url })
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined()
    expect(focus).toHaveBeenCalledOnce()
    expect(openWindow).not.toHaveBeenCalled()
  })

  it('contains a client lookup rejection without opening a duplicate', async () => {
    const { click, matchAll, openWindow, waitUntil } = worker()
    matchAll.mockRejectedValueOnce(new Error('Blocked'))
    click({ url: turn.url })
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined()
    expect(openWindow).not.toHaveBeenCalled()
  })
})
