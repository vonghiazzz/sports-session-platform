import { writeFile } from 'node:fs/promises'
import { performance } from 'node:perf_hooks'
import {
  Metrics,
  assertRemoteFixtureApproval,
  assertSafeLoadTarget,
  fixtureFootprint,
  mapLimit,
  scaledScenario,
  summarizeLatencies,
  withScenarioOverrides,
} from './load-core.mjs'

const baseUrl = assertSafeLoadTarget(
  process.env.LOAD_BASE_URL ?? 'http://127.0.0.1:8080',
  process.env.ALLOW_PRODUCTION_LOAD_TEST === 'true',
)
const scenario = withScenarioOverrides(
  scaledScenario(
    (process.env.LOAD_SCENARIO ?? 'A').toUpperCase(),
    Number(process.env.LOAD_SCALE ?? '1'),
  ),
  {
    sessions: process.env.LOAD_SESSIONS,
    playersPerSession: process.env.LOAD_PLAYERS_PER_SESSION,
    courtsPerSession: process.env.LOAD_COURTS_PER_SESSION,
  },
)
const durationSeconds = Number(process.env.LOAD_DURATION_SECONDS ?? '30')
const pollIntervalMs = Number(process.env.LOAD_POLL_INTERVAL_MS ?? '5000')
const fixtureConcurrency = Number(process.env.LOAD_FIXTURE_CONCURRENCY ?? '20')
const requestTimeoutMs = Number(process.env.LOAD_REQUEST_TIMEOUT_MS ?? '5000')
const outputPath = process.env.LOAD_OUTPUT ?? `load-${scenario.name}-${Date.now()}.json`
const turnCallBurst = process.env.LOAD_TURNCALL_BURST === 'true' || scenario.name === 'C'
const dryRun = process.env.LOAD_DRY_RUN === 'true'
const sseConnectBatch = Number(process.env.LOAD_SSE_CONNECT_BATCH ?? '0')
const sseConnectIntervalMs = Number(process.env.LOAD_SSE_CONNECT_INTERVAL_MS ?? '0')
const footprint = fixtureFootprint(scenario)

if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
  throw new Error('LOAD_DURATION_SECONDS must be > 0')
}
if (!Number.isInteger(sseConnectBatch) || sseConnectBatch < 0) {
  throw new Error('LOAD_SSE_CONNECT_BATCH must be a non-negative integer')
}
if (!Number.isFinite(sseConnectIntervalMs) || sseConnectIntervalMs < 0) {
  throw new Error('LOAD_SSE_CONNECT_INTERVAL_MS must be >= 0')
}
if (sseConnectBatch === 0 && sseConnectIntervalMs !== 0) {
  throw new Error('LOAD_SSE_CONNECT_INTERVAL_MS requires LOAD_SSE_CONNECT_BATCH > 0')
}

if (dryRun) {
  process.stdout.write(JSON.stringify({
    dryRun: true,
    baseUrl,
    scenario,
    footprint,
    remoteFixturesCreated: false,
    note: 'Planning only: no HTTP request or synthetic fixture is created.',
  }, null, 2) + '\n')
  process.exit(0)
}

assertRemoteFixtureApproval(
  baseUrl,
  process.env.LOAD_ALLOW_PERSISTENT_FIXTURES === 'true',
)

async function request(path, options = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), requestTimeoutMs)
  const started = performance.now()
  try {
    const response = await fetch(baseUrl + path, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers ?? {}),
      },
      signal: controller.signal,
    })
    const elapsed = performance.now() - started
    const text = await response.text()
    if (!response.ok) {
      throw new Error(`${options.method ?? 'GET'} ${path} -> ${response.status}: ${text.slice(0, 300)}`)
    }
    return { status: response.status, elapsed, data: text.length ? JSON.parse(text) : null }
  } finally {
    clearTimeout(timer)
  }
}

async function post(path, body) {
  return request(path, { method: 'POST', body: JSON.stringify(body) })
}

