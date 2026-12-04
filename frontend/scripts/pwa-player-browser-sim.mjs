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

// The PLAYING case has a single server-owned state, independent of page routing
// and service worker control. Legacy PWA/Host/Finance fixtures are unchanged.
let playingFixture = null

async function servePlayingFixture(fixture, req, res, path) {
  if (!path.startsWith('/api/')) return false
  const sessionPath = '/api/sessions/' + layoutSessionId
  if (req.method === 'GET') {
    let data
    if (path === '/api/players') data = fixture.players
    else if (path === '/api/venues/venue-layout/courts') data = fixture.courts
    else if (path === sessionPath + '/courts') data = fixture.sessionCourts
    else if (path === sessionPath + '/participants') { fixture.participantReads++; data = fixture.participants }
    else if (path === sessionPath + '/matches') { fixture.matchReads++; data = fixture.matches }
    else return false
    res.setHeader('Cache-Control', 'no-store')
    sendJson(res, 200, data)
    return true
  }

  let body
  try {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    fixture.writes.push({ path, body: null })
    sendJson(res, 400, { message: 'invalid fixture write body' })
    return true
  }
  fixture.writes.push({ path, body })
  const match = /^\/api\/matches\/(playing-match-\d+)\/participants\/(playing-participant-\d+)\/replace$/.exec(path)
  if (req.method !== 'POST' || !match) {
    sendJson(res, 400, { message: 'unexpected fixture write' })
    return true
  }
  if (fixture.failNext) {
    fixture.failNext = false
    sendJson(res, 409, { message: 'stale candidate' })
    return true
  }
  await fixture.held
  // Closing a failed case releases a held request without modifying its state
  // or the next case. A request retains its own fixture reference.
  if (fixture.closed || fixture !== playingFixture || res.destroyed) {
    if (!res.destroyed) sendJson(res, 409, { message: 'fixture closed' })
    return true
  }
  const nextId = body?.replacementSessionParticipantId
  fixture.matches = fixture.matches.map(item => item.id !== match[1] ? item : { ...item, participants: item.participants.map(assignment =>
    assignment.sessionParticipantId === match[2] ? { ...assignment, sessionParticipantId: nextId } : assignment) })
  fixture.participants = fixture.participants.map(item => item.id === match[2] ? { ...item, status: 'WAITING', waitingSince: layoutTime }
    : item.id === nextId ? { ...item, status: 'PLAYING', waitingSince: null } : item)
  sendJson(res, 200, fixture.matches.find(item => item.id === match[1]))
  return true
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1')
  const fixture = playingFixture
  if (fixture && await servePlayingFixture(fixture, req, res, url.pathname)) return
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

// Optional evidence only; never replace the original assertion error.
async function captureBrowserFailure(browser, label) {
  const directory = process.env.PWA_BROWSER_EVIDENCE_DIR
  if (!directory) return
  let index = 0
  for (const context of browser.contexts()) {
    for (const page of context.pages()) {
      try {
        await page.screenshot({ path: join(directory, label + '-' + (++index) + '.png') })
      } catch (error) { console.warn('failure screenshot unavailable:', error.message) }
    }
  }
}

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
  } catch (error) {
    await captureBrowserFailure(browser, name + '-pwa')
    throw error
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
            if (parseFloat(style.borderRadius) < 6 || element.getBoundingClientRect().height < 38) result.push('unstyled finance control')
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
      } catch (error) {
        await captureBrowserFailure(browser, name + '-host-' + width)
        throw error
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

// Inserted into the existing isolated fixture server/browser harness.
async function runPlayingLayout(name, browserType) {
  const browser = await browserType.launch({ headless: true })
  try {
    for (const width of [320, 390, 768, 1024, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 800 } })
      try {
        const page = await context.newPage()
        const players = Array.from({ length: 20 }, (_, i) => ({
          ...layoutPlayers[0], id: `playing-player-${i}`, playerCode: `P${String(i + 100).padStart(6, '0')}`,
          displayName: i < 16 ? `Nguyễn Hoàng Minh Anh ${i + 1} TênDàiKhôngKhoảngTrắng` : ['Đức', 'Dung', 'An', 'an'][i - 16],
        }))
        const participants = players.map((player, i) => ({ ...layoutParticipants[0],
          id: `playing-participant-${i}`, playerId: player.id, participantCode: i + 1,
          status: i < 16 ? 'PLAYING' : 'WAITING', waitingSince: i < 16 ? null : layoutTime,
        }))
        const courts = Array.from({ length: 4 }, (_, i) => ({ id: `physical-${i}`, venueId: 'venue-layout',
          name: `Sân ${i + 1}`, sport: 'BADMINTON', active: true, createdAt: layoutTime, updatedAt: layoutTime }))
        const sessionCourts = courts.map((court, i) => ({ id: `playing-court-${i}`, sessionId: layoutSessionId,
          courtId: court.id, status: 'PLAYING', addedAt: layoutTime, version: 0, createdAt: layoutTime, updatedAt: layoutTime }))
        const matches = sessionCourts.map((court, i) => ({ id: `playing-match-${i}`, sessionId: layoutSessionId,
          sessionCourtId: court.id, status: 'PLAYING', source: 'MANUAL', winnerTeam: null, teamAScore: null,
          teamBScore: null, resultVersion: 0, participants: Array.from({ length: 4 }, (_, j) => ({
            sessionParticipantId: participants[i * 4 + j].id, teamSide: j < 2 ? 'A' : 'B', teamSlot: j % 2 + 1,
          })), createdAt: layoutTime, startedAt: layoutTime, completedAt: null, cancelledAt: null, updatedAt: layoutTime, version: 0 }))
        const writes = []
        let releasePost
        const held = new Promise(resolve => { releasePost = resolve })
        const fixture = {
          players, participants, courts, sessionCourts, matches, writes, held, releasePost,
          failNext: false, participantReads: 0, matchReads: 0, closed: false,
        }
        if (playingFixture !== null) throw new Error('PLAYING fixture leaked from previous case')
        playingFixture = fixture
        await page.goto(base + '/sessions/' + layoutSessionId)
        const panels = page.locator('.court-card .host-turn-calls')
        await panels.nth(3).waitFor()
        if (await panels.count() !== 4) throw new Error(`${name} ${width}: expected four PLAYING panels`)
        const layoutErrors = await page.evaluate(() => {
          const errors = []
          const cards = [...document.querySelectorAll('.court-card')]
          for (const card of cards) {
            const panel = card.querySelector('.host-turn-calls')
            if (!panel || panel.querySelectorAll('select').length !== 4) { errors.push('missing four players'); continue }
            const cardBounds = card.getBoundingClientRect()
            for (const element of card.querySelectorAll('.host-turn-calls, .host-turn-calls li, .turn-call-player, .turn-call-replacement, .court-match button, .court-match select, .court-match input')) {
              if (!element.getClientRects().length) continue
              const bounds = element.getBoundingClientRect()
              if (bounds.left < cardBounds.left - 1 || bounds.right > cardBounds.right + 1) errors.push('outside court card: ' + element.className)
              if (element.matches('.turn-call-replacement select') && bounds.height < 44) errors.push('undersized replacement control')
            }
            if (panel.scrollWidth > panel.clientWidth + 1) errors.push('replacement panel overflow')
            if (card.scrollWidth > card.clientWidth + 1) errors.push('court card overflow')
            for (const other of cards.filter(item => item !== card)) {
              const a = panel.getBoundingClientRect(), b = other.getBoundingClientRect()
              if (Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1) errors.push('overlap neighboring court')
            }
          }
          if (document.documentElement.scrollWidth > innerWidth + 1) errors.push('page horizontal overflow')
          return errors
        })
        if (layoutErrors.length) throw new Error(`${name} ${width}: ${layoutErrors.join('; ')}`)
        const first = panels.first().locator('select').first()
        const options = await first.locator('option').evaluateAll(items => items.map(option => option.value))
        if (JSON.stringify(options) !== JSON.stringify(['', 'playing-participant-18', 'playing-participant-19', 'playing-participant-17', 'playing-participant-16'])) throw new Error('Vietnamese replacement option order')
        await first.selectOption('playing-participant-16')
        const dialog = page.getByRole('dialog', { name: 'Xác nhận đổi người' })
        await dialog.waitFor()
        const dialogErrors = await dialog.evaluate(element => {
          const bounds = element.getBoundingClientRect(), errors = []
          if (!element.matches(':modal')) errors.push('not native modal')
          if (bounds.left < 0 || bounds.right > innerWidth || bounds.top < 0 || bounds.bottom > innerHeight) errors.push('dialog outside viewport')
          if (element.scrollWidth > element.clientWidth + 1) errors.push('dialog horizontal overflow')
          for (const button of element.querySelectorAll('button')) if (button.getBoundingClientRect().height < 44) errors.push('dialog undersized action')
          return errors
        })
        if (dialogErrors.length || writes.length) throw new Error(`${name} ${width}: ${dialogErrors.join('; ')} selection wrote API`)
        await dialog.getByRole('button', { name: 'Hủy', exact: true }).click()
        await dialog.waitFor({ state: 'hidden' })
        if (await first.inputValue() !== '' || writes.length) throw new Error('cancel did not reset / unexpected write')
        const beforeReads = [fixture.participantReads, fixture.matchReads]
        await first.selectOption('playing-participant-16')
        const confirm = dialog.getByRole('button', { name: 'Xác nhận đổi', exact: true })
        await confirm.click()
        await waitUntil(() => writes.length === 1)
        if (!(await confirm.isDisabled())) throw new Error('pending confirm is enabled')
        await confirm.evaluate(button => button.click())
        if (writes.length !== 1) throw new Error('double submit')
        releasePost()
        await dialog.waitFor({ state: 'hidden' })
        await panels.first().getByText('A1 Đức', { exact: true }).waitFor()
        if (fixture.participantReads <= beforeReads[0] || fixture.matchReads <= beforeReads[1]) throw new Error('authoritative refetch absent')
        if (writes[0].path !== '/api/matches/playing-match-0/participants/playing-participant-0/replace' || writes[0].body.replacementSessionParticipantId !== 'playing-participant-16') throw new Error('wrong replacement IDs')
        fixture.failNext = true
        await first.selectOption('playing-participant-17')
        await confirm.click()
        await panels.first().getByRole('alert').filter({ hasText: 'Không thể đổi người' }).waitFor()
        if (writes.length !== 2 || await first.inputValue() !== '') throw new Error('failure retry / reset')
        fixture.participants = fixture.participants.map(item => item.status === 'WAITING' ? { ...item, status: 'PAUSED', waitingSince: null, pausedAt: layoutTime } : item)
        if (fixture.players.length !== 20 || fixture.participants.length !== 20 || fixture.courts.length !== 4 || fixture.sessionCourts.length !== 4 || fixture.matches.length !== 4 || fixture.participants.filter(p => p.status === 'PLAYING').length !== 16 || fixture.participants.filter(p => p.status === 'PAUSED').length !== 4) throw new Error('invalid authoritative fixture state before reload')
        await page.reload()
        await panels.nth(3).waitFor()
        if (await panels.count() !== 4) throw new Error('expected four PLAYING panels after reload')
        if (await page.locator('.host-turn-calls select:disabled').count() !== 16) throw new Error('no candidates must disable all 16 selects')
        if (writes.length !== 2) throw new Error('unexpected fixture writes')
        console.log(`${name} PLAYING four-court layout/replacement PASS: ${width}px`)
      } catch (error) {
        await captureBrowserFailure(browser, name + '-playing-' + width)
        throw error
      } finally {
        if (playingFixture) {
          playingFixture.closed = true
          playingFixture.releasePost()
        }
        try { await context.close() } finally { playingFixture = null }
      }
    }
  } finally { await browser.close() }
}

try {
  await runPlayingLayout('chromium', chromium)
  await runPlayingLayout('webkit', webkit)
  await run('chromium', chromium)
  await run('webkit', webkit)
  await runHostLayout('chromium', chromium)
  await runHostLayout('webkit', webkit)
  console.log('PWA browser simulation PASS: chromium + webkit')
} finally {
  await new Promise((resolve) => server.close(resolve))
}
