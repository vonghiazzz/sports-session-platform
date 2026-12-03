import { readFile } from 'node:fs/promises'

const [reportPath, mode, expectedPlayersRaw] = process.argv.slice(2)
if (!reportPath || !mode || !expectedPlayersRaw) {
  console.error('Usage: node evaluate-stage.mjs <report.json> <sse|poll|turncall> <expected-players>')
  process.exit(2)
}
const expectedPlayers = Number(expectedPlayersRaw)
if (!Number.isInteger(expectedPlayers) || expectedPlayers < 1) {
  throw new Error('expected-players must be a positive integer')
}
const report = JSON.parse(await readFile(reportPath, 'utf8'))

function measurement(payload, statistic) {
  return payload?.measurements?.find((item) => item.statistic === statistic)?.value ?? null
}
const actualPlayers = report.scenario.sessions * report.scenario.playersPerSession
const peaks = report.backendMetrics?.peaks ?? {}
const pending = peaks['hikaricp.connections.pending']
const cpu = peaks['process.cpu.usage']
const latency = report.metrics?.latency ?? {}
const errorRate = report.metrics?.errorRate ?? 1
const expectedSse = mode === 'sse'
  ? actualPlayers + report.scenario.sessions
  : null
const actualSse = report.metrics?.sse?.connected ?? 0

const criteria = [
  {
    name: 'fixture_player_count',
    pass: actualPlayers === expectedPlayers,
    actual: actualPlayers,
    threshold: expectedPlayers,
  },
  {
    name: 'http_error_rate',
    pass: errorRate <= 0.01,
    actual: errorRate,
    threshold: '<= 0.01',
  },
  {
    name: 'http_p95_ms',
    pass: Number.isFinite(latency.p95Ms) && latency.p95Ms <= 1500,
    actual: latency.p95Ms,
    threshold: '<= 1500',
  },
  {
    name: 'http_p99_ms',
    pass: Number.isFinite(latency.p99Ms) && latency.p99Ms <= 2500,
    actual: latency.p99Ms,
    threshold: '<= 2500',
  },
]
if (mode === 'sse') {
  criteria.push({
    name: 'sse_connected',
    pass: actualSse >= expectedSse,
    actual: actualSse,
    threshold: `>= ${expectedSse}`,
  })
}
if (Number.isFinite(pending)) {
  criteria.push({
    name: 'hikari_pending_peak',
    pass: pending <= (mode === 'poll' ? 25 : 5),
    actual: pending,
    threshold: mode === 'poll' ? '<= 25' : '<= 5',
  })
}

const warnings = []
if (Number.isFinite(cpu) && cpu > 0.85) {
  warnings.push(`backend process CPU peak ${cpu} exceeds 0.85; review headroom before next stage`)
}
if (expectedPlayers === 100 && Number.isFinite(latency.p95Ms) && latency.p95Ms > 500) {
  warnings.push(`100-player p95 ${latency.p95Ms}ms exceeds the preferred <=500ms baseline target`)
}
warnings.push('AUTO_ADVANCE=false: resource/container/db sampler evidence must be reviewed manually before a larger stage.')

const pass = criteria.every((item) => item.pass)
const result = {
  status: pass ? 'PASS' : 'FAIL',
  mode,
  expectedPlayers,
  createdPlayers: actualPlayers,
  concurrentSseConnections: mode === 'sse' ? actualSse : null,
  criteria,
  observed: {
    requests: report.metrics?.requests ?? null,
    failures: report.metrics?.failures ?? null,
    requestsPerSecond: report.metrics?.requestsPerSecond ?? null,
    httpLatency: report.metrics?.latency ?? null,
    sse: report.metrics?.sse ?? null,
    backendProcessCpuPeak: Number.isFinite(cpu) ? cpu : null,
    backendSystemCpuPeak: Number.isFinite(peaks['system.cpu.usage']) ? peaks['system.cpu.usage'] : null,
    jvmMemoryUsedPeakBytes: Number.isFinite(peaks['jvm.memory.used']) ? peaks['jvm.memory.used'] : null,
    jvmMemoryMaxValue: measurement(report.backendMetrics?.jvmMemoryMax, 'VALUE'),
    hikariActive: report.backendMetrics?.hikariActive ?? null,
    hikariPending: report.backendMetrics?.hikariPending ?? null,
    hikariMax: report.backendMetrics?.hikariMax ?? null,
    gcPause: {
      count: measurement(report.backendMetrics?.gcPause, 'COUNT'),
      totalTimeSeconds: measurement(report.backendMetrics?.gcPause, 'TOTAL_TIME'),
      maxSeconds: measurement(report.backendMetrics?.gcPause, 'MAX'),
    },
  },
  warnings,
}
process.stdout.write(JSON.stringify(result, null, 2) + '\n')
if (!pass) process.exitCode = 3