async function bootstrapFixture() {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const venue = (await post('/api/venues', {
    name: `LOAD-${scenario.name}-${suffix}`,
    locationText: 'isolated-load-test',
    active: true,
  })).data

  const courts = await mapLimit(
    Array.from({ length: scenario.courtsPerSession }, (_, index) => index),
    fixtureConcurrency,
    async (index) => (await post(`/api/venues/${venue.id}/courts`, {
      name: `Load Court ${index + 1}`,
      sport: 'BADMINTON',
      active: true,
    })).data,
  )

  const totalPlayers = scenario.sessions * scenario.playersPerSession
  const players = await mapLimit(
    Array.from({ length: totalPlayers }, (_, index) => index),
    fixtureConcurrency,
    async (index) => (await post('/api/players', {
      displayName: `Load Player ${suffix}-${index + 1}`,
      sport: 'BADMINTON',
      skillLevel: 'INTERMEDIATE',
    })).data,
  )

  const now = Date.now()
  const sessions = []
  for (let sessionIndex = 0; sessionIndex < scenario.sessions; sessionIndex++) {
    const session = (await post('/api/sessions', {
      venueId: venue.id,
      title: `Load Session ${scenario.name} ${suffix}-${sessionIndex + 1}`,
      sport: 'BADMINTON',
      matchFormat: 'DOUBLES',
      plannedStartAt: new Date(now - 60_000).toISOString(),
      plannedEndAt: new Date(now + 3_600_000).toISOString(),
    })).data

    const sessionCourts = []
    for (const court of courts) {
      sessionCourts.push((await post(`/api/sessions/${session.id}/courts`, {
        courtId: court.id,
      })).data)
    }

    const sliceStart = sessionIndex * scenario.playersPerSession
    const sessionPlayers = players.slice(sliceStart, sliceStart + scenario.playersPerSession)
    const participants = await mapLimit(
      sessionPlayers,
      fixtureConcurrency,
      async (player) => (await post(`/api/sessions/${session.id}/participants`, {
        playerId: player.id,
      })).data,
    )

    await post(`/api/sessions/${session.id}/start`, {})

    await mapLimit(participants, fixtureConcurrency, async (participant) => {
      await post(`/api/sessions/${session.id}/participants/${participant.id}/check-in`, {})
    })

    const accesses = await mapLimit(participants, fixtureConcurrency, async (participant) => (
      await request(`/api/sessions/${session.id}/participants/${participant.id}/personal-access`)
    ).data)

    sessions.push({ session, sessionCourts, participants, accesses })
  }
  return { venue, courts, sessions }
}

async function measuredFetch(metrics, path) {
  const started = performance.now()
  try {
    const response = await fetch(baseUrl + path, { headers: { Accept: 'application/json' } })
    await response.arrayBuffer()
    metrics.request(response.status, performance.now() - started)
  } catch {
    metrics.transportFailure(performance.now() - started)
  }
}

async function runPolling(fixture, metrics) {
  const stopAt = Date.now() + durationSeconds * 1000
  const loops = []
  for (const entry of fixture.sessions) {
    loops.push((async () => {
      while (Date.now() < stopAt) {
        await Promise.all([
          measuredFetch(metrics, `/api/sessions/${entry.session.id}`),
          measuredFetch(metrics, `/api/sessions/${entry.session.id}/participants`),
          measuredFetch(metrics, `/api/sessions/${entry.session.id}/courts`),
          measuredFetch(metrics, `/api/sessions/${entry.session.id}/matches`),
          measuredFetch(metrics, `/api/sessions/${entry.session.id}/match-plans`),
        ])
        await new Promise((resolve) => setTimeout(resolve, pollIntervalMs))
      }
    })())
    for (const access of entry.accesses) {
      loops.push((async () => {
        while (Date.now() < stopAt) {
          await measuredFetch(metrics, `/api/player-session-access/${access.personalAccessToken}/snapshot`)
          await new Promise((resolve) => setTimeout(resolve, pollIntervalMs))
        }
      })())
    }
  }
  await Promise.all(loops)
}

function parseSseChunk(state, chunk, onEvent) {
  state.buffer += chunk
  while (true) {
    const boundary = state.buffer.indexOf('\n\n')
    if (boundary < 0) return
    const block = state.buffer.slice(0, boundary)
    state.buffer = state.buffer.slice(boundary + 2)
    let event = 'message'
    let data = ''
    let id = ''
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('event:')) event = line.slice(6).trim()
      else if (line.startsWith('data:')) data += line.slice(5).trim()
      else if (line.startsWith('id:')) id = line.slice(3).trim()
    }
    onEvent({ event, data, id })
  }
}

