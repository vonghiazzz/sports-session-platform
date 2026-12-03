import type { PlayerResponse } from '../api/contracts'

export function playerIdentityLabel(player: PlayerResponse): string {
  return `${player.playerCode} · ${player.displayName}`
}

export function playerPhoneLabel(player: Pick<PlayerResponse, 'phoneLast4'>): string {
  return player.phoneLast4 == null ? 'Chưa có SĐT' : `SĐT •••• ${player.phoneLast4}`
}

// For suggestions only, never use normalized names as record identity.
export function normalizedIdentityName(value: string): string {
  return value.trim().toLocaleLowerCase('vi-VN').normalize('NFD')
    .replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/\s+/g, ' ')
}

export function possibleDuplicatePlayers(
  players: readonly PlayerResponse[],
  displayName: string,
): readonly PlayerResponse[] {
  const name = normalizedIdentityName(displayName)
  if (!name) return []
  return players.filter(player => normalizedIdentityName(player.displayName) === name)
}

export function duplicateConfirmationKey(displayName: string, players: readonly PlayerResponse[]): string {
  return JSON.stringify([normalizedIdentityName(displayName), players.map(player => player.id).sort()])
}

export function phoneSuffixCandidates(
  players: readonly PlayerResponse[],
  phone: string,
  excludedId: string,
): readonly PlayerResponse[] {
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 10) return []
  return players.filter(player => player.id !== excludedId && player.phoneLast4 === digits.slice(-4))
}

export function matchesPlayerIdentitySearch(
  player: PlayerResponse,
  search: string,
): boolean {
  const normalizedSearch = normalizedIdentityName(search)
  if (!normalizedSearch) return true
  return normalizedIdentityName(player.displayName).includes(normalizedSearch)
    || player.playerCode.toLocaleLowerCase('vi-VN').includes(normalizedSearch)
    || (/^\d{4}$/.test(normalizedSearch) && player.phoneLast4 === normalizedSearch)
}
