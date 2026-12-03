import { describe, expect, it } from 'vitest'
import type { PlayerResponse } from '../api/contracts'
import {
  matchesPlayerIdentitySearch,
  playerIdentityLabel,
  possibleDuplicatePlayers,
  duplicateConfirmationKey,
  phoneSuffixCandidates,
} from './playerIdentity'

const player: PlayerResponse = {
  id: 'player-123',
  playerCode: 'P000123',
  displayName: 'Nguyễn An',
  sportProfiles: [],
  createdAt: '2026-09-01T00:00:00Z',
  updatedAt: '2026-09-01T00:00:00Z',
}

describe('Player identity presentation', () => {
  it('combines the global code and display name', () => {
    expect(playerIdentityLabel(player)).toBe('P000123 · Nguyễn An')
  })

  it.each(['P000123', 'p000123', '000123', 'nguyễn an', 'NGUYỄN'])(
    'matches a Player by name or code using %s',
    (search) => {
      expect(matchesPlayerIdentitySearch(player, search)).toBe(true)
    },
  )
})

it('suggests same normalized names without confusing record identity', () => {
  const other = { ...player, id: 'other', playerCode: 'P000124', phoneLast4: '1234' }
  expect(possibleDuplicatePlayers([player, other], '  NGUYEN   AN ')).toEqual([player, other])
  expect(possibleDuplicatePlayers([player], 'Nguyễn')).toEqual([])
  expect(duplicateConfirmationKey('Nguyễn An', [player])).not.toEqual(duplicateConfirmationKey('Nguyễn An', [player, other]))
  expect(matchesPlayerIdentitySearch(other, '1234')).toBe(true)
  expect(matchesPlayerIdentitySearch(other, '123')).toBe(false)
  expect(phoneSuffixCandidates([other], '0912341234', player.id)).toEqual([other])
  expect(phoneSuffixCandidates([other], '0912341234', other.id)).toEqual([])
  expect(phoneSuffixCandidates([other], '1234', player.id)).toEqual([])
})