async function openSse(path, metrics, controller) {
  const started = performance.now()
  const response = await fetch(baseUrl + path, {
    headers: { Accept: 'text/event-stream', 'Cache-Control': 'no-cache' },
    signal: controller.signal,
  })
  if (!response.ok || !response.body) {
    metrics.request(response.status, performance.now() - started)
    throw new Error(`SSE ${path} -> ${response.status}`)
  }
  metrics.request(response.status, performance.now() - started)
  metrics.sseConnected += 1
  metrics.sseHandshakeLatencies.push(performance.now() - started)
  const decoder = new TextDecoder()
  const state = { buffer: '' }
  try {
    for await (const chunk of response.body) {
      parseSseChunk(state, decoder.decode(chunk, { stream: true }), ({ event, data }) => {
        if (event !== 'snapshot-invalidated' && event !== 'session-invalidated') return
        metrics.sseEvents += 1
        try {
          const payload = JSON.parse(data)
          const occurredAt = Date.parse(payload.occurredAt)
          if (Number.isFinite(occurredAt)) metrics.sseEventLatencies.push(Math.max(0, Date.now() - occurredAt))
        } catch {
          // malformed payloads are already covered by stream/event counts
        }
      })
    }
  } catch (error) {
    if (!controller.signal.aborted) throw error
  }
}

async function runSse(fixture, metrics) {
  const controller = new AbortController()
  const streams = []
  const paths = []
  for (const entry of fixture.sessions) {
    paths.push(`/api/sessions/${entry.session.id}/events`)
    for (const access of entry.accesses) {
      paths.push(`/api/player-session-access/${access.personalAccessToken}/events`)
    }
  }

  const batchSize = sseConnectBatch > 0 ? sseConnectBatch : paths.length
  for (let offset = 0; offset < paths.length; offset += batchSize) {
    const batch = paths.slice(offset, offset + batchSize)
    for (const path of batch) streams.push(openSse(path, metrics, controller))
    if (offset + batchSize < paths.length && sseConnectIntervalMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, sseConnectIntervalMs))
    }
  }

  await new Promise((resolve) => setTimeout(resolve, 1500))
  const stopAt = Date.now() + durationSeconds * 1000
  while (Date.now() < stopAt) {
    await Promise.all(fixture.sessions.map(async (entry, index) => {
      const participant = entry.participants[index % entry.participants.length]
      await post(`/api/sessions/${entry.session.id}/participants/${participant.id}/pause`, {})
      await post(`/api/sessions/${entry.session.id}/participants/${participant.id}/resume`, {})
    }))
    await new Promise((resolve) => setTimeout(resolve, Math.max(1000, pollIntervalMs)))
  }
  controller.abort()
  await Promise.allSettled(streams)
}

async function readOptionalMetric(name) {
  try {
    const response = await fetch(`${baseUrl}/actuator/metrics/${encodeURIComponent(name)}`)
    if (!response.ok) return null
    return await response.json()
  } catch {
    return null
  }
}

function metricValue(payload) {
  const measurement = payload?.measurements?.find((entry) =>
    entry.statistic === 'VALUE' || entry.statistic === 'COUNT'
  )
  return typeof measurement?.value === 'number' ? measurement.value : null
}

function startBackendSampler() {
  const names = [
    'process.cpu.usage',
    'system.cpu.usage',
    'jvm.memory.used',
    'hikaricp.connections.active',
    'hikaricp.connections.pending',
  ]
  const peaks = Object.fromEntries(names.map((name) => [name, null]))
  let stopped = false
  const loop = (async () => {
    while (!stopped) {
      await Promise.all(names.map(async (name) => {
        const value = metricValue(await readOptionalMetric(name))
        if (value !== null) peaks[name] = peaks[name] === null ? value : Math.max(peaks[name], value)
      }))
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }
  })()
  return {
    peaks,
    async stop() {
      stopped = true
      await loop
    },
  }
}

