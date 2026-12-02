import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assertSafeLoadTarget,
  Metrics,
  mapLimit,
  percentile,
  scaledScenario,
  summarizeLatencies,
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

test('scenario scaling keeps at least one actor', () => {
  assert.deepEqual(scaledScenario('A', 0.1), {
    name: 'A', sessions: 1, playersPerSession: 5, courtsPerSession: 1, mode: 'poll',
  })
  assert.equal(scaledScenario('D', 0.1).mode, 'sse')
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
