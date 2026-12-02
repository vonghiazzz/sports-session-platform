import { describe, expect, it } from 'vitest'
import type {
  MatchResponse,
  PlayerRatingHistoryResponse,
  PlayerResponse,
  SessionFinanceResponse,
  SessionParticipantResponse,
  SessionResponse,
  VenueResponse,
} from '../../api/contracts'
import { composeSessionReport } from './sessionReportModel'

const session: SessionResponse = {
  id: 'session-1',
  venueId: 'venue-1',
  title: 'Tối thứ tư',
  sport: 'BADMINTON',
  matchFormat: 'DOUBLES',
  plannedStartAt: '2026-12-02T10:00:00Z',
  plannedEndAt: '2026-12-02T12:00:00Z',
  status: 'COMPLETED',
  startedAt: '2026-12-02T10:00:00Z',
  completedAt: '2026-12-02T12:00:00Z',
  cancelledAt: null,
  version: 1,
  createdAt: '2026-12-02T09:00:00Z',
  updatedAt: '2026-12-02T12:00:00Z',
}

const venue: VenueResponse = {
  id: 'venue-1',
  name: 'Sân A',
  locationText: null,
  active: true,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
}

function participant(
  id: string,
  playerId: string,
  participantCode: number,
): SessionParticipantResponse {
  return {
    id,
    sessionId: session.id,
    playerId,
    participantCode,
    buddyPairId: null,
    status: 'WAITING',
    joinedAt: '2026-12-02T09:50:00Z',
    checkedInAt: '2026-12-02T09:55:00Z',
    waitingSince: '2026-12-02T11:30:00Z',
    pausedAt: null,
    totalPausedSeconds: 0,
    leftAt: null,
    version: 1,
    createdAt: '2026-12-02T09:50:00Z',
    updatedAt: '2026-12-02T11:30:00Z',
  }
}

function player(id: string, displayName: string): PlayerResponse {
  return {
    id,
    playerCode: `P-${id}`,
    displayName,
    phoneLast4: null,
    sportProfiles: [],
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  }
}

const participants = [
  participant('participant-1', 'player-1', 1),
  participant('participant-2', 'player-2', 2),
  participant('participant-3', 'player-3', 3),
  participant('participant-4', 'player-4', 4),
] as const

const players = [
  player('player-1', 'An'),
  player('player-2', 'Bình'),
  player('player-3', 'Chi'),
  player('player-4', 'Dũng'),
] as const

const completedMatch: MatchResponse = {
  id: 'match-1',
  sessionId: session.id,
  sessionCourtId: 'court-1',
  status: 'COMPLETED',
  source: 'MANUAL',
  winnerTeam: 'A',
  teamAScore: 21,
  teamBScore: 18,
  resultVersion: 1,
  participants: [
    { sessionParticipantId: 'participant-1', teamSide: 'A', teamSlot: 1 },
    { sessionParticipantId: 'participant-2', teamSide: 'A', teamSlot: 2 },
    { sessionParticipantId: 'participant-3', teamSide: 'B', teamSlot: 1 },
    { sessionParticipantId: 'participant-4', teamSide: 'B', teamSlot: 2 },
  ],
  createdAt: '2026-12-02T10:10:00Z',
  startedAt: '2026-12-02T10:15:00Z',
  completedAt: '2026-12-02T10:35:00Z',
  cancelledAt: null,
  updatedAt: '2026-12-02T10:35:00Z',
  version: 2,
}

function history(
  playerId: string,
  before: number,
  after: number,
): PlayerRatingHistoryResponse {
  return {
    playerId,
    sport: 'BADMINTON',
    matchFormat: 'DOUBLES',
    events: [
      {
        matchId: completedMatch.id,
        matchCompletedAt: completedMatch.completedAt!,
        outcome: playerId === 'player-1' || playerId === 'player-2' ? 'WIN' : 'LOSS',
        beforeRatingValue: before,
        beforeUncertainty: 8,
        afterRatingValue: after,
        afterUncertainty: 7,
        resultVersion: 1,
        algorithmVersion: 'weng-lin-pl-v1',
        createdAt: completedMatch.completedAt!,
      },
    ],
  }
}

const finance: SessionFinanceResponse = {
  sessionId: session.id,
  maleCount: 4,
  maleFeePerPerson: 100000,
  maleRevenue: 400000,
  femaleCount: 0,
  femaleFeePerPerson: 0,
  femaleRevenue: 0,
  participantRevenue: 400000,
  courtCount: 1,
  courtHours: 2,
  courtHourlyRate: 100000,
  courtCost: 200000,
  inventoryTrackingSupported: true,
  shuttleItems: [
    {
      id: 'shuttle-1',
      name: 'AS-30',
      quantity: 0,
      unitPrice: 300000,
      usedPieces: 6,
      piecesPerTube: 12,
      openingPieces: 12,
      closingPieces: 6,
      totalCost: 150000,
    },
  ],
  shuttleCost: 150000,
  totalExpense: 350000,
  netAmount: 50000,
  participantPayments: [],
  totalOwed: 400000,
  totalPaid: 400000,
  outstandingAmount: 0,
  closed: true,
  closedAt: '2026-12-02T12:00:00Z',
  createdAt: '2026-12-02T10:00:00Z',
  updatedAt: '2026-12-02T12:00:00Z',
}

describe('composeSessionReport', () => {
  it('combines attendance, results, rating deltas, fairness and finance without duplicating state', () => {
    const report = composeSessionReport({
      session,
      venue,
      participants,
      players,
      matches: [completedMatch],
      ratingHistories: new Map([
        ['player-1', history('player-1', 27, 28.5)],
        ['player-2', history('player-2', 27, 28.2)],
        ['player-3', history('player-3', 27, 25.7)],
        ['player-4', history('player-4', 27, 25.6)],
      ]),
      ratingHistoryComplete: true,
      finance,
      now: new Date('2026-12-02T12:00:00Z'),
    })

    expect(report.participantCount).toBe(4)
    expect(report.checkedInCount).toBe(4)
    expect(report.completedMatchCount).toBe(1)
    expect(report.matchResults[0]).toMatchObject({
      winnerTeam: 'A',
      teamAScore: 21,
      teamBScore: 18,
    })
    expect(report.matchResults[0].teamA).toEqual(['#1 An', '#2 Bình'])
    expect(report.ratingChanges[0]).toMatchObject({
      displayName: 'An',
      ratedMatchCount: 1,
      beforeRating: 27,
      afterRating: 28.5,
      delta: 1.5,
    })
    expect(report.fairness.players).toHaveLength(4)
    expect(report.finance?.shuttleCost).toBe(150000)
  })

  it('keeps missing rating or finance evidence explicit instead of inventing values', () => {
    const report = composeSessionReport({
      session,
      venue,
      participants,
      players,
      matches: [completedMatch],
      ratingHistories: new Map(),
      ratingHistoryComplete: false,
      finance: null,
      now: new Date('2026-12-02T12:00:00Z'),
    })

    expect(report.ratingHistoryComplete).toBe(false)
    expect(report.ratingChanges.every((item) => item.delta === null)).toBe(true)
    expect(report.finance).toBeNull()
  })
})
