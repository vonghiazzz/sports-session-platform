import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assertRemoteFixtureApproval,
  assertSafeLoadTarget,
  fixtureFootprint,
  Metrics,
  mapLimit,
  percentile,
  scaledScenario,
  summarizeLatencies,
  withScenarioOverrides,
} from './load-core.mjs'

test('production targets are blocked unless explicitly allowed', () => {
  assert.throws(
    () => assertSafeLoadTarget('https://sports-session-platform-api.onrender.com'),
    /Refusing to load-test production/,
  )
  assert.equal(
    assertSafeLoadTarget('https://sports-session-platform-api.onrender.com', true),
    'https://sports-session-platform-api.onrender.com',
  )
  assert.equal(assertSafeLoadTarget('http://127.0.0.1:8080'), 'http://127.0.0.1:8080')
})

test('remote fixture creation requires explicit retention approval', () => {
  assert.equal(
    assertRemoteFixtureApproval('http://127.0.0.1:8080'),
    'http://127.0.0.1:8080',
  )
  assert.throws(
    () => assertRemoteFixtureApproval('https://sports-session-platform-api-staging.onrender.com'),
    /persistent synthetic fixtures and has no cleanup path/,
  )
  assert.equal(
    assertRemoteFixtureApproval(
      'https://sports-session-platform-api-staging.onrender.com',
      true,
    ),
    'https://sports-session-platform-api-staging.onrender.com',
  )
})

test('scenario scaling keeps at least one actor', () => {
  assert.deepEqual(scaledScenario('A', 0.1), {
    name: 'A', sessions: 1, playersPerSession: 5, courtsPerSession: 1, mode: 'poll',
  })
  assert.equal(scaledScenario('D', 0.1).mode, 'sse')
})

test('explicit overrides support exact ramp sizes and report fixture footprint', () => {
  const scenario = withScenarioOverrides(scaledScenario('C'), {
    sessions: 100,
    playersPerSession: 100,
    courtsPerSession: 8,
  })
  assert.deepEqual(fixtureFootprint(scenario), {
    venues: 1,
    courts: 8,
    sessions: 100,
    players: 10000,
    participants: 10000,
    personalAccessReads: 10000,
  })
  assert.throws(
    () => withScenarioOverrides(scenario, { sessions: 0 }),
    /LOAD_SESSIONS must be a positive integer/,
  )
})

test('SSE pacing arguments fail closed when interval is configured without a batch', () => {
  const script = fileURLToPath(new URL('./session-load.mjs', import.meta.url))
  const result = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: {
      ...process.env,
      LOAD_DRY_RUN: 'true',
      LOAD_SSE_CONNECT_BATCH: '0',
      LOAD_SSE_CONNECT_INTERVAL_MS: '100',
    },
  })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /requires LOAD_SSE_CONNECT_BATCH > 0/)
})

test('dry-run prints a remote 10k plan without creating fixtures or requiring retention approval', () => {
  const script = fileURLToPath(new URL('./session-load.mjs', import.meta.url))
  const result = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: {
      ...process.env,
      LOAD_BASE_URL: 'https://sports-session-platform-api-staging.onrender.com',
      LOAD_SCENARIO: 'C',
      LOAD_SESSIONS: '100',
      LOAD_PLAYERS_PER_SESSION: '100',
      LOAD_COURTS_PER_SESSION: '8',
      LOAD_DRY_RUN: 'true',
    },
  })
  assert.equal(result.status, 0, result.stderr)
  const plan = JSON.parse(result.stdout)
  assert.equal(plan.dryRun, true)
  assert.equal(plan.scenario.sessions, 100)
  assert.equal(plan.footprint.players, 10000)
  assert.equal(plan.remoteFixturesCreated, false)
})

test('percentiles use nearest-rank semantics', () => {
  const values = Array.from({ length: 100 }, (_, index) => index + 1)
  assert.equal(percentile(values, 0.5), 50)
  assert.equal(percentile(values, 0.95), 95)
  assert.equal(percentile(values, 0.99), 99)
  assert.deepEqual(summarizeLatencies([]), {
    count: 0, p50Ms: null, p95Ms: null, p99Ms: null, maxMs: null,
  })
})

test('mapLimit preserves result order', async () => {
  const output = await mapLimit([3, 1, 2], 2, async (value) => {
    await new Promise((resolve) => setTimeout(resolve, value))
    return value * 2
  })
  assert.deepEqual(output, [6, 2, 4])
})

test('Metrics reports status counts, errors and latency percentiles', () => {
  const metrics = new Metrics()
  metrics.request(200, 10)
  metrics.request(200, 20)
  metrics.request(503, 30)
  metrics.transportFailure(40)
  const report = metrics.report(2)
  assert.equal(report.requests, 4)
  assert.equal(report.failures, 2)
  assert.equal(report.errorRate, 0.5)
  assert.equal(report.requestsPerSecond, 2)
  assert.deepEqual(report.statusCounts, { 200: 2, 503: 1, transport: 1 })
  assert.equal(report.latency.p95Ms, 40)
})
