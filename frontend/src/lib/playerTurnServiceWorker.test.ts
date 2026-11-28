/// <reference types="node" />
// @vitest-environment node

import { existsSync, readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

const publicDir = new URL('../../public/', import.meta.url)
const source = readFileSync(new URL('sw.js', publicDir), 'utf8')
const turn = {
  type: 'PLAYER_TURN',
  matchId: '550e8400-e29b-41d4-a716-446655440000',
  title: 'Tới lượt bạn!',
  body: 'Vui lòng vào Sân 2.',
  courtName: 'Sân 2',
}

function worker() {
  const handlers = new Map<string, (event: unknown) => void>()
  const showNotification = vi.fn().mockResolvedValue(undefined)
  const waitUntil = vi.fn()
  runInNewContext(source, {
    self: {
      addEventListener: (type: string, handle: (event: unknown) => void) => handlers.set(type, handle),
      registration: { showNotification },
    },
  })
  function push(data?: { json: () => unknown }) {
    handlers.get('push')!({ data, waitUntil })
  }
  return { handlers, push, showNotification, waitUntil }
}

describe('player turn service worker', () => {
  it('shows the exact title and court body with the existing icon and persistent tag', async () => {
    const { push, showNotification, waitUntil } = worker()
    push({ json: () => turn })

    expect(showNotification).toHaveBeenCalledExactlyOnceWith(turn.title, {
      body: turn.body,
      icon: '/icons/sports-192.png',
      tag: `player-turn:${turn.matchId}`,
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

  it('contains a browser rejection and registers only a push event', async () => {
    const { handlers, push, showNotification, waitUntil } = worker()
    showNotification.mockRejectedValueOnce(new Error('Blocked'))
    push({ json: () => turn })
    expect([...handlers.keys()]).toEqual(['push'])
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined()
  })
})
