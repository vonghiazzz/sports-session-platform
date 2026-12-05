import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import type { MatchPlanResponse, MatchResponse } from '../../api/contracts'
import { createLiveSessionInput } from '../../test/liveSessionFixtures'
import { composeLiveSessionModel } from './liveSessionModel'
import { MatchPlanHistory } from './MatchPlanHistory'
import { indexHistoryMatches, linkedHistoryMatch, projectHistoryResult, unlinkedCompletedHistoryMatches } from './matchPlanHistoryResult'

const { execute } = vi.hoisted(() => ({ execute: vi.fn(async () => true) }))
vi.mock('./useMatchPlanActions', () => ({
  useMatchPlanActions: () => ({ execute, isPending: false, pendingAction: null, errorMessage: null }),
  useCreateMatchPlan: () => ({ execute, isPending: false, errorMessage: null }),
  useCreatePlannedMatchPlan: () => ({ execute, isPending: false, errorMessage: null }),
}))
vi.mock('./useManualMatchActions', () => ({
  useMatchLifecycleActions: () => ({ execute, isPending: false, pendingAction: null, errorMessage: null }),
}))

const fixture = createLiveSessionInput()
const sessionId = fixture.session.id
const model = composeLiveSessionModel({
  ...fixture,
  participants: fixture.participants.map(p => ({ ...p, status: 'WAITING', waitingSince: fixture.session.createdAt })),
  players: fixture.players.map((p, i) => i < 2 ? { ...p, displayName: 'Trùng tên' } : p),
})
const participants = model.waitingParticipants
const participantById = new Map(participants.map(p => [p.sessionParticipantId, p]))
const created = fixture.matches.find(m => m.status === 'CREATED')!
const match: MatchResponse = {
  ...created, id: 'real-match', status: 'COMPLETED', winnerTeam: 'B',
  startedAt: created.createdAt, completedAt: created.updatedAt, resultVersion: 1,
  teamAScore: 0, teamBScore: 21,
  participants: created.participants.map(p => p.teamSide === 'B' && p.teamSlot === 2
    ? { ...p, sessionParticipantId: 'participant-5' } : p),
}
const plan: MatchPlanResponse = {
  id: 'plan', sessionId, sessionCourtId: created.sessionCourtId, source: 'MANUAL',
  status: 'STARTED', queuePosition: null, startedMatchId: match.id,
  participants: created.participants.map((p, i) => ({ ...p, id: 'assignment-' + i })),
  createdAt: created.createdAt, startedAt: created.createdAt, cancelledAt: null,
  updatedAt: created.updatedAt, version: 1,
}

function view(plans: readonly MatchPlanResponse[], matches: readonly MatchResponse[], createdMatches = model.createdMatches) {
  return <MatchPlanHistory sessionId={sessionId} sessionStatus="IN_PROGRESS" courts={model.courts}
    participants={participants} plans={plans} matches={matches} createdMatches={createdMatches}
    unlinkedCompletedMatches={unlinkedCompletedHistoryMatches(sessionId, plans, matches)}
    onClose={vi.fn()} />
}
const resultRegion = () => screen.getByRole('region', { name: 'Kết quả trận thực tế' })

beforeEach(() => { execute.mockClear() })

it('shows the authoritative B win, legitimate zero, and replacement instead of the planned player', () => {
  render(view([plan], [match], []))
  const result = within(resultRegion())
  expect(result.getByText('Đội B — Thắng')).toBeVisible()
  expect(result.getByText('Đội A — Thua')).toBeVisible()
  expect(result.getByText('Tỷ số A–B: 0–21')).toBeVisible()
  expect(result.getByText('#5 Giang Vo')).toBeVisible()
  expect(result.queryByText('#4 Dung Pham')).not.toBeInTheDocument()
  expect(screen.getByText('Đội hình đã sắp')).toBeVisible()
  expect(result.getByText('#1 Trùng tên')).toBeVisible()
  expect(result.getByText('#2 Trùng tên')).toBeVisible()
  expect(execute).not.toHaveBeenCalled()
})

