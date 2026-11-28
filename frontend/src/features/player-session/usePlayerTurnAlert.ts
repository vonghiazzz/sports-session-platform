import { useEffect, useRef, useState } from 'react'
import type { PlayerSessionDisplayState } from './playerSessionModel'

function playChime(context: AudioContext) {
  const start = context.currentTime
  const end = start + 0.65
  const tone = context.createOscillator()
  const volume = context.createGain()

  tone.frequency.setValueAtTime(523.25, start)
  tone.frequency.setValueAtTime(659.25, start + 0.24)
  volume.gain.setValueAtTime(0, start)
  volume.gain.linearRampToValueAtTime(0.11, start + 0.04)
  volume.gain.linearRampToValueAtTime(0.06, start + 0.22)
  volume.gain.linearRampToValueAtTime(0.11, start + 0.28)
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
) {
  const observation = useRef({
    wasPlaying: null as boolean | null,
    seenMatches: new Set<string>(),
  })
  const audio = useRef<AudioContext | null>(null)
  const localAlertRequested = useRef(false)
  const [alertedMatchId, setAlertedMatchId] = useState<string | null>(null)
  if (alertedMatchId !== null && displayState !== null && displayState !== 'PLAYING') {
    setAlertedMatchId(null)
  }

  function primeAudio() {
    localAlertRequested.current = true
    if (typeof window.AudioContext !== 'function') return
    try {
      const context = audio.current ??= new window.AudioContext()
      if (context.state !== 'running') void context.resume().catch(() => {})
    } catch {
      // Playback is optional and independent of notification subscription.
    }
  }

  useEffect(() => () => {
    const context = audio.current
    audio.current = null
    if (context && context.state !== 'closed') void context.close().catch(() => {})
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
    if (!localAlertRequested.current) return

    try {
      if (audio.current?.state === 'running') playChime(audio.current)
    } catch {
      // Audio failures leave the visual and haptic alert available.
    }
    try {
      navigator.vibrate?.([150, 75, 150])
    } catch {
      // Some browsers or devices reject requests for vibration.
    }
  }, [displayState, matchId])

  return { primeAudio, alertedMatchId }
}
