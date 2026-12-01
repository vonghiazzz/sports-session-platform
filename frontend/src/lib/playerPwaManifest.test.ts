/// <reference types="node" />
// @vitest-environment node

import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'

const publicDir = new URL('../../public/', import.meta.url)

describe('Player PWA manifest', () => {
  it('uses a stable Player launch route without embedding identity', () => {
    const player = JSON.parse(
      readFileSync(new URL('player-manifest.webmanifest', publicDir), 'utf8'),
    )
    const host = JSON.parse(
      readFileSync(new URL('manifest.webmanifest', publicDir), 'utf8'),
    )

    expect(player).toMatchObject({
      id: '/player-app',
      name: 'Người chơi — Phiên thể thao',
      short_name: 'Người chơi',
      start_url: '/player-app',
      scope: '/',
      display: 'standalone',
    })
    expect(JSON.stringify(player)).not.toMatch(
      /player-session|phone|token|550e8400/i,
    )
    expect(host).toMatchObject({
      id: '/',
      start_url: '/',
      scope: '/',
      display: 'standalone',
    })

    const playerHtml = readFileSync(
      new URL('../../player.html', import.meta.url),
      'utf8',
    )
    expect(playerHtml).toContain(
      '<link rel="manifest" href="/player-manifest.webmanifest" />',
    )
    expect(playerHtml).toContain(
      '<meta name="apple-mobile-web-app-title" content="Người chơi" />',
    )
  })
})
