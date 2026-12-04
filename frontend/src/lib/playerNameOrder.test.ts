import { expect, it } from 'vitest'
import { sortPlayersByName } from './playerNameOrder'

it('sorts Vietnamese names, accents and Đ case-insensitively with stable ID ties without mutating input', () => {
  const source = Object.freeze([
    { sessionParticipantId: '7', displayName: 'Đức', waitingSince: 1 },
    { sessionParticipantId: '6', displayName: 'Dung', waitingSince: 2 },
    { sessionParticipantId: '5', displayName: 'Ân', waitingSince: 3 },
    { sessionParticipantId: '4', displayName: 'an', waitingSince: 4 },
    { sessionParticipantId: '2', displayName: 'An', waitingSince: 5 },
    { sessionParticipantId: '3', displayName: 'Ăn', waitingSince: 6 },
    { sessionParticipantId: '1', displayName: 'Án', waitingSince: 7 },
  ])
  const expected = ['2', '4', '1', '3', '5', '6', '7']
  expect(sortPlayersByName(source).map(player => player.sessionParticipantId)).toEqual(expected)
  expect(sortPlayersByName([...source].reverse()).map(player => player.sessionParticipantId)).toEqual(expected)
  expect(source.map(player => player.waitingSince)).toEqual([1, 2, 3, 4, 5, 6, 7])
  expect(sortPlayersByName(source)[0]).toBe(source[4])
})
