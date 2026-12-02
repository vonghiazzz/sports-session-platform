import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const root = new URL('../dist/', import.meta.url)
const rootPath = normalize(root.pathname)
const token = '550e8400-e29b-41d4-a716-446655440000'
const playerAccess = {
  sessionId: 'session-browser-sim',
  sessionParticipantId: 'participant-browser-sim',
  playerDisplayName: 'Browser Sim Player',
  phoneLast4: null,
}

const playerSnapshot = {
  schemaVersion: 2,
  snapshotAt: '2026-12-02T00:00:00Z',
  session: {
    id: 'session-browser-sim',
    title: 'Browser Simulation Session',
    status: 'IN_PROGRESS',
    version: 1,
    updatedAt: '2026-12-02T00:00:00Z',
  },
  participant: {
    id: 'participant-browser-sim',
    participantCode: 17,
    status: 'WAITING',
    playerDisplayName: 'Browser Sim Player',
    phoneLast4: null,
    version: 1,
    updatedAt: '2026-12-02T00:00:00Z',
  },
  activeMatch: null,
  queuedMatchPlan: null,
  turnCall: null,
}

let snapshotRequestCount = 0
let sseSequence = 0
const sseClients = new Set()

function broadcastSnapshotInvalidated(reason = 'MATCH_PLAN_UPDATED') {
  const payload = JSON.stringify({
    reason,
    occurredAt: new Date().toISOString(),
  })
  for (const client of [...sseClients]) {
    client.write(
      `id: ${++sseSequence}\nevent: snapshot-invalidated\ndata: ${payload}\n\n`,
    )
  }
}

async function waitUntil(predicate, timeoutMs = 2_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  throw new Error('browser simulation timed out waiting for realtime condition')
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
}

function sendJson(res, statusCode, value) {
  const body = JSON.stringify(value)
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  })
  res.end(body)
}

async function sendFile(res, relative) {
  const safe = normalize(relative).replace(/^[/\\]+/, '')
  if (safe.split(/[/\\]+/).includes('..')) {
    res.writeHead(400)
    res.end()
    return
  }
  const filePath = join(rootPath, safe)
  try {
    const info = await stat(filePath)
    if (!info.isFile()) throw new Error('not file')
    const body = await readFile(filePath)
    res.writeHead(200, {
      'Content-Type': types[extname(filePath)] ?? 'application/octet-stream',
      'Content-Length': body.length,
    })
    res.end(body)
  } catch {
    res.writeHead(404)
    res.end()
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1')
  if (url.pathname === `/api/player-session-access/${token}/snapshot`) {
    snapshotRequestCount++
    sendJson(res, 200, playerSnapshot)
    return
  }
  if (url.pathname === `/api/player-session-access/${token}/events`) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    })
    res.write(
      `id: ${++sseSequence}\nevent: connected\nretry: 3000\ndata: ${JSON.stringify({ reason: null, occurredAt: new Date().toISOString() })}\n\n`,
    )
    sseClients.add(res)
    req.on('close', () => sseClients.delete(res))
    return
  }
  if (url.pathname === `/api/player-session-access/${token}`) {
    sendJson(res, 200, playerAccess)
    return
  }
  if (url.pathname.startsWith('/api/')) {
    sendJson(res, 404, { message: 'browser simulation fixture' })
    return
  }
  if (url.pathname === '/player-app' || url.pathname === `/player-session/${token}`) {
    await sendFile(res, 'player.html')
    return
  }
  if (url.pathname === '/') {
    await sendFile(res, 'index.html')
    return
  }
  await sendFile(res, url.pathname.slice(1))
})

await new Promise((resolve) => server.listen(4173, '127.0.0.1', resolve))

const playwrightModule =
  process.env.PWA_PLAYWRIGHT_MODULE ??
  'file:///tmp/pwa-pw/node_modules/playwright/index.mjs'
const { chromium, webkit } = await import(playwrightModule)
const base = 'http://127.0.0.1:4173'

async function run(name, browserType) {
  const browser = await browserType.launch({ headless: true })
  try {
    const context = await browser.newContext()
    const page = await context.newPage()

    await page.goto(base + '/')
    if ((await page.locator('h1').first().textContent()) !== 'Vận hành phiên chơi') {
      throw new Error(`${name}: Host Home regression`)
    }
    const hostManifest = await page.locator('link[rel="manifest"]').getAttribute('href')
    if (hostManifest !== '/manifest.webmanifest') {
      throw new Error(`${name}: Host manifest changed: ${hostManifest}`)
    }

    await page.goto(base + `/player-session/${token}`)
    await page.waitForFunction(
      () => localStorage.getItem('sports.player-pwa.binding.v1') !== null,
    )
    if (new URL(page.url()).pathname !== '/player-app') {
      throw new Error(`${name}: bootstrap credential URL was not scrubbed`)
    }
    const manifest = await page.locator('link[rel="manifest"]').getAttribute('href')
    if (manifest !== '/player-manifest.webmanifest') {
      throw new Error(`${name}: Player manifest missing: ${manifest}`)
    }
    const binding = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('sports.player-pwa.binding.v1') ?? '{}'),
    )
    if (
      binding.sessionId !== 'session-browser-sim' ||
      binding.sessionParticipantId !== 'participant-browser-sim' ||
      binding.token !== token
    ) {
      throw new Error(`${name}: wrong stored Player binding`)
    }

    const restoredAccess = page.waitForResponse(
      (response) =>
        response.url() === base + `/api/player-session-access/${token}` &&
        response.status() === 200,
    )
    const restoredSnapshot = page.waitForResponse(
      (response) =>
        response.url() ===
          base + `/api/player-session-access/${token}/snapshot` &&
        response.status() === 200,
    )
    await page.goto(base + '/player-app')
    await Promise.all([restoredAccess, restoredSnapshot])
    await page
      .getByRole('heading', { name: '#17 Browser Sim Player' })
      .waitFor()
    await waitUntil(() => sseClients.size > 0)
    const beforeRealtimeRefresh = snapshotRequestCount
    broadcastSnapshotInvalidated()
    await waitUntil(() => snapshotRequestCount > beforeRealtimeRefresh)
    if (new URL(page.url()).pathname !== '/player-app') {
      throw new Error(`${name}: Player launch left the Player app route`)
    }
    const restoredManifest = await page
      .locator('link[rel="manifest"]')
      .getAttribute('href')
    if (restoredManifest !== '/player-manifest.webmanifest') {
      throw new Error(
        `${name}: restored Player manifest changed: ${restoredManifest}`,
      )
    }
    if ((await page.getByText('Vận hành phiên chơi').count()) !== 0) {
      throw new Error(`${name}: Player launch rendered Host View`)
    }

    const cleanContext = await browser.newContext()
    const cleanPage = await cleanContext.newPage()
    await cleanPage.goto(base + '/player-app')
    await cleanPage.getByRole('heading', { name: 'Cần quét lại QR' }).waitFor()
    if ((await cleanPage.getByText('Vận hành phiên chơi').count()) !== 0) {
      throw new Error(`${name}: recovery route rendered Host View`)
    }
    await cleanContext.close()
    await context.close()
  } finally {
    await browser.close()
  }
}

try {
  await run('chromium', chromium)
  await run('webkit', webkit)
  console.log('PWA browser simulation PASS: chromium + webkit')
} finally {
  await new Promise((resolve) => server.close(resolve))
}
