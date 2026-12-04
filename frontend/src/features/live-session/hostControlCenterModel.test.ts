import { describe, expect, it } from 'vitest'
import type {
  MatchPlanResponse,
  SessionFinanceResponse,
  TurnCallResponse,
} from '../../api/contracts'
import type { LiveSessionModel } from './liveSessionModel'
import { composeHostControlCenterSummary } from './hostControlCenterModel'

const waiting = (id: string, duration: string): LiveSessionModel['waitingParticipants'][number] => ({
  sessionParticipantId: id,
  participantCode: Number(id.slice(-1)),
  buddyPairId: null,
  displayName: `Player ${id}`,
  status: 'WAITING',
  skillLevel: 'INTERMEDIATE',
  skillLabel: 'Trung bình',
  waitingSince: `2026-12-02T0${id.slice(-1)}:00:00Z`,
  waitingDuration: duration,
  dataUnavailable: false,
  completedMatchCount: 0,
  plannedMatchCount: 0,
  planningLabel: null,
})

const model = {
  header: {
    title: 'Session', venueName: 'Venue', venueLocation: null,
    status: 'IN_PROGRESS', sport: 'BADMINTON', matchFormat: 'DOUBLES',
    plannedStartAtLabel: 'start', plannedEndAtLabel: 'end', startedAtLabel: 'start',
  },
  courts: [
    {
      sessionCourtId: 'court-1', name: 'Sân 1', status: 'PLAYING', dataUnavailable: false,
      activeMatch: {
        id: 'match-1', sessionCourtId: 'court-1', status: 'PLAYING', source: 'MANUAL',
        sourceLabel: 'Thủ công', courtName: 'Sân 1', teamA: [], teamB: [],
        createdAtLabel: 'now', startedAtLabel: 'now', elapsedLabel: '5 phút',
      },
    },
    { sessionCourtId: 'court-2', name: 'Sân 2', status: 'AVAILABLE', activeMatch: null, dataUnavailable: false },
    { sessionCourtId: 'court-3', name: 'Sân 3', status: 'UNAVAILABLE', activeMatch: null, dataUnavailable: false },
  ],
  waitingParticipants: [waiting('p1', '20 phút'), waiting('p2', '10 phút'), waiting('p3', '5 phút'), waiting('p4', '2 phút')],
  registeredParticipants: [], pausedParticipants: [], playingParticipants: [], leftParticipants: [],
  participantCount: 4, createdMatches: [], resolvedMatchCount: 0, warnings: [],
} satisfies LiveSessionModel

const plan = (id: string, status: MatchPlanResponse['status'], position: number | null, court: string, createdAt: string): MatchPlanResponse => ({
  id, sessionId: 'session-1', sessionCourtId: court, source: 'MANUAL', status,
  queuePosition: position, startedMatchId: null, participants: [], createdAt,
  startedAt: null, cancelledAt: null, updatedAt: createdAt, version: 0,
})

const finance = {
  sessionId: 'session-1', maleCount: 1, maleFeePerPerson: 100000, maleRevenue: 100000,
  femaleCount: 1, femaleFeePerPerson: 80000, femaleRevenue: 80000,
  participantRevenue: 180000, courtCount: 1, courtHours: 2, courtHourlyRate: 50000,
  courtCost: 100000, shuttleItems: [], shuttleCost: 0, totalExpense: 100000,
  netAmount: 80000, createdAt: null, updatedAt: null,
} satisfies SessionFinanceResponse

it('summarizes courts, queue, waiting exceptions, turn calls and finance', () => {
  const calls: TurnCallResponse[] = [
    { id: 'c1', matchId: 'match-1', sessionParticipantId: 'p1', playerDisplayName: 'P1', courtName: 'Sân 1', status: 'NOT_ACKNOWLEDGED', createdAt: '2026-12-02T00:00:00Z', acknowledgedAt: null, arrivedAt: null, expiresAt: '2026-12-02T00:01:00Z', reminderCount: 0 },
    { id: 'c2', matchId: 'match-1', sessionParticipantId: 'p2', playerDisplayName: 'P2', courtName: 'Sân 1', status: 'OVERDUE', createdAt: '2026-12-02T00:00:00Z', acknowledgedAt: null, arrivedAt: null, expiresAt: '2026-12-02T00:01:00Z', reminderCount: 1 },
    { id: 'c3', matchId: 'm1', sessionParticipantId: 'p3', playerDisplayName: 'P3', courtName: 'Sân 1', status: 'ACKNOWLEDGED', createdAt: '2026-12-02T00:00:00Z', acknowledgedAt: '2026-12-02T00:00:05Z', arrivedAt: null, expiresAt: '2026-12-02T00:01:00Z', reminderCount: 0 },
  ]
  const summary = composeHostControlCenterSummary(
    model,
    [
      plan('q2', 'QUEUED', 2, 'court-1', '2026-12-02T00:02:00Z'),
      plan('q1', 'QUEUED', 1, 'court-2', '2026-12-02T00:03:00Z'),
      plan('planned', 'PLANNED', null, 'court-2', '2026-12-02T00:04:00Z'),
    ],
    calls,
    finance,
  )

  expect(summary.activeCourtCount).toBe(1)
  expect(summary.availableCourtCount).toBe(1)
  expect(summary.unavailableCourtCount).toBe(1)
  expect(summary.currentMatches).toEqual([{ matchId: 'match-1', courtName: 'Sân 1' }])
  expect(summary.callingMatches).toHaveLength(2)
  expect(summary.callingMatches).toContainEqual(expect.objectContaining({
    matchId: 'match-1',
    acknowledgedCount: 0,
    totalCount: 2,
  }))
  expect(summary.callingMatches).toContainEqual(expect.objectContaining({
    matchId: 'm1',
    acknowledgedCount: 1,
    totalCount: 1,
  }))
  expect(summary.nextQueuedMatch).toEqual({ planId: 'q1', courtName: 'Sân 2', queuePosition: 1 })
  expect(summary.plannedMatchCount).toBe(1)
  expect(summary.waitingCount).toBe(4)
  expect(summary.longestWaiting.map((person) => person.sessionParticipantId)).toEqual(['p1', 'p2', 'p3'])
  expect(summary.unacknowledgedTurnCalls).toHaveLength(0)
  expect(summary.overdueTurnCallCount).toBe(0)
  expect(summary.finance?.netAmount).toBe(80000)
})

describe('control center empty states', () => {
  it('keeps missing finance/queue optional and does not invent data', () => {
    const summary = composeHostControlCenterSummary(
      { ...model, courts: [], waitingParticipants: [] },
      [],
      undefined,
      undefined,
    )
    expect(summary.nextQueuedMatch).toBeNull()
    expect(summary.finance).toBeNull()
    expect(summary.unacknowledgedTurnCalls).toEqual([])
    expect(summary.longestWaiting).toEqual([])
  })
})
