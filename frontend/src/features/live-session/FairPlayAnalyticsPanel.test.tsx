import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { MatchResponse, PlayerResponse, SessionParticipantResponse } from '../../api/contracts'
import { FairPlayAnalyticsPanel } from './FairPlayAnalyticsPanel'

const participants: SessionParticipantResponse[] = ['A', 'B', 'C', 'D'].map((name, index) => ({
  id: `p-${name}`,
  sessionId: 'session-1',
  playerId: `player-${name}`,
  participantCode: index + 1,
  buddyPairId: null,
  status: 'WAITING',
  joinedAt: '2026-12-02T08:00:00Z',
  checkedInAt: '2026-12-02T08:00:00Z',
  waitingSince: '2026-12-02T08:30:00Z',
  pausedAt: null,
  totalPausedSeconds: 0,
  leftAt: null,
  version: 0,
  createdAt: '2026-12-02T08:00:00Z',
  updatedAt: '2026-12-02T08:30:00Z',
}))

const players: PlayerResponse[] = ['A', 'B', 'C', 'D'].map((name, index) => ({
  id: `player-${name}`,
  playerCode: `P${index + 1}`,
  displayName: `Player ${name}`,
  sportProfiles: [],
  createdAt: '2026-12-02T08:00:00Z',
  updatedAt: '2026-12-02T08:00:00Z',
}))

const match: MatchResponse = {
  id: 'match-1',
  sessionId: 'session-1',
  sessionCourtId: 'court-1',
  status: 'COMPLETED',
  source: 'MANUAL',
  winnerTeam: 'A',
  teamAScore: 21,
  teamBScore: 18,
  resultVersion: 1,
  participants: [
    { sessionParticipantId: 'p-A', teamSide: 'A', teamSlot: 1 },
    { sessionParticipantId: 'p-B', teamSide: 'A', teamSlot: 2 },
    { sessionParticipantId: 'p-C', teamSide: 'B', teamSlot: 1 },
    { sessionParticipantId: 'p-D', teamSide: 'B', teamSlot: 2 },
  ],
  createdAt: '2026-12-02T08:10:00Z',
  startedAt: '2026-12-02T08:10:00Z',
  completedAt: '2026-12-02T08:30:00Z',
  cancelledAt: null,
  updatedAt: '2026-12-02T08:30:00Z',
  version: 1,
}

it('renders session fairness KPIs and per-player workload rows', () => {
  render(
    <FairPlayAnalyticsPanel
      participants={participants}
      players={players}
      matches={[match]}
      now={new Date('2026-12-02T09:00:00Z')}
    />,
  )

  expect(screen.getByRole('heading', { name: 'Công bằng & tải chơi' })).toBeVisible()
  expect(screen.getByText('Điểm công bằng')).toBeVisible()
  expect(screen.getByText('Cân bằng tải chơi')).toBeVisible()
  expect(screen.getByText('Chênh lệch số trận')).toBeVisible()
  expect(screen.getByText('Chờ ước tính P95')).toBeVisible()
  expect(screen.getByText('#1 Player A')).toBeVisible()
  expect(screen.getByText('#4 Player D')).toBeVisible()
  expect(screen.getAllByText('1').length).toBeGreaterThan(0)
  expect(screen.getByText('Cách tính và giới hạn dữ liệu')).toBeVisible()
  expect(screen.queryByText(/Fairness score|workload|check-in|unique/)).not.toBeInTheDocument()
})
