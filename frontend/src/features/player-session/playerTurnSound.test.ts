import { beforeEach, describe, expect, it, vi } from 'vitest'
import { handlePlayerTurnSoundMessage } from './playerTurnSound'

let oscillatorCount = 0

class FakeAudioContext {
  readonly state = 'running'
  readonly currentTime = 0
  readonly destination = {}

  createOscillator() {
    oscillatorCount += 1
    return {
      type: 'sine',
      frequency: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    }
  }

  createGain() {
    return {
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    }
  }
}

describe('Player turn foreground sound', () => {
  beforeEach(() => {
    oscillatorCount = 0
    window.localStorage.clear()
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: FakeAudioContext,
    })
  })

  it('plays one chime for a TurnCall/generation/attempt and suppresses duplicate delivery', () => {
    const event = {
      type: 'PLAYER_TURN_FOREGROUND',
      turnCallId: '650e8400-e29b-41d4-a716-446655440000',
      notificationGeneration: 1,
      notificationAttempt: 2,
    }

    handlePlayerTurnSoundMessage(event)
    handlePlayerTurnSoundMessage(event)

    expect(oscillatorCount).toBe(4)
    expect(window.localStorage.getItem('sports:player-turn-sounds')).toContain(
      '650e8400-e29b-41d4-a716-446655440000:1:2',
    )
  })

  it('treats a later attempt as a different sound identity', () => {
    const base = {
      type: 'PLAYER_TURN_FOREGROUND',
      turnCallId: '750e8400-e29b-41d4-a716-446655440000',
      notificationGeneration: 1,
    }

    handlePlayerTurnSoundMessage({ ...base, notificationAttempt: 1 })
    handlePlayerTurnSoundMessage({ ...base, notificationAttempt: 2 })

    expect(oscillatorCount).toBe(8)
  })

  it('ignores malformed or out-of-range notification identities', () => {
    handlePlayerTurnSoundMessage({
      type: 'PLAYER_TURN_FOREGROUND',
      turnCallId: 'invalid',
      notificationGeneration: 1,
      notificationAttempt: 1,
    })
    handlePlayerTurnSoundMessage({
      type: 'PLAYER_TURN_FOREGROUND',
      turnCallId: '850e8400-e29b-41d4-a716-446655440000',
      notificationGeneration: 1,
      notificationAttempt: 4,
    })

    expect(oscillatorCount).toBe(0)
  })
})
