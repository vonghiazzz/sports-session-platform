export const SCENARIOS = Object.freeze({
  A: Object.freeze({ sessions: 1, playersPerSession: 50, courtsPerSession: 4, mode: 'poll' }),
  B: Object.freeze({ sessions: 20, playersPerSession: 50, courtsPerSession: 4, mode: 'poll' }),
  C: Object.freeze({ sessions: 50, playersPerSession: 100, courtsPerSession: 8, mode: 'poll' }),
  D: Object.freeze({ sessions: 20, playersPerSession: 50, courtsPerSession: 4, mode: 'sse' }),
})

const PRODUCTION_HOSTS = new Set([
  'sports-session-platform-api.onrender.com',
  'sports-session-platform-web.vercel.app',
])

const LOCAL_LOAD_HOSTS = new Set(['localhost', '127.0.0.1', '::1'])

export function assertSafeLoadTarget(baseUrl, allowProduction = false) {
  const url = new URL(baseUrl)
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error(`Unsupported LOAD_BASE_URL protocol: ${url.protocol}`)
  }
  if (!allowProduction && PRODUCTION_HOSTS.has(url.hostname)) {
    throw new Error(
      `Refusing to load-test production host ${url.hostname}; set ALLOW_PRODUCTION_LOAD_TEST=true only for an explicitly approved production test.`,
    )
  }
  return url.origin
}

export function assertRemoteFixtureApproval(baseUrl, allowPersistentFixtures = false) {
  const url = new URL(baseUrl)
  if (LOCAL_LOAD_HOSTS.has(url.hostname)) return url.origin
  if (!allowPersistentFixtures) {
    throw new Error(
      `Refusing remote load target ${url.hostname}: this harness creates persistent synthetic fixtures and has no cleanup path. Use an ephemeral/resettable isolated database, or set LOAD_ALLOW_PERSISTENT_FIXTURES=true only after explicitly accepting fixture retention.`,
    )
  }
  return url.origin
}

function positiveInteger(name, value) {
  const number = Number(value)
  if (!Number.isInteger(number) || number < 1) {
    throw new Error(`${name} must be a positive integer`)
  }
  return number
}

export function withScenarioOverrides(
  scenario,
  { sessions = null, playersPerSession = null, courtsPerSession = null } = {},
) {
  return {
    ...scenario,
    sessions: sessions === null || sessions === undefined
      ? scenario.sessions
      : positiveInteger('LOAD_SESSIONS', sessions),
    playersPerSession: playersPerSession === null || playersPerSession === undefined
      ? scenario.playersPerSession
      : positiveInteger('LOAD_PLAYERS_PER_SESSION', playersPerSession),
    courtsPerSession: courtsPerSession === null || courtsPerSession === undefined
      ? scenario.courtsPerSession
      : positiveInteger('LOAD_COURTS_PER_SESSION', courtsPerSession),
  }
}

export function fixtureFootprint(scenario) {
  const players = scenario.sessions * scenario.playersPerSession
  return {
    venues: 1,
    courts: scenario.courtsPerSession,
    sessions: scenario.sessions,
    players,
    participants: players,
    personalAccessReads: players,
  }
}

export function scaledScenario(name, scale = 1) {
  const base = SCENARIOS[name]
  if (!base) throw new Error(`Unknown scenario ${name}`)
  if (!Number.isFinite(scale) || scale <= 0) throw new Error('LOAD_SCALE must be > 0')
  const scaleCount = (value) => Math.max(1, Math.round(value * scale))
  return {
    name,
    sessions: scaleCount(base.sessions),
    playersPerSession: scaleCount(base.playersPerSession),
    courtsPerSession: scaleCount(base.courtsPerSession),
    mode: base.mode,
  }
}

export function percentile(values, quantile) {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const rank = Math.ceil(quantile * sorted.length) - 1
  return sorted[Math.max(0, Math.min(sorted.length - 1, rank))]
}

export function summarizeLatencies(values) {
  return {
    count: values.length,
    p50Ms: percentile(values, 0.50),
    p95Ms: percentile(values, 0.95),
    p99Ms: percentile(values, 0.99),
    maxMs: values.length === 0 ? null : Math.max(...values),
  }
}

export async function mapLimit(items, limit, mapper) {
  if (!Number.isInteger(limit) || limit < 1) throw new Error('limit must be >= 1')
  const results = new Array(items.length)
  let cursor = 0
  async function worker() {
    while (true) {
      const index = cursor++
      if (index >= items.length) return
      results[index] = await mapper(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

export class Metrics {
  constructor() {
    this.requests = 0
    this.failures = 0
    this.latencies = []
    this.byStatus = new Map()
    this.sseConnected = 0
    this.sseEvents = 0
    this.sseHandshakeLatencies = []
    this.sseEventLatencies = []
  }

  request(status, latencyMs) {
    this.requests += 1
    this.latencies.push(latencyMs)
    this.byStatus.set(status, (this.byStatus.get(status) ?? 0) + 1)
    if (status < 200 || status >= 400) this.failures += 1
  }

  transportFailure(latencyMs) {
    this.requests += 1
    this.failures += 1
    this.latencies.push(latencyMs)
    this.byStatus.set('transport', (this.byStatus.get('transport') ?? 0) + 1)
  }

  report(durationSeconds) {
    return {
      requests: this.requests,
      failures: this.failures,
      errorRate: this.requests === 0 ? 0 : this.failures / this.requests,
      requestsPerSecond: durationSeconds <= 0 ? 0 : this.requests / durationSeconds,
      latency: summarizeLatencies(this.latencies),
      statusCounts: Object.fromEntries(this.byStatus),
      sse: {
        connected: this.sseConnected,
        events: this.sseEvents,
        handshakeLatency: summarizeLatencies(this.sseHandshakeLatencies),
        eventLatency: summarizeLatencies(this.sseEventLatencies),
      },
    }
  }
}
