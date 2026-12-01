import { beforeEach, describe, expect, it } from 'vitest'
import type { PlayerSessionAccessResponse } from '../api/contracts'
import {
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

  it('stores the verified player and session for relaunch', () => {
    expect(
      rememberPlayerPwaBinding(
        TOKEN_1,
        access('session-1', 'participant-1'),
      ),
    ).toBe(true)

    expect(readPlayerPwaBinding()).toMatchObject({
      token: TOKEN_1,
      sessionId: 'session-1',
      sessionParticipantId: 'participant-1',
    })
  })

  it('replaces the old binding when a different verified player joins', () => {
    rememberPlayerPwaBinding(
      TOKEN_1,
      access('session-1', 'participant-1'),
    )
    rememberPlayerPwaBinding(
      TOKEN_2,
      access('session-2', 'participant-9'),
    )

    expect(readPlayerPwaBinding()).toMatchObject({
      token: TOKEN_2,
      sessionId: 'session-2',
      sessionParticipantId: 'participant-9',
    })
  })

  it('rejects malformed stored identity', () => {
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

  it('can clear an obsolete binding before joining a new session', () => {
    rememberPlayerPwaBinding(
      TOKEN_1,
      access('session-1', 'participant-1'),
    )
    clearPlayerPwaBinding()
    expect(readPlayerPwaBinding()).toBeNull()
  })
})
