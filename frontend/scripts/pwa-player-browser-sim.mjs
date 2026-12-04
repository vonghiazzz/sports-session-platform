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


const layoutSessionId = 'session-layout'
const layoutTime = '2026-12-02T08:00:00Z'
const layoutSession = {
  id: layoutSessionId, venueId: 'venue-layout', title: 'Host Layout Fixture',
  sport: 'BADMINTON', matchFormat: 'DOUBLES', status: 'IN_PROGRESS',
  plannedStartAt: layoutTime, plannedEndAt: '2026-12-02T12:00:00Z',
  startedAt: layoutTime, completedAt: null, cancelledAt: null,
  version: 1, createdAt: layoutTime, updatedAt: layoutTime,
}
const layoutPlayers = ['Người chơi có tên dài để kiểm tra bố cục', 'Bình'].map((displayName, i) => ({
  id: 'layout-player-' + i, displayName, playerCode: 'P00000' + i,
  sportProfiles: [], phoneLast4: null, createdAt: layoutTime, updatedAt: layoutTime,
}))
const layoutParticipants = layoutPlayers.map((player, i) => ({
  id: 'layout-participant-' + i, sessionId: layoutSessionId, playerId: player.id,
  participantCode: i + 1, buddyPairId: null, status: 'WAITING',
  joinedAt: layoutTime, checkedInAt: layoutTime, waitingSince: layoutTime,
  pausedAt: null, totalPausedSeconds: 0, leftAt: null,
  version: 0, createdAt: layoutTime, updatedAt: layoutTime,
}))
const layoutFinance = {
  sessionId: layoutSessionId, maleCount: 1, maleFeePerPerson: 80000, maleRevenue: 80000,
  femaleCount: 1, femaleFeePerPerson: 60000, femaleRevenue: 60000,
  participantRevenue: 140000, courtCount: 1, courtHours: 2, courtHourlyRate: 90000,
  courtCost: 180000, shuttleItems: [], shuttleCost: 0, totalExpense: 180000, netAmount: -40000,
  participantPayments: layoutParticipants.map((p, i) => ({
    sessionParticipantId: p.id, participantCode: p.participantCode,
    displayName: layoutPlayers[i].displayName, amountOwed: i ? 60000 : 80000,
    amountPaid: 0, status: 'UNPAID',
  })),
  totalOwed: 140000, totalPaid: 0, outstandingAmount: 140000,
  inventoryTrackingSupported: true, closed: false, closedAt: null,
  createdAt: layoutTime, updatedAt: layoutTime,
}
const layoutApi = new Map([
  ['/api/sessions/' + layoutSessionId, layoutSession],
  ['/api/sessions/' + layoutSessionId + '/participants', layoutParticipants],
  ['/api/players', layoutPlayers],
  ['/api/venues', [{ id: 'venue-layout', name: 'Sân thử nghiệm', locationText: 'Test', active: true, createdAt: layoutTime, updatedAt: layoutTime }]],
  ['/api/sessions', []],
  ['/api/venues/venue-layout', { id: 'venue-layout', name: 'Sân thử nghiệm', locationText: 'Test', active: true, createdAt: layoutTime, updatedAt: layoutTime }],
  ['/api/venues/venue-layout/courts', []],
  ...['courts', 'matches', 'match-plans', 'turn-calls'].map(name => ['/api/sessions/' + layoutSessionId + '/' + name, []]),
  ['/api/sessions/' + layoutSessionId + '/finance', layoutFinance],
  ['/api/shuttle-presets', [{ id: 'preset-layout', name: 'Mẫu cầu kiểm thử', defaultTubePrice: 270000, defaultPiecesPerTube: 12, active: true, createdAt: layoutTime, updatedAt: layoutTime }]],
])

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
  if (layoutApi.has(url.pathname) && req.method === 'GET') {
    sendJson(res, 200, layoutApi.get(url.pathname))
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
  if (url.pathname === '/' || url.pathname === '/sessions/new' || url.pathname.startsWith('/sessions/drafts/') || url.pathname === '/sessions/' + layoutSessionId || url.pathname === '/sessions/' + layoutSessionId + '/check-in') {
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

async function runHostLayout(name, browserType) {
  const browser = await browserType.launch({ headless: true })
  try {
    for (const width of [320, 390, 768, 1024, 1440]) {
      // Fresh context: a direct check-in route must not rely on a previous
      // Live Session navigation to load its controls.
      const context = await browser.newContext({ viewport: { width, height: 800 } })
      const page = await context.newPage()
      try {
        await page.goto(base + '/sessions/' + layoutSessionId + '/check-in')
        await page.getByRole('heading', { name: 'Bàn điểm danh' }).waitFor()
        await page.locator('.check-in-participant-row').first().waitFor()
        const checkInProblems = await page.evaluate(() => {
          const problems = []
          for (const element of document.querySelectorAll('.check-in-desk button, .check-in-desk input[type="search"]')) {
            const style = getComputedStyle(element)
            if (parseFloat(style.borderRadius) < 6 || element.getBoundingClientRect().height < 38) {
              problems.push('unstyled check-in control: ' + element.textContent)
            }
          }
          if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('check-in horizontal overflow')
          return problems
        })
        if (checkInProblems.length) throw new Error(name + ' ' + width + ': ' + checkInProblems.join('; '))

        await page.goto(base + '/sessions/' + layoutSessionId)
        await page.getByRole('button', { name: 'Tài chính buổi chơi', exact: true }).click()
        const finance = page.getByRole('dialog', { name: 'Tài chính buổi chơi' })
        await finance.locator('.finance-payment-row').first().waitFor()
        await finance.getByRole('button', { name: 'Thu gọn Phải thu / đã thu' }).click()
        if (await finance.locator('.finance-payment-row').first().isVisible()) throw new Error(name + ' collapsed rows remain visible')
        await finance.getByRole('button', { name: 'Mở rộng Phải thu / đã thu' }).click()
        await finance.locator('.finance-payment-row').first().waitFor()
        const scroll = await finance.locator('.finance-payment-list').evaluate(el => ({
          overflow: getComputedStyle(el).overflowY, maxHeight: getComputedStyle(el).maxHeight,
        }))
        if (scroll.overflow !== 'auto' || scroll.maxHeight === 'none') throw new Error(name + ' settlement scroll is unbounded')
        await finance.getByRole('button', { name: 'Mẫu cầu', exact: true }).click()
        await finance.getByRole('option', { name: /Mẫu cầu kiểm thử/ }).waitFor({ state: 'attached' })
        await finance.getByRole('button', { name: '+ Thêm loại cầu', exact: true }).click()
        await finance.getByLabel('Tính từ tồn đầu/cuối').check()
        const problems = await finance.evaluate(dialog => {
          const result = []
          const rows = dialog.querySelectorAll('.finance-payment-row, .finance-preset-create, .finance-shuttle-row')
          const body = dialog.querySelector('.session-finance-body')
          if (!body || body.scrollWidth > body.clientWidth + 1) result.push('finance horizontal overflow')
          for (const row of rows) {
            const bounds = row.getBoundingClientRect()
            const children = [...row.children].map(el => ({ el, rect: el.getBoundingClientRect() }))
            for (let i = 0; i < children.length; i++) {
              const { el, rect } = children[i]
              if (rect.left < bounds.left - 1 || rect.right > bounds.right + 1) result.push('outside row: ' + el.textContent)
              for (const other of children.slice(i + 1)) {
                if (Math.min(rect.right, other.rect.right) - Math.max(rect.left, other.rect.left) > 1 &&
                    Math.min(rect.bottom, other.rect.bottom) - Math.max(rect.top, other.rect.top) > 1) {
                  result.push('overlapping row controls')
                }
              }
            }
          }
          for (const element of dialog.querySelectorAll('input:not([type=checkbox]), select, button')) {
            const style = getComputedStyle(element)
            if (parseFloat(style.borderRadius) < 6 || element.getBoundingClientRect().height < 38) {
              const rect = element.getBoundingClientRect()
              result.push('unstyled finance control: ' + JSON.stringify({
                tag: element.tagName, type: element.getAttribute('type'),
                label: element.getAttribute('aria-label') || element.closest('label')?.textContent || element.textContent,
                className: element.className, radius: style.borderRadius,
                minHeight: style.minHeight, height: rect.height, width: rect.width,
                display: style.display, visibility: style.visibility,
                appearance: style.appearance, boxSizing: style.boxSizing,
                fontSize: style.fontSize, rootFontSize: getComputedStyle(document.documentElement).fontSize,
                viewport: [innerWidth, innerHeight], devicePixelRatio,
                stylesheets: [...document.styleSheets].map(sheet => sheet.href || 'inline'),
              }))
            }
          }
          const header = dialog.querySelector('.session-finance-header')
          if (body && header && body.getBoundingClientRect().top < header.getBoundingClientRect().bottom - 1) result.push('header overlaps scroll body')
          return result
        })
        if (problems.length) throw new Error(name + ' ' + width + ': ' + problems.join('; '))

        const writes = []
        page.on('request', request => {
          if (request.url().includes('/api/') && request.method() !== 'GET') writes.push(request.method() + ' ' + request.url())
        })
        await page.goto(base + '/sessions/new')
        await page.getByLabel('Tiêu đề phiên').fill('Phiên nháp kiểm thử ' + width)
        await page.getByRole('button', { name: '+ Tạo địa điểm mới' }).click()
        await page.getByLabel('Tên địa điểm').fill('Địa điểm nháp')
        await page.getByRole('button', { name: 'Thêm địa điểm vào nháp' }).click()
        await page.getByRole('button', { name: '+ Thêm sân' }).click()
        await page.getByLabel('Tên sân').fill('Sân nháp')
        await page.getByRole('button', { name: 'Thêm sân vào nháp' }).click()
        await page.getByRole('button', { name: '+ Tạo người chơi mới' }).click()
        await page.getByLabel('Tên hiển thị').fill('Người nháp')
        await page.getByLabel('Trình độ').selectOption('WEAK')
        await page.getByRole('button', { name: 'Thêm người chơi vào nháp' }).click()
        await page.getByRole('button', { name: 'Thu gọn Người chơi' }).click()
        if (!(await page.getByText('Đã chọn 1 người chơi.', { exact: true }).isVisible())) throw new Error(name + ' hidden collapsed draft summary')
        await page.reload()
        await page.getByRole('checkbox', { name: /Nháp · Người nháp/ }).waitFor()
        if (!(await page.getByRole('checkbox', { name: /Nháp · Người nháp/ }).isChecked())) throw new Error(name + ' draft player not restored')
        if (!(await page.getByRole('checkbox', { name: 'Sân nháp (Nháp)' }).isChecked())) throw new Error(name + ' draft court not restored')
        const draftProblems = await page.evaluate(() => {
          const errors = []
          for (const el of document.querySelectorAll('.session-setup .draft-action')) {
            if (!el.getClientRects().length) continue
            if (parseFloat(getComputedStyle(el).borderRadius) < 6 || el.getBoundingClientRect().height < 40) errors.push('unstyled draft action: ' + el.textContent)
          }
          if (document.documentElement.scrollWidth > innerWidth + 1) errors.push('draft horizontal overflow')
          return errors
        })
        if (draftProblems.length) throw new Error(name + ' ' + width + ': ' + draftProblems.join('; '))
        await page.getByRole('link', { name: 'Lưu và thoát' }).click()
        await page.getByRole('heading', { name: 'Phiên nháp trên thiết bị này' }).waitFor()
        const card = page.locator('.draft-list-card').filter({ hasText: 'Phiên nháp kiểm thử ' + width })
        await card.getByRole('link', { name: 'Mở bản nháp' }).waitFor()
        const homeProblems = await page.evaluate(() => {
          const errors = []
          for (const el of document.querySelectorAll('.draft-list .draft-action')) {
            if (parseFloat(getComputedStyle(el).borderRadius) < 6 || el.getBoundingClientRect().height < 40) errors.push('unstyled home draft action')
          }
          if (document.documentElement.scrollWidth > innerWidth + 1) errors.push('draft home horizontal overflow')
          return errors
        })
        if (homeProblems.length || writes.length) throw new Error(name + ' ' + width + ': ' + [...homeProblems, ...writes].join('; '))
        await card.getByRole('link', { name: 'Mở bản nháp' }).click()
        await page.getByRole('checkbox', { name: /Nháp · Người nháp/ }).waitFor()
      } finally {
        await context.close()
      }
    }
    console.log(name + ' Host layout PASS: 320/390/768/1024/1440px')
    console.log(name + ' Draft workspace layout/reload/no-write PASS: 320/390/768/1024/1440px')
  } finally {
    await browser.close()
  }
}

try {
  await run('chromium', chromium)
  await run('webkit', webkit)
  await runHostLayout('chromium', chromium)
  await runHostLayout('webkit', webkit)
  console.log('PWA browser simulation PASS: chromium + webkit')
} finally {
  await new Promise((resolve) => server.close(resolve))
}
