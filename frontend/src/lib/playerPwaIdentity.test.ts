import { beforeEach, describe, expect, it } from 'vitest'
import type { PlayerSessionAccessResponse } from '../api/contracts'
import {
  bindingMatchesAccess,
  clearPlayerPwaBinding,
  readPlayerPwaBinding,
  rememberPlayerPwaBinding,
} from './playerPwaIdentity'

const TOKEN_1 = '550e8400-e29b-41d4-a716-446655440000'
const TOKEN_2 = '24efb732-449b-46d9-a3bc-be9ac9038f04'

function access(
  sessionId: string,
  participantId: string,
): PlayerSessionAccessResponse {
  return {
    sessionId,
    sessionParticipantId: participantId,
    playerDisplayName: 'Player',
    phoneLast4: null,
  }
}

describe('Player PWA identity binding', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('remembers only the most recently verified player/session binding', () => {
    expect(
      rememberPlayerPwaBinding(TOKEN_1, access('session-1', 'participant-1')),
    ).toBe(true)
    expect(readPlayerPwaBinding()).toMatchObject({
      token: TOKEN_1,
      sessionId: 'session-1',
      sessionParticipantId: 'participant-1',
    })

    expect(
      rememberPlayerPwaBinding(TOKEN_2, access('session-2', 'participant-9')),
    ).toBe(true)
    expect(readPlayerPwaBinding()).toMatchObject({
      token: TOKEN_2,
      sessionId: 'session-2',
      sessionParticipantId: 'participant-9',
    })
  })

  it('rejects malformed stored identity and clears it', () => {
    localStorage.setItem(
      'sports.player-pwa.binding.v1',
      JSON.stringify({
        token: 'not-a-token',
        sessionId: 'session-1',
        sessionParticipantId: 'participant-1',
        savedAt: new Date().toISOString(),
      }),
    )
    expect(readPlayerPwaBinding()).toBeNull()
    expect(localStorage.getItem('sports.player-pwa.binding.v1')).toBeNull()
  })

  it('detects participant/session mismatch before rendering Player View', () => {
    rememberPlayerPwaBinding(TOKEN_1, access('session-1', 'participant-1'))
    const binding = readPlayerPwaBinding()
    expect(binding).not.toBeNull()
    expect(bindingMatchesAccess(binding!, access('session-1', 'participant-1'))).toBe(true)
    expect(bindingMatchesAccess(binding!, access('session-1', 'participant-2'))).toBe(false)
    expect(bindingMatchesAccess(binding!, access('session-2', 'participant-1'))).toBe(false)
    clearPlayerPwaBinding()
    expect(readPlayerPwaBinding()).toBeNull()
  })
})
