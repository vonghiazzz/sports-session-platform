/// <reference types="node" />
// @vitest-environment node

import { existsSync, readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('registerServiceWorker', () => {
  const register = vi.fn()

  beforeEach(() => {
    vi.resetModules()
    register.mockReset()
    vi.stubEnv('PROD', true)
    vi.stubGlobal('window', { isSecureContext: true })
    vi.stubGlobal('navigator', { serviceWorker: { register } })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('registers the static root worker once across repeated bootstrap calls', async () => {
    const { registerServiceWorker } = await import('./registerServiceWorker')
    register.mockResolvedValue({})

    await expect(
      Promise.all([registerServiceWorker(), registerServiceWorker()]),
    ).resolves.toEqual([undefined, undefined])
    await registerServiceWorker()

    expect(register).toHaveBeenCalledExactlyOnceWith('/sw.js')
    expect(existsSync(new URL('../../public/sw.js', import.meta.url))).toBe(true)
  })

  it.each(['rejection', 'synchronous error'])('contains a registration %s', async (failure) => {
    const error = new Error('registration unavailable')
    if (failure === 'rejection') {
      register.mockRejectedValue(error)
    } else {
      register.mockImplementation(() => {
        throw error
      })
    }
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { registerServiceWorker } = await import('./registerServiceWorker')

    await expect(registerServiceWorker()).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledOnce()
  })

  it('skips unsupported browsers', async () => {
    vi.stubGlobal('navigator', {})
    const { registerServiceWorker } = await import('./registerServiceWorker')

    await expect(registerServiceWorker()).resolves.toBeUndefined()
    expect(register).not.toHaveBeenCalled()
  })

  it('skips insecure contexts', async () => {
    vi.stubGlobal('window', { isSecureContext: false })
    const { registerServiceWorker } = await import('./registerServiceWorker')

    await registerServiceWorker()
    expect(register).not.toHaveBeenCalled()
  })

  it('skips the Vite development server', async () => {
    vi.stubEnv('PROD', false)
    const { registerServiceWorker } = await import('./registerServiceWorker')

    await registerServiceWorker()
    expect(register).not.toHaveBeenCalled()
  })
})

it('links the root manifest and ships its declared icon sizes', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
  expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />')

  const publicDir = new URL('../../public/', import.meta.url)
  const manifest = JSON.parse(readFileSync(new URL('manifest.webmanifest', publicDir), 'utf8'))
  expect(manifest).toMatchObject({ start_url: '/', scope: '/', display: 'standalone' })
  expect(manifest.icons).toEqual([
    { src: '/icons/sports-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icons/sports-512.png', sizes: '512x512', type: 'image/png' },
  ])

  for (const { src, sizes } of manifest.icons) {
    const png = readFileSync(new URL(`.${src}`, publicDir))
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(sizes)
  }
})
