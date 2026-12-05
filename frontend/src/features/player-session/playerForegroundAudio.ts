export type AudioStatus = 'off' | 'ready' | 'activating' | 'suspended' | 'interrupted' | 'closed' | 'blocked' | 'unsupported' | 'background'
export type PlaybackStatus = 'idle' | 'scheduled' | 'completed' | 'failed' | 'interrupted' | 'skipped' | 'busy'
export interface AudioFeedback {
  readonly audioStatus: AudioStatus
  readonly testStatus: PlaybackStatus
  readonly callAudioStatus: PlaybackStatus
}
export const initialAudioFeedback: AudioFeedback = { audioStatus: 'off', testStatus: 'idle', callAudioStatus: 'idle' }

// Browser playback completion is not proof that the device speaker was audible.
export function createPlayerForegroundAudio(report: (feedback: AudioFeedback) => void) {
  let feedback = initialAudioFeedback
  let context: AudioContext | null = null
  let requested = false
  let disposed = false
  let attempt = 0
  let timer: number | undefined
  let pending = false
  let pendingTest = false
  let recoveryAttempted = false
  let pageHidden = false
  let active: { kind: 'test' | 'call'; generation?: string; stop: () => void } | null = null
  const visible = () => !pageHidden && document.visibilityState === 'visible'
  const state = (ctx: AudioContext): string => ctx.state
  function update(patch: Partial<AudioFeedback>) {
    if (disposed) return
    feedback = { ...feedback, ...patch }
    report(feedback)
  }
  function playback(kind: 'test' | 'call', status: PlaybackStatus) {
    update(kind === 'test' ? { testStatus: status } : { callAudioStatus: status })
  }
  function stopActive() {
    const old = active
    active = null
    if (old) { old.stop(); playback(old.kind, 'interrupted') }
  }
  function invalidateAttempt() {
    attempt++
    if (timer !== undefined) window.clearTimeout(timer)
    timer = undefined
    pending = false
    if (pendingTest) playback('test', 'interrupted')
    pendingTest = false
  }
  function sync(ctx: AudioContext) {
    if (disposed || context !== ctx) return
    const current = state(ctx)
    if (!visible() || current !== 'running') stopActive()
    if (!visible()) { invalidateAttempt(); update({ audioStatus: 'background' }); return }
    if (current === 'closed' || current === 'interrupted') invalidateAttempt()
    const audioStatus: AudioStatus = current === 'running' ? 'ready' : current === 'suspended' ? 'suspended'
      : current === 'interrupted' ? 'interrupted' : current === 'closed' ? 'closed' : 'blocked'
    update({ audioStatus })
  }
  function play(kind: 'test' | 'call', generation?: string) {
    const ctx = context
    if (!ctx || !visible() || state(ctx) !== 'running') { playback(kind, 'skipped'); return }
    if (kind === 'test' && active?.kind === 'call') { playback(kind, 'busy'); return }
    if (kind === 'test' && active?.kind === 'test') return
    stopActive()
    let tone: OscillatorNode | undefined
    let gain: GainNode | undefined
    const disconnect = () => {
      try { tone?.disconnect() } catch { /* optional cleanup */ }
      try { gain?.disconnect() } catch { /* optional cleanup */ }
    }
    const entry = { kind, generation, stop: () => {
      if (tone) tone.onended = null
      try { tone?.stop() } catch { /* already ended */ }
      disconnect()
    } }
    try {
      const start = ctx.currentTime
      const end = start + (kind === 'test' ? 0.45 : 2.4)
      tone = ctx.createOscillator()
      gain = ctx.createGain()
      tone.type = 'sine'
      tone.frequency.setValueAtTime(kind === 'test' ? 740 : 523.25, start)
      gain.gain.setValueAtTime(0, start)
      if (kind === 'test') {
        gain.gain.linearRampToValueAtTime(0.18, start + 0.04)
        gain.gain.linearRampToValueAtTime(0.18, start + 0.25)
      } else {
        tone.frequency.linearRampToValueAtTime(659.25, start + 0.75)
        tone.frequency.linearRampToValueAtTime(783.99, start + 1.5)
        tone.frequency.linearRampToValueAtTime(880, start + 2.05)
        gain.gain.linearRampToValueAtTime(0.06, start + 0.12)
        gain.gain.linearRampToValueAtTime(0.1, start + 0.75)
        gain.gain.linearRampToValueAtTime(0.15, start + 1.5)
        gain.gain.linearRampToValueAtTime(0.22, start + 2.05)
      }
      gain.gain.linearRampToValueAtTime(0, end)
      tone.connect(gain)
      gain.connect(ctx.destination)
      active = entry
      tone.onended = () => {
        disconnect()
        if (active !== entry) return
        active = null
        playback(kind, visible() && context === ctx && state(ctx) === 'running' ? 'completed' : 'interrupted')
      }
      tone.start(start)
      tone.stop(end)
      playback(kind, 'scheduled')
    } catch {
      if (active === entry) active = null
      entry.stop()
      playback(kind, 'failed')
    }
  }
  function resume(ctx: AudioContext, test: boolean) {
    invalidateAttempt()
    const id = attempt
    const deadline = Date.now() + 1500
    pending = true
    pendingTest = test
    update({ audioStatus: 'activating', ...(test ? { testStatus: 'idle' as const } : {}) })
    const finish = (ok: boolean) => {
      if (disposed || id !== attempt || context !== ctx) return
      if (timer !== undefined) window.clearTimeout(timer)
      timer = undefined
      pending = false
      pendingTest = false
      attempt++
      sync(ctx)
      if (!ok || !visible() || state(ctx) !== 'running' || Date.now() > deadline) {
        if (visible() && state(ctx) === 'suspended') update({ audioStatus: 'blocked' })
        if (test) playback('test', 'failed')
        return
      }
      if (test) play('test')
    }
    timer = window.setTimeout(() => finish(false), 1500)
    // resume() is invoked synchronously inside the trusted click for explicit activation.
    try { void ctx.resume().then(() => finish(true), () => finish(false)) }
    catch { finish(false) }
  }
  function activate(test: boolean) {
    if (disposed) return
    requested = true
    if (!visible()) { update({ audioStatus: 'background' }); if (test) playback('test', 'skipped'); return }
    const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (typeof Audio !== 'function') { update({ audioStatus: 'unsupported' }); return }
    if (pending && pendingTest && test) return // repeated click cannot queue another test
    try {
      if (!context || state(context) === 'closed') {
        invalidateAttempt()
        stopActive()
        if (context) context.onstatechange = null
        const created = new Audio()
        context = created
        created.onstatechange = () => sync(created)
      }
      const ctx = context
      if (state(ctx) === 'running') {
        invalidateAttempt()
        sync(ctx)
        if (test) play('test') // synchronous within the user gesture
      } else resume(ctx, test)
    } catch {
      update({ audioStatus: 'blocked' })
      if (test) playback('test', 'failed')
    }
  }
  function recover() {
    if (!requested || disposed) return
    const ctx = context
    pageHidden = document.visibilityState !== 'visible'
    if (!visible()) {
      recoveryAttempted = false
      if (ctx) sync(ctx)
      return
    }
    if (!ctx || pending) return
    sync(ctx)
    if (state(ctx) === 'running' || state(ctx) === 'closed' || recoveryAttempted) return
    recoveryAttempted = true
    resume(ctx, false) // silent recovery, no replay or test tone
  }
  function hide() {
    pageHidden = true
    recoveryAttempted = false
    invalidateAttempt()
    stopActive()
    if (requested) update({ audioStatus: 'background' })
  }
  return {
    prime: () => activate(false),
    test: () => activate(true),
    playCall(generation: string) { play('call', generation) },
    skipCall() { playback('call', 'skipped') },
    cancelCall(generation: string) { if (active?.kind === 'call' && active.generation === generation) stopActive() },
    recover,
    hide,
    dispose() {
      disposed = true
      invalidateAttempt()
      stopActive()
      const ctx = context
      context = null
      if (ctx) {
        ctx.onstatechange = null
        if (state(ctx) !== 'closed') { try { void ctx.close().catch(() => {}) } catch { /* cleanup */ } }
      }
    },
  }
}