async function createTurnCallBurst(fixture) {
  const ackLatencies = []
  let createdCalls = 0
  let acknowledgedCalls = 0
  for (const entry of fixture.sessions) {
    const matchCount = Math.min(
      entry.sessionCourts.length,
      Math.floor(entry.participants.length / 4),
    )
    for (let matchIndex = 0; matchIndex < matchCount; matchIndex++) {
      const offset = matchIndex * 4
      const selected = entry.participants.slice(offset, offset + 4)
      const plan = (await post(
        `/api/sessions/${entry.session.id}/courts/${entry.sessionCourts[matchIndex].id}/match-plans`,
        {
          participants: selected.map((participant, index) => ({
            sessionParticipantId: participant.id,
            teamSide: index < 2 ? 'A' : 'B',
            teamSlot: index % 2 + 1,
          })),
        },
      )).data
      await post(`/api/match-plans/${plan.id}/start`, {})
    }

    await new Promise((resolve) => setTimeout(resolve, 150))
    const activeCount = matchCount * 4
    await mapLimit(
      entry.accesses.slice(0, activeCount),
      fixtureConcurrency,
      async (access) => {
        const snapshot = (await request(
          `/api/player-session-access/${access.personalAccessToken}/snapshot`,
        )).data
        const call = snapshot.turnCall
        if (!call) return
        createdCalls += 1
        const started = performance.now()
        await post(
          `/api/player-session-access/${access.personalAccessToken}/turn-calls/${call.id}/ack`,
          {},
        )
        ackLatencies.push(performance.now() - started)
        acknowledgedCalls += 1
      },
    )
  }
  return { createdCalls, acknowledgedCalls, ackLatencies }
}

const startedAt = new Date().toISOString()
console.log(`P0.5 load test ${scenario.name}:`, scenario)
console.log(`target=${baseUrl} duration=${durationSeconds}s output=${outputPath}`)
const fixtureStarted = performance.now()
const fixture = await bootstrapFixture()
const fixtureSeconds = (performance.now() - fixtureStarted) / 1000
console.log(`fixture ready: ${fixture.sessions.length} sessions, ${scenario.sessions * scenario.playersPerSession} players in ${fixtureSeconds.toFixed(1)}s`)

const turnCall = turnCallBurst
  ? await createTurnCallBurst(fixture)
  : { createdCalls: 0, acknowledgedCalls: 0, ackLatencies: [] }
const sampler = startBackendSampler()
const metrics = new Metrics()
const loadStarted = performance.now()
if (scenario.mode === 'sse') await runSse(fixture, metrics)
else await runPolling(fixture, metrics)
const actualDurationSeconds = (performance.now() - loadStarted) / 1000
await sampler.stop()

const report = {
  schemaVersion: 1,
  startedAt,
  finishedAt: new Date().toISOString(),
  baseUrl,
  scenario,
  fixtureSeconds,
  durationSeconds: actualDurationSeconds,
  metrics: metrics.report(actualDurationSeconds),
  backendMetrics: {
    peaks: sampler.peaks,
    hikariActive: await readOptionalMetric('hikaricp.connections.active'),
    hikariPending: await readOptionalMetric('hikaricp.connections.pending'),
    hikariMax: await readOptionalMetric('hikaricp.connections.max'),
    httpRequests: await readOptionalMetric('http.server.requests'),
    jvmMemoryMax: await readOptionalMetric('jvm.memory.max'),
    gcPause: await readOptionalMetric('jvm.gc.pause'),
  },
  turnCall: {
    createdCalls: turnCall.createdCalls,
    acknowledgedCalls: turnCall.acknowledgedCalls,
    ackLatency: summarizeLatencies(turnCall.ackLatencies),
  },
  notes: [
    'Synthetic fixture is created through public APIs on the configured non-production target.',
    'Remote targets require explicit LOAD_ALLOW_PERSISTENT_FIXTURES=true because this harness has no cleanup path.',
    'Web Push delivery latency is not generated by this harness because it requires external Push service credentials.',
    'Scenario C (or LOAD_TURNCALL_BURST=true) starts synthetic matches and measures TurnCall acknowledgement API latency.',
    'Scenario D measures real SSE handshakes and invalidation delivery using participant pause/resume mutations.',
    `SSE connect pacing: batch=${sseConnectBatch || 'all'} intervalMs=${sseConnectIntervalMs}.`,
  ],
}
await writeFile(outputPath, JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify(report.metrics, null, 2))
console.log(`wrote ${outputPath}`)
