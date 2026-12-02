import { describe, expect, it } from 'vitest'
import type { MatchResponse, PlayerResponse, SessionParticipantResponse } from '../../api/contracts'
import { composeFairPlayAnalytics } from './fairPlayAnalyticsModel'

const now = new Date('2026-12-02T10:00:00Z')
const players: PlayerResponse[] = ['A', 'B', 'C', 'D', 'E'].map((name, index) => ({
  id: `player-${name}`,
  playerCode: `P${index + 1}`,
  displayName: `Player ${name}`,
  sportProfiles: [],
  createdAt: '2026-12-02T08:00:00Z',
  updatedAt: '2026-12-02T08:00:00Z',
}))

function participant(name: string, code: number, waitingSince: string | null = null): SessionParticipantResponse {
  return {
    id: `p-${name}`,
    sessionId: 'session-1',
    playerId: `player-${name}`,
    participantCode: code,
    buddyPairId: null,
    status: waitingSince ? 'WAITING' : 'PLAYING',
    joinedAt: '2026-12-02T08:00:00Z',
    checkedInAt: '2026-12-02T08:00:00Z',
    waitingSince,
    pausedAt: null,
    totalPausedSeconds: 0,
    leftAt: null,
    version: 0,
    createdAt: '2026-12-02T08:00:00Z',
    updatedAt: '2026-12-02T09:00:00Z',
  }
}

function match(
  id: string,
  start: string,
  end: string,
  teamA: readonly string[],
  teamB: readonly string[],
): MatchResponse {
  return {
    id,
    sessionId: 'session-1',
    sessionCourtId: 'court-1',
    status: 'COMPLETED',
    source: 'MANUAL',
    winnerTeam: 'A',
    teamAScore: 21,
    teamBScore: 18,
    resultVersion: 1,
    participants: [
      ...teamA.map((name, index) => ({ sessionParticipantId: `p-${name}`, teamSide: 'A' as const, teamSlot: index + 1 })),
      ...teamB.map((name, index) => ({ sessionParticipantId: `p-${name}`, teamSide: 'B' as const, teamSlot: index + 1 })),
    ],
    createdAt: start,
    startedAt: start,
    completedAt: end,
    cancelledAt: null,
    updatedAt: end,
    version: 1,
  }
}

describe('composeFairPlayAnalytics', () => {
  it('measures workload, estimated wait and teammate/opponent diversity', () => {
    const analytics = composeFairPlayAnalytics(
      [
        participant('A', 1, '2026-12-02T09:40:00Z'),
        participant('B', 2, '2026-12-02T09:40:00Z'),
        participant('C', 3, '2026-12-02T09:00:00Z'),
        participant('D', 4, '2026-12-02T09:00:00Z'),
        participant('E', 5, '2026-12-02T08:00:00Z'),
      ],
      players,
      [
        match('m1', '2026-12-02T08:10:00Z', '2026-12-02T08:30:00Z', ['A', 'B'], ['C', 'D']),
        match('m2', '2026-12-02T08:40:00Z', '2026-12-02T09:00:00Z', ['A', 'B'], ['C', 'D']),
        match('m3', '2026-12-02T09:10:00Z', '2026-12-02T09:30:00Z', ['A', 'C'], ['B', 'D']),
      ],
      now,
    )

    const a = analytics.players.find((player) => player.sessionParticipantId === 'p-A')!
    expect(a.matchesPlayed).toBe(3)
    expect(a.estimatedMinutesPlayed).toBe(60)
    expect(a.uniqueTeammates).toBe(2)
    expect(a.repeatedTeammateCount).toBe(1)
    expect(a.uniqueOpponents).toBe(3)
    expect(a.repeatedOpponentCount).toBe(3)
    expect(a.estimatedTotalWaitingMinutes).toBe(50)
    expect(a.estimatedAverageWaitingMinutes).toBe(12.5)

    expect(analytics.matchCountMin).toBe(0)
    expect(analytics.matchCountMax).toBe(3)
    expect(analytics.matchCountSpread).toBe(3)
    expect(analytics.waitP95Minutes).toBeGreaterThan(0)
    expect(analytics.workloadBalanceScore).toBe(0)
    expect(analytics.fairnessScore).not.toBeNull()
  })

  it('does not invent a fairness score before any match starts', () => {
    const analytics = composeFairPlayAnalytics(
      [participant('A', 1, '2026-12-02T09:30:00Z'), participant('B', 2, '2026-12-02T09:30:00Z')],
      players,
      [],
      now,
    )
    expect(analytics.fairnessScore).toBeNull()
    expect(analytics.workloadBalanceScore).toBeNull()
    expect(analytics.diversityScore).toBeNull()
  })
})
