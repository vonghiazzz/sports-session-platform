/// <reference types="node" />
// @vitest-environment node

import { existsSync, readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

const publicDir = new URL('../../public/', import.meta.url)
const source = readFileSync(new URL('sw.js', publicDir), 'utf8')
const origin = 'https://sports.example'
const playerAppPath = '/player-app'
const bootstrapPath = '/player-session/274a166c-b9d9-43f4-a1d2-058721849b04'
const turn = {
  type: 'PLAYER_TURN',
  matchId: '550e8400-e29b-41d4-a716-446655440000',
  title: 'Tới lượt bạn!',
  body: 'Vui lòng vào Sân 2.',
  courtName: 'Sân 2',
  url: '/sessions/host-session',
}
const tag = 'player-turn:' + turn.matchId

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
  it('shows PLAYER_TURN without personal token or route in notification data', async () => {
    const { push, showNotification, waitUntil } = worker()
    push({ json: () => turn })

    expect(showNotification).toHaveBeenCalledExactlyOnceWith(turn.title, {
      body: turn.body,
      icon: '/icons/sports-192.png',
      tag,
      renotify: true,
      data: { playerApp: true },
    })
    expect(JSON.stringify(showNotification.mock.calls[0])).not.toContain(
      '274a166c-b9d9-43f4-a1d2-058721849b04',
    )
    expect(JSON.stringify(showNotification.mock.calls[0])).not.toContain(
      '/sessions/host-session',
    )
    expect(existsSync(new URL('icons/sports-192.png', publicDir))).toBe(true)
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined()
  })

  it('ignores malformed or unrelated messages', () => {
    const { push, showNotification, waitUntil } = worker()
    push()
    push({ json: () => { throw new SyntaxError() } })
    push({ json: () => ({ ...turn, type: 'OTHER' }) })
    push({ json: () => ({ ...turn, matchId: 'invalid' }) })
    push({ json: () => ({ ...turn, body: '' }) })
    expect(showNotification).not.toHaveBeenCalled()
    expect(waitUntil).not.toHaveBeenCalled()
  })

  it('registers only push and notificationclick handlers', () => {
    const { handlers } = worker()
    expect([...handlers.keys()]).toEqual(['push', 'notificationclick'])
  })

  it.each([playerAppPath, bootstrapPath])(
    'focuses an existing Player client at %s without focusing Host View',
    async (path) => {
      const { click, matchAll, openWindow, waitUntil } = worker()
      const playerFocus = vi.fn().mockResolvedValue(undefined)
      const hostFocus = vi.fn().mockResolvedValue(undefined)
      matchAll.mockResolvedValueOnce([
        { url: origin + '/sessions/host-session', focus: hostFocus },
        { url: origin + path, focus: playerFocus },
      ])
      click()
      await waitUntil.mock.calls[0][0]
      expect(playerFocus).toHaveBeenCalledOnce()
      expect(hostFocus).not.toHaveBeenCalled()
      expect(openWindow).not.toHaveBeenCalled()
    },
  )

  it('opens the stable Player PWA route when no Player client is open', async () => {
    const { click, close, matchAll, openWindow, waitUntil } = worker()
    matchAll.mockResolvedValueOnce([
      { url: origin + '/', focus: vi.fn() },
      { url: origin + '/sessions/host-session', focus: vi.fn() },
    ])
    click()
    await waitUntil.mock.calls[0][0]
    expect(close).toHaveBeenCalledOnce()
    expect(openWindow).toHaveBeenCalledExactlyOnceWith(playerAppPath)
  })

  it('ignores unrelated notification tags', () => {
    const { click, close, waitUntil } = worker()
    click('another-notification')
    click('player-turn:malformed')
    expect(close).not.toHaveBeenCalled()
    expect(waitUntil).not.toHaveBeenCalled()
  })

  it('contains browser rejections', async () => {
    const first = worker()
    first.showNotification.mockRejectedValueOnce(new Error('Blocked'))
    first.push({ json: () => turn })
    await expect(first.waitUntil.mock.calls[0][0]).resolves.toBeUndefined()

    const second = worker()
    second.openWindow.mockRejectedValueOnce(new Error('Blocked'))
    second.click()
    await expect(second.waitUntil.mock.calls[0][0]).resolves.toBeUndefined()
  })
})
