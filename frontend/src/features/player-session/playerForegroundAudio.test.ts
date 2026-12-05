// @vitest-environment node
import { afterEach, beforeEach, it } from 'vitest'
import assert from 'node:assert/strict'
import { createPlayerForegroundAudio, initialAudioFeedback, type AudioFeedback } from './playerForegroundAudio'

let visibility = 'visible'
let nextState = 'running'
let starts: number[] = []
let stops = 0
let contexts: FakeAudio[] = []
let feedback: AudioFeedback
let player: ReturnType<typeof createPlayerForegroundAudio>
let resumeImpl: (ctx: FakeAudio) => Promise<void>
let failPlay = false
const originals = new Map<string, PropertyDescriptor | undefined>()

class FakeAudio {
  state = nextState
  currentTime = 0
  destination = {}
  onstatechange: (() => void) | null = null
  resumeCount = 0
  lastTone: { onended: (() => void) | null } | null = null
  constructor() { contexts.push(this) }
  resume() { this.resumeCount++; return resumeImpl(this) }
  async close() { this.state = 'closed' }
  setState(value: string) { this.state = value; this.onstatechange?.() }
  createOscillator() {
    if (failPlay) throw new Error('synthetic oscillator failure')
    let hz = 0
    const tone = {
      onended: null as (() => void) | null,
      frequency: { setValueAtTime(value: number) { hz = value }, linearRampToValueAtTime() {} },
      connect() {}, disconnect() {}, start() { starts.push(hz) }, stop(time?: number) { if (time === undefined) stops++ },
    }
    this.lastTone = tone
    return tone
  }
  createGain() { return { connect() {}, disconnect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {} } } }
}
function install(name: string, value: unknown) {
  originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name))
  Object.defineProperty(globalThis, name, { configurable: true, value })
}
const flush = async () => { await Promise.resolve(); await Promise.resolve() }
const current = () => contexts.at(-1)!

beforeEach(() => {
  visibility = 'visible'; nextState = 'running'; starts = []; stops = 0; contexts = []; failPlay = false
  feedback = initialAudioFeedback
  resumeImpl = async ctx => { ctx.setState('running') }
  install('document', { get visibilityState() { return visibility } })
  install('window', { AudioContext: FakeAudio, setTimeout, clearTimeout })
  player = createPlayerForegroundAudio(value => { feedback = value })
})
afterEach(() => {
  player.dispose()
  for (const [name, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor)
    else Reflect.deleteProperty(globalThis, name)
  }
  originals.clear()
})

it('plays one immediate distinct test tone in running context, reports schedule then completion', () => {
  player.test(); player.test()
  assert.deepEqual(starts, [740]); assert.equal(feedback.audioStatus, 'ready'); assert.equal(feedback.testStatus, 'scheduled')
  current().lastTone!.onended!()
  assert.equal(feedback.testStatus, 'completed')
  assert.deepEqual(starts, [740])
})
it('resumes suspended context during gesture, plays once after running', async () => {
  nextState = 'suspended'; player.test(); player.test()
  assert.equal(current().resumeCount, 1); assert.deepEqual(starts, [])
  await flush(); assert.deepEqual(starts, [740]); assert.equal(feedback.audioStatus, 'ready')
})
it('recovers interrupted context silently, cancels interrupted sound and never replays it', async () => {
  player.prime(); player.playCall('a'); const staleEnded = current().lastTone!.onended!
  current().setState('interrupted'); assert.equal(feedback.audioStatus, 'interrupted'); assert.equal(stops, 1)
  assert.equal(feedback.callAudioStatus, 'interrupted')
  player.recover(); player.recover(); await flush(); staleEnded()
  assert.equal(current().resumeCount, 1); assert.equal(feedback.audioStatus, 'ready'); assert.deepEqual(starts, [523.25])
  assert.equal(feedback.callAudioStatus, 'interrupted')
  player.playCall('b'); assert.deepEqual(starts, [523.25, 523.25])
})
it('requests another gesture for closed context, creates replacement only on explicit activation', () => {
  player.prime(); current().setState('closed'); player.recover()
  assert.equal(feedback.audioStatus, 'closed'); assert.equal(contexts.length, 1)
  player.test(); assert.equal(contexts.length, 2); assert.deepEqual(starts, [740])
})
it('does not replay delayed gesture after pagehide or resume', async () => {
  nextState = 'suspended'; let resolve!: () => void
  resumeImpl = ctx => new Promise<void>(done => { resolve = () => { ctx.setState('running'); done() } })
  player.test(); visibility = 'hidden'; player.hide(); visibility = 'visible'; resolve(); await flush()
  assert.deepEqual(starts, []); player.recover(); assert.equal(feedback.audioStatus, 'ready')
  assert.equal(feedback.testStatus, 'interrupted')
})
it('reports resume rejection and oscillator failure without claiming playback success', async () => {
  nextState = 'suspended'; resumeImpl = async () => { throw new Error('synthetic permission failure') }
  player.test(); await flush(); assert.equal(feedback.audioStatus, 'blocked'); assert.equal(feedback.testStatus, 'failed')
  current().setState('running'); failPlay = true; player.test()
  assert.equal(feedback.audioStatus, 'ready'); assert.equal(feedback.testStatus, 'failed'); assert.deepEqual(starts, [])
})
it('automatic call preempts test, ACK only cancels matching call, explicit test cannot overlap call', () => {
  player.test(); player.playCall('a'); assert.deepEqual(starts, [740, 523.25]); assert.equal(stops, 1)
  player.test(); assert.equal(feedback.testStatus, 'busy'); assert.deepEqual(starts, [740, 523.25])
  player.cancelCall('older'); assert.equal(stops, 1)
  player.cancelCall('a'); assert.equal(stops, 2); assert.equal(feedback.callAudioStatus, 'interrupted')
})
it('skips automatic call while suspended and never plays it on recovery', async () => {
  player.prime(); current().setState('suspended'); player.playCall('a')
  assert.equal(feedback.callAudioStatus, 'skipped'); player.recover(); await flush()
  assert.equal(feedback.audioStatus, 'ready'); assert.deepEqual(starts, [])
})
it('reports unsupported and accepts prefixed Safari constructor independently of push', () => {
  Object.assign(window, { AudioContext: undefined }); player.test(); assert.equal(feedback.audioStatus, 'unsupported')
  Object.assign(window, { webkitAudioContext: FakeAudio }); player.test(); assert.deepEqual(starts, [740])
})
it('does not create audio on resume events before user gesture, nor play hidden calls', () => {
  player.recover(); assert.equal(contexts.length, 0)
  visibility = 'hidden'; player.test(); player.playCall('a')
  assert.equal(contexts.length, 0); assert.deepEqual(starts, []); assert.equal(feedback.audioStatus, 'background')
})
