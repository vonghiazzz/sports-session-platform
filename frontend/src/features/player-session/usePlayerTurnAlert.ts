import { useCallback, useEffect, useRef, useState } from 'react'
import type { TurnCallResponse } from '../../api/contracts'
import type { PlayerSessionDisplayState } from './playerSessionModel'

function playChime(context: AudioContext) {
  const start = context.currentTime
  const end = start + 2.4
  const tone = context.createOscillator()
  const volume = context.createGain()

  tone.type = 'sine'
  tone.frequency.setValueAtTime(523.25, start)
  tone.frequency.linearRampToValueAtTime(659.25, start + 0.75)
  tone.frequency.linearRampToValueAtTime(783.99, start + 1.5)
  tone.frequency.linearRampToValueAtTime(880, start + 2.05)

  volume.gain.setValueAtTime(0, start)
  volume.gain.linearRampToValueAtTime(0.06, start + 0.12)
  volume.gain.linearRampToValueAtTime(0.1, start + 0.75)
  volume.gain.linearRampToValueAtTime(0.15, start + 1.5)
  volume.gain.linearRampToValueAtTime(0.22, start + 2.05)
  volume.gain.linearRampToValueAtTime(0, end)

  tone.connect(volume)
  volume.connect(context.destination)
  tone.onended = () => {
    tone.disconnect()
    volume.disconnect()
  }
  tone.start(start)
  tone.stop(end)
}

export function usePlayerTurnAlert(
  displayState: PlayerSessionDisplayState | null,
  matchId: string | null,
  matchTransitionSound = true,
) {
  const observation = useRef({
    wasPlaying: null as boolean | null,
    seenMatches: new Set<string>(),
  })
  const audio = useRef<AudioContext | null>(null)
  const localAlertRequested = useRef(false)
  const [audioStatus, setAudioStatus] = useState<'off' | 'ready' | 'blocked' | 'unsupported'>('off')
  const slots = useRef(new Map<string, { generation: string; expiry: number; slot: number; closed: boolean }>())
  const [alertedMatchId, setAlertedMatchId] = useState<string | null>(null)
  if (alertedMatchId !== null && displayState !== null && displayState !== 'PLAYING') {
    setAlertedMatchId(null)
  }

  function primeAudio() {
    localAlertRequested.current = true
    const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (typeof Audio !== 'function') { setAudioStatus('unsupported'); return }
    try {
      const context = audio.current ??= new Audio()
      const update = () => {
        if (audio.current === context) setAudioStatus(context.state === 'running' ? 'ready' : 'blocked')
      }
      context.onstatechange = update
      if (context.state !== 'running') void context.resume().then(update, update)
      else update()
    } catch { setAudioStatus('blocked') }
  }

  const notifyCall = useCallback((call: TurnCallResponse) => {
    if (!Number.isInteger(call.reminderCount) || call.reminderCount < 0 || call.reminderCount > 3) return
    const expiry = Date.parse(call.expiresAt)
    const created = Date.parse(call.createdAt)
    if (!Number.isFinite(expiry) || !Number.isFinite(created) || expiry !== created + 30_000) return
    const generation = `${call.id}:${call.expiresAt}`
    const key = 'sports:turn-alert:v1:' + call.sessionParticipantId
    type SlotState = { generation: string; expiry: number; slot: number; closed: boolean }
    let saved: SlotState | undefined
    try {
      const raw = window.sessionStorage.getItem(key)
      const previous = raw ? JSON.parse(raw) : null
      if (typeof previous?.generation === 'string' && Number.isFinite(previous.expiry) &&
          Number.isInteger(previous.slot) && previous.slot >= 0 && previous.slot <= 3 &&
          typeof previous.closed === 'boolean') saved = previous
    } catch { /* storage is optional */ }
    const memory = slots.current.get(key)
    const prior = [memory, saved].filter((item): item is SlotState => item !== undefined)
      .sort((a, b) => b.expiry - a.expiry || Number(b.closed) - Number(a.closed) || b.slot - a.slot)[0]
    // A delayed response from an older generation cannot reopen a new call.
    if (prior && (prior.expiry > expiry || (prior.expiry === expiry && prior.generation !== generation))) return
    const same = prior?.generation === generation
    const closed = call.status !== 'NOT_ACKNOWLEDGED' || call.acknowledgedAt !== null || call.arrivedAt !== null
    const previousSlot = same ? prior.slot : 0
    if (same && prior.closed) return
    if (!closed && same && call.reminderCount <= previousSlot) return
    const next = { generation, expiry, slot: Math.max(previousSlot, call.reminderCount), closed }
    slots.current.set(key, next)
    try {
      window.sessionStorage.setItem(key, JSON.stringify(next))
    } catch { /* in-memory dedup remains */ }
    if (closed || call.reminderCount === 0) return

    // Never catch up missed reminders after reconnect, reload, hidden tabs or unlock.
    const start = created + (call.reminderCount - 1) * 10_000
    const now = Date.now()
    if (!Number.isFinite(start) || !Number.isFinite(expiry) || now < start - 1_000 ||
        now >= start + 10_000 || now >= expiry || document.visibilityState !== 'visible' ||
        !localAlertRequested.current) return
    try {
      if (audio.current?.state === 'running') playChime(audio.current)
    } catch { /* visual ACK remains available */ }
    try { navigator.vibrate?.([220, 100, 300, 100, 420]) } catch { /* optional */ }
  }, [])

  useEffect(() => () => {
    const context = audio.current
    audio.current = null
    if (context && context.state !== 'closed') {
      context.onstatechange = null
      void context.close().catch(() => {})
    }
  }, [])

  useEffect(() => {
    if (displayState === null) return
    const observed = observation.current
    if (displayState !== 'PLAYING') {
      observed.wasPlaying = false
      return
    }

    // The participant and Match reads can finish separately. An unresolved
    // PLAYING snapshot cannot identify a new Match or consume a transition.
    if (matchId === null) return
    const isNewTurn = observed.wasPlaying === false && !observed.seenMatches.has(matchId)
    observed.wasPlaying = true
    observed.seenMatches.add(matchId)
    if (!isNewTurn || document.visibilityState !== 'visible') return

    setAlertedMatchId(matchId)
    if (!matchTransitionSound || !localAlertRequested.current) return

    try {
      if (audio.current?.state === 'running') playChime(audio.current)
    } catch {
      // Audio failures leave the visual and haptic alert available.
    }
    try {
      navigator.vibrate?.([220, 100, 300, 100, 420])
    } catch {
      // Some browsers or devices reject requests for vibration.
    }
  }, [displayState, matchId, matchTransitionSound])

  return { primeAudio, alertedMatchId, audioStatus, notifyCall }
}
