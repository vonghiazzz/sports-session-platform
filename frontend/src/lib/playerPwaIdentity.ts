import type { PlayerSessionAccessResponse } from '../api/contracts'

const STORAGE_KEY = 'sports.player-pwa.binding.v1'

export interface PlayerPwaBinding {
  readonly token: string
  readonly sessionId: string
  readonly sessionParticipantId: string
  readonly savedAt: string
}

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function isBinding(value: unknown): value is PlayerPwaBinding {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.token === 'string' &&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(record.token) &&
    typeof record.sessionId === 'string' &&
    record.sessionId.length > 0 &&
    typeof record.sessionParticipantId === 'string' &&
    record.sessionParticipantId.length > 0 &&
    typeof record.savedAt === 'string'
  )
}

export function rememberPlayerPwaBinding(
  token: string,
  access: PlayerSessionAccessResponse,
): boolean {
  const target = storage()
  if (target === null) return false

  const binding: PlayerPwaBinding = {
    token,
    sessionId: access.sessionId,
    sessionParticipantId: access.sessionParticipantId,
    savedAt: new Date().toISOString(),
  }

  try {
    target.setItem(STORAGE_KEY, JSON.stringify(binding))
    return true
  } catch {
    return false
  }
}

export function readPlayerPwaBinding(): PlayerPwaBinding | null {
  const target = storage()
  if (target === null) return null

  try {
    const raw = target.getItem(STORAGE_KEY)
    if (raw === null) return null
    const value: unknown = JSON.parse(raw)
    if (!isBinding(value)) {
      target.removeItem(STORAGE_KEY)
      return null
    }
    return value
  } catch {
    return null
  }
}

export function clearPlayerPwaBinding(): void {
  try {
    storage()?.removeItem(STORAGE_KEY)
  } catch {
    // Storage may be unavailable in privacy-restricted environments.
  }
}

export function bindingMatchesAccess(
  binding: PlayerPwaBinding,
  access: PlayerSessionAccessResponse,
): boolean {
  return (
    binding.sessionId === access.sessionId &&
    binding.sessionParticipantId === access.sessionParticipantId
  )
}
