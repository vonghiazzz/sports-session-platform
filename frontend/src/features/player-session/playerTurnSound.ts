type PlayerTurnSoundMessage = {
  readonly type: 'PLAYER_TURN_FOREGROUND'
  readonly turnCallId: string
  readonly notificationGeneration: number
  readonly notificationAttempt: number
}

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const STORAGE_KEY = 'sports:player-turn-sounds'
const MAX_HANDLED_KEYS = 200
const handledInMemory = new Set<string>()
let audioContext: AudioContext | null = null

function isPlayerTurnSoundMessage(value: unknown): value is PlayerTurnSoundMessage {
  if (typeof value !== 'object' || value === null) return false
  const message = value as Partial<PlayerTurnSoundMessage>
  return message.type === 'PLAYER_TURN_FOREGROUND'
    && typeof message.turnCallId === 'string'
    && uuidPattern.test(message.turnCallId)
    && Number.isSafeInteger(message.notificationGeneration)
    && (message.notificationGeneration ?? 0) >= 1
    && Number.isSafeInteger(message.notificationAttempt)
    && (message.notificationAttempt ?? 0) >= 1
    && (message.notificationAttempt ?? 0) <= 3
}

function rememberOnce(key: string): boolean {
  if (handledInMemory.has(key)) return false
  handledInMemory.add(key)
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    const previous: unknown = stored === null ? [] : JSON.parse(stored)
    const keys = Array.isArray(previous)
      ? previous.filter((item): item is string => typeof item === 'string')
      : []
    if (keys.includes(key)) return false
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([...keys, key].slice(-MAX_HANDLED_KEYS)),
    )
  } catch {
    // In-memory dedupe still prevents duplicate playback during this page lifetime.
  }
  return true
}

function playChime(): void {
  try {
    const Context = window.AudioContext
    if (typeof Context !== 'function') return
    audioContext ??= new Context()
    const context = audioContext
    const play = () => {
      const notes = [880, 1174, 1397, 1174]
      const startAt = context.currentTime + 0.03
      notes.forEach((frequency, index) => {
        const start = startAt + index * 0.56
        const oscillator = context.createOscillator()
        const gain = context.createGain()
        oscillator.type = 'sine'
        oscillator.frequency.setValueAtTime(frequency, start)
        gain.gain.setValueAtTime(0.0001, start)
        gain.gain.exponentialRampToValueAtTime(0.12, start + 0.035)
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.39)
        oscillator.connect(gain)
        gain.connect(context.destination)
        oscillator.start(start)
        oscillator.stop(start + 0.41)
      })
    }
    if (context.state === 'suspended') {
      void context.resume().then(play).catch(() => {})
    } else {
      play()
    }
  } catch {
    // Audio is best-effort; notification and acknowledgement behavior must remain usable.
  }
}

export function handlePlayerTurnSoundMessage(value: unknown): void {
  if (!isPlayerTurnSoundMessage(value)) return
  const key = [
    value.turnCallId.toLowerCase(),
    value.notificationGeneration,
    value.notificationAttempt,
  ].join(':')
  if (!rememberOnce(key)) return
  playChime()
}
