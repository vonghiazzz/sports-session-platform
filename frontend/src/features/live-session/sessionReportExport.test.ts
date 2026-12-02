import { expect, it } from 'vitest'
import type { SessionReport } from './sessionReportModel'
import { buildSessionReportCsv } from './sessionReportExport'

it('exports one broad session CSV with attendance, results, rating, fairness and finance sections', () => {
  const report: SessionReport = {
    sessionId: 'session-1',
    title: 'Tối thứ tư, nhóm A',
    venueName: 'Sân A',
    status: 'COMPLETED',
    plannedStartAt: '2026-12-02T10:00:00Z',
    startedAt: '2026-12-02T10:00:00Z',
    completedAt: '2026-12-02T12:00:00Z',
    participantCount: 1,
    checkedInCount: 1,
    notCheckedInCount: 0,
    leftCount: 0,
    completedMatchCount: 1,
    cancelledMatchCount: 0,
    playingMatchCount: 0,
    attendance: [
      {
        sessionParticipantId: 'participant-1',
        participantCode: 1,
        displayName: 'An',
        checkedIn: true,
        status: 'WAITING',
        completedMatches: 1,
      },
    ],
    matchResults: [
      {
        matchId: 'match-1',
        completedAt: '2026-12-02T10:30:00Z',
        teamA: ['#1 An', '#2 Bình'],
        teamB: ['#3 Chi', '#4 Dũng'],
        winnerTeam: 'A',
        teamAScore: 21,
        teamBScore: 18,
      },
    ],
    ratingChanges: [
      {
        sessionParticipantId: 'participant-1',
        participantCode: 1,
        displayName: 'An',
        ratedMatchCount: 1,
        beforeRating: 27,
        afterRating: 28.5,
        delta: 1.5,
      },
    ],
    ratingHistoryComplete: true,
    fairness: {
      eligiblePlayerCount: 1,
      matchCountMin: 1,
      matchCountMax: 1,
      matchCountSpread: 0,
      waitP50Minutes: 5,
      waitP95Minutes: 5,
      workloadBalanceScore: null,
      waitBalanceScore: null,
      diversityScore: 100,
      fairnessScore: null,
      players: [
        {
          sessionParticipantId: 'participant-1',
          participantCode: 1,
          displayName: 'An',
          matchesPlayed: 1,
          estimatedMinutesPlayed: 20,
          estimatedTotalWaitingMinutes: 5,
          estimatedAverageWaitingMinutes: 5,
          waitIntervalCount: 1,
          uniqueTeammates: 1,
          uniqueOpponents: 2,
          repeatedTeammateCount: 0,
          repeatedOpponentCount: 0,
        },
      ],
      methodology: 'derived',
    },
    finance: {
      sessionId: 'session-1',
      maleCount: 1,
      maleFeePerPerson: 100000,
      maleRevenue: 100000,
      femaleCount: 0,
      femaleFeePerPerson: 0,
      femaleRevenue: 0,
      participantRevenue: 100000,
      courtCount: 1,
      courtHours: 1,
      courtHourlyRate: 50000,
      courtCost: 50000,
      shuttleItems: [],
      shuttleCost: 0,
      totalExpense: 50000,
      netAmount: 50000,
      createdAt: null,
      updatedAt: null,
    },
  }

  const csv = buildSessionReportCsv(report)

  expect(csv.startsWith('\uFEFFSPORTS SESSION REPORT')).toBe(true)
  expect(csv).toContain('"Tối thứ tư, nhóm A"')
  expect(csv).toContain('ATTENDANCE')
  expect(csv).toContain('MATCH_RESULTS')
  expect(csv).toContain('RATING_CHANGES')
  expect(csv).toContain('FAIR_PLAY')
  expect(csv).toContain('FINANCE')
  expect(csv).toContain('SHUTTLE_USAGE')
})