it('updates a linked plan to A win without requiring a score', () => {
  const rendered = render(view([plan], [{ ...match, status: 'PLAYING', winnerTeam: null }], []))
  expect(screen.getByText('Trận thực tế chưa có kết quả')).toBeVisible()
  rendered.rerender(view([plan], [{ ...match, winnerTeam: 'A', teamAScore: null, teamBScore: null }], []))
  expect(within(resultRegion()).getByText('Đội A — Thắng')).toBeVisible()
  expect(within(resultRegion()).getByText('Đội B — Thua')).toBeVisible()
  expect(within(resultRegion()).getByText('Chưa nhập tỷ số')).toBeVisible()
  expect(screen.queryByText(/0–0/)).not.toBeInTheDocument()
})

it.each([[21, null], [null, 0], [0, 0], [21, 0]] as const)('does not invent or display an invalid paired score (%s, %s)', (a, b) => {
  render(view([plan], [{ ...match, teamAScore: a, teamBScore: b }], []))
  expect(within(resultRegion()).getByText('Đội B — Thắng')).toBeVisible()
  expect(within(resultRegion()).getByText('Tỷ số không đầy đủ hoặc không hợp lệ')).toBeVisible()
  expect(screen.queryByText(/Tỷ số A–B:/)).not.toBeInTheDocument()
})

it.each(['CREATED', 'PLAYING', 'CANCELLED'] as const)('does not assign a winner to %s even if stale score fields exist', status => {
  render(view([plan], [{ ...match, status }], []))
  expect(screen.queryByRole('region', { name: 'Kết quả trận thực tế' })).not.toBeInTheDocument()
  expect(screen.getByText(status === 'CANCELLED' ? 'Trận thực tế đã hủy' : 'Trận thực tế chưa có kết quả')).toBeVisible()
})

it('never links by identical lineup or names; shows unlinked completed match separately', () => {
  render(view([{ ...plan, startedMatchId: 'missing' }], [match], []))
  expect(screen.getByText('Chưa xác định được trận thực tế liên kết')).toBeVisible()
  expect(screen.getByText('Chưa liên kết kế hoạch sắp trận')).toBeVisible()
  expect(screen.getAllByRole('region', { name: 'Kết quả trận thực tế' })).toHaveLength(1)
})

it('rejects foreign and ambiguous match IDs or unresolved rosters', () => {
  expect(linkedHistoryMatch(sessionId, plan, indexHistoryMatches(sessionId, [{ ...match, sessionId: 'other' }]))).toBeNull()
  expect(linkedHistoryMatch(sessionId, plan, indexHistoryMatches(sessionId, [match, match]))).toBeNull()
  expect(projectHistoryResult({ ...match, participants: match.participants.slice(0, 3) }, participantById)).toBeNull()
  expect(projectHistoryResult({ ...match, winnerTeam: null }, participantById)).toBeNull()
  expect(projectHistoryResult(match, new Map())).toBeNull()
  expect(unlinkedCompletedHistoryMatches(sessionId, [plan], [match])).toEqual([])
})

it('retains plan enqueue, start, editing and direct-created start controls', async () => {
  const planned = { ...plan, status: 'PLANNED' as const, startedMatchId: null }
  const queued = { ...planned, id: 'queued', status: 'QUEUED' as const, queuePosition: 1 }
  render(view([planned, queued], [match]))
  const cards = screen.getAllByRole('article')
  const first = within(cards[0])
  fireEvent.click(first.getByRole('button', { name: 'Thêm vào hàng đợi' }))
  expect(execute).toHaveBeenCalledWith({ type: 'ENQUEUE' })
  fireEvent.click(first.getByRole('button', { name: /^Bắt đầu$/ }))
  expect(execute).toHaveBeenCalledWith({ type: 'START' })
  fireEvent.click(first.getByRole('button', { name: 'Sửa 4 người' }))
  fireEvent.change(first.getByLabelText('Đội B — Vị trí 2'), { target: { value: 'participant-5' } })
  expect(first.getByRole('button', { name: 'Lưu thay đổi' })).toBeEnabled()
  await act(async () => { fireEvent.click(first.getByRole('button', { name: 'Lưu thay đổi' })) })
  expect(execute).toHaveBeenCalledWith({ type: 'EDIT', request: { participants: planned.participants.map(p => ({ sessionParticipantId: p.teamSide === 'B' && p.teamSlot === 2 ? 'participant-5' : p.sessionParticipantId, teamSide: p.teamSide, teamSlot: p.teamSlot })) } })
  expect(within(cards[1]).getByRole('button', { name: /^Bắt đầu$/ })).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Bắt đầu trận' })).toBeEnabled()
})
