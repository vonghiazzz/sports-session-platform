/// <reference types="node" />
// @vitest-environment node

import { existsSync, readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

const publicDir = new URL('../../public/', import.meta.url)
const source = readFileSync(new URL('sw.js', publicDir), 'utf8')
const origin = 'https://sports.example'
const bootstrapPath = '/player-session/274a166c-b9d9-43f4-a1d2-058721849b04'
const playerAppPath = '/player-app'
const turn = {
  type: 'PLAYER_TURN',
  matchId: '550e8400-e29b-41d4-a716-446655440000',
  turnCallId: '650e8400-e29b-41d4-a716-446655440000',
  notificationGeneration: 1,
  notificationAttempt: 1,
  title: 'Tới lượt bạn!',
  body: 'Vui lòng vào Sân 2.',
  courtName: 'Sân 2',
  url: '/sessions/host-session',
}
const tag = `player-turn:${turn.turnCallId}:1:1`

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
      addEventListener: (
        type: string,
        handle: (event: unknown) => void,
      ) => handlers.set(type, handle),
      registration: { showNotification },
      location: { origin },
      clients: { matchAll, openWindow },
    },
  })

  function push(data?: { json: () => unknown }) {
    handlers.get('push')!({ data, waitUntil })
  }

  function click(notificationTag = tag) {
    handlers.get('notificationclick')!({
      notification: { close, tag: notificationTag },
      waitUntil,
    })
  }

  return {
    handlers,
    push,
    click,
    showNotification,
    waitUntil,
    close,
    matchAll,
    openWindow,
  }
}

describe('player turn service worker', () => {
  it('shows background notification with TurnCall/generation/attempt dedupe identity', async () => {
    const { push, showNotification, waitUntil } = worker()
    push({ json: () => turn })
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined()

    expect(showNotification).toHaveBeenCalledExactlyOnceWith(turn.title, {
      body: turn.body,
      icon: '/icons/sports-192.png',
      tag,
      renotify: false,
      data: {
        playerApp: true,
        turnCallId: turn.turnCallId,
        notificationGeneration: 1,
        notificationAttempt: 1,
      },
    })
    expect(JSON.stringify(showNotification.mock.calls[0])).not.toContain(
      '274a166c-b9d9-43f4-a1d2-058721849b04',
    )
    expect(JSON.stringify(showNotification.mock.calls[0])).not.toContain(
      '/sessions/host-session',
    )
    expect(existsSync(new URL('icons/sports-192.png', publicDir))).toBe(true)
  })

  it('routes a visible Player event to foreground audio without also showing a system notification', async () => {
    const { push, showNotification, matchAll, waitUntil } = worker()
    const postMessage = vi.fn()
    matchAll.mockResolvedValueOnce([{
      url: origin + playerAppPath,
      visibilityState: 'visible',
      postMessage,
    }])

    push({ json: () => turn })
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined()

    expect(postMessage).toHaveBeenCalledExactlyOnceWith({
      type: 'PLAYER_TURN_FOREGROUND',
      turnCallId: turn.turnCallId,
      notificationGeneration: 1,
      notificationAttempt: 1,
    })
    expect(showNotification).not.toHaveBeenCalled()
  })

  it('ignores absent, malformed, unrelated, and incomplete messages', () => {
    const { push, showNotification, waitUntil } = worker()
    push()
    push({ json: () => { throw new SyntaxError() } })
    push({ json: () => ({ ...turn, type: 'OTHER' }) })
    push({ json: () => ({ ...turn, matchId: 'invalid' }) })
    push({ json: () => ({ ...turn, notificationAttempt: 4 }) })
    push({ json: () => ({ ...turn, body: '' }) })

    expect(showNotification).not.toHaveBeenCalled()
    expect(waitUntil).not.toHaveBeenCalled()
  })

  it('contains a browser showNotification rejection and registers only push/click events', async () => {
    const { handlers, push, showNotification, waitUntil } = worker()
    showNotification.mockRejectedValueOnce(new Error('Blocked'))
    push({ json: () => turn })

    expect([...handlers.keys()]).toEqual(['push', 'notificationclick'])
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined()
  })

  it.each([
    playerAppPath,
    bootstrapPath,
  ])('focuses an existing Player client at %s instead of opening Host View', async (path) => {
    const { click, close, matchAll, openWindow, waitUntil } = worker()
    const playerFocus = vi.fn().mockResolvedValue(undefined)
    const hostFocus = vi.fn().mockResolvedValue(undefined)
    matchAll.mockResolvedValueOnce([
      { url: `${origin}/sessions/host-session`, focus: hostFocus },
      { url: origin + path, focus: playerFocus },
    ])

    click()
    await waitUntil.mock.calls[0][0]

    expect(close).toHaveBeenCalledOnce()
    expect(matchAll).toHaveBeenCalledExactlyOnceWith({
      type: 'window',
      includeUncontrolled: true,
    })
    expect(playerFocus).toHaveBeenCalledOnce()
    expect(hostFocus).not.toHaveBeenCalled()
    expect(openWindow).not.toHaveBeenCalled()
  })

  it('opens the stable Player PWA route when no Player client is open', async () => {
    const { click, close, matchAll, openWindow, waitUntil } = worker()
    matchAll.mockResolvedValueOnce([
      { url: `${origin}/`, focus: vi.fn() },
      { url: `${origin}/sessions/host-session`, focus: vi.fn() },
    ])

    click()
    await waitUntil.mock.calls[0][0]

    expect(close).toHaveBeenCalledOnce()
    expect(openWindow).toHaveBeenCalledExactlyOnceWith(playerAppPath)
  })

  it('ignores unrelated or malformed notification tags', () => {
    const { click, close, matchAll, openWindow, waitUntil } = worker()
    click('another-notification')
    click('player-turn:malformed')

    expect(close).not.toHaveBeenCalled()
    expect(waitUntil).not.toHaveBeenCalled()
    expect(matchAll).not.toHaveBeenCalled()
    expect(openWindow).not.toHaveBeenCalled()
  })

  it('contains openWindow rejection without leaking to the page', async () => {
    const { click, openWindow, waitUntil } = worker()
    openWindow.mockRejectedValueOnce(new Error('Blocked'))

    click()
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined()
    expect(openWindow).toHaveBeenCalledExactlyOnceWith(playerAppPath)
  })

  it('contains focus rejection without opening a duplicate', async () => {
    const { click, matchAll, openWindow, waitUntil } = worker()
    const focus = vi.fn().mockRejectedValueOnce(new Error('Blocked'))
    matchAll.mockResolvedValueOnce([{ url: origin + playerAppPath, focus }])

    click()
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined()
    expect(focus).toHaveBeenCalledOnce()
    expect(openWindow).not.toHaveBeenCalled()
  })

  it('contains client lookup rejection without opening an unrelated window', async () => {
    const { click, matchAll, openWindow, waitUntil } = worker()
    matchAll.mockRejectedValueOnce(new Error('Blocked'))

    click()
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined()
    expect(openWindow).not.toHaveBeenCalled()
  })
})
