import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import type { PlayerResponse } from '../../api/contracts'
import { getPlayer, updatePlayerSkillLevel } from '../../api/playerApi'
import { HttpError } from '../../api/http'
import { ParticipantSkillEditor } from './ParticipantSkillEditor'

vi.mock('../../api/playerApi', () => ({ getPlayer: vi.fn(), updatePlayerSkillLevel: vi.fn() }))
const time = '2026-12-07T00:00:00Z'
const player: PlayerResponse = {
  id: 'player-1', playerCode: 'P1', displayName: 'Test', phoneLast4: null, createdAt: time, updatedAt: time,
  sportProfiles: [{ id: 'profile-1', sport: 'BADMINTON', skillLevel: 'WEAK', createdAt: time, updatedAt: time,
    rating: { ratingValue: 15, uncertainty: 8, ratedMatches: 0, ratingBasis: 'INITIAL_PRIOR', ratingAlgorithmVersion: null } }],
}
const saved = { ...player, sportProfiles: [{ ...player.sportProfiles[0], skillLevel: 'GOOD' as const }] }
function mount(skill: 'WEAK' | null = 'WEAK', disabled = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  client.setQueryData(['players'], [player])
  render(<QueryClientProvider client={client}><ParticipantSkillEditor playerId={player.id} currentSkill={skill} disabled={disabled} /></QueryClientProvider>)
  return client
}
function choose() {
  fireEvent.click(screen.getByRole('button', { name: 'Sửa trình' }))
  fireEvent.change(screen.getByLabelText('Trình độ'), { target: { value: 'GOOD' } })
}
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(getPlayer).mockResolvedValue(player)
  vi.mocked(updatePlayerSkillLevel).mockResolvedValue(saved)
})
it('does not write on cancel or before Save; uses all 14 canonical ranks', () => {
  mount()
  choose()
  expect(screen.getAllByRole('option')).toHaveLength(14)
  fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))
  expect(updatePlayerSkillLevel).not.toHaveBeenCalled()
})
it('uses stable Player ID, explicit false recalibration and confirmed roster cache', async () => {
  const client = mount()
  choose()
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(updatePlayerSkillLevel).toHaveBeenCalledExactlyOnceWith('player-1', 'BADMINTON', { skillLevel: 'GOOD', recalibrateRating: false }))
  expect(await screen.findByText('Đã cập nhật trình độ người chơi.')).toBeVisible()
  expect(client.getQueryData(['players'])).toEqual([saved])
})
it('blocks a stale edit after reading the authoritative profile', async () => {
  vi.mocked(getPlayer).mockResolvedValue(saved)
  mount()
  choose()
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  expect(await screen.findByText(/Trình hiện tại đã thay đổi/)).toBeVisible()
  expect(updatePlayerSkillLevel).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Hủy' })).toBeEnabled()
})
it('blocks blind repeat after ambiguous failure until read-back succeeds', async () => {
  vi.mocked(getPlayer).mockResolvedValueOnce(player).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(saved)
  vi.mocked(updatePlayerSkillLevel).mockRejectedValueOnce(new HttpError(503, 'unavailable'))
  mount()
  choose()
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  const check = await screen.findByRole('button', { name: 'Kiểm tra lại dữ liệu' })
  expect(screen.getByRole('button', { name: 'Lưu' })).toBeDisabled()
  await waitFor(() => expect(check).toBeEnabled())
  fireEvent.click(check)
  expect(await screen.findByText(/Đã xác nhận trình độ mới/)).toBeVisible()
  expect(updatePlayerSkillLevel).toHaveBeenCalledTimes(1)
})
it('first assessment from an empty profile sends known level and false, then accepts server result', async () => {
  const unassessed = { ...player, sportProfiles: [] }
  vi.mocked(getPlayer).mockResolvedValue(unassessed)
  const client = mount(null)
  client.setQueryData(['players'], [unassessed])
  fireEvent.click(screen.getByRole('button', { name: 'Chọn trình' }))
  expect(screen.getByLabelText('Trình độ')).toHaveValue('')
  expect(screen.getByRole('button', { name: 'Lưu' })).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Trình độ'), { target: { value: 'GOOD' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(updatePlayerSkillLevel).toHaveBeenCalledExactlyOnceWith('player-1', 'BADMINTON', { skillLevel: 'GOOD', recalibrateRating: false }))
  expect(await screen.findByText('Đã cập nhật trình độ người chơi.')).toBeVisible()
  expect(client.getQueryData(['players'])).toEqual([saved])
})
it('blocks edit during PLAYING pending B/F policy', () => {
  mount('WEAK', true)
  expect(screen.getByRole('button', { name: 'Sửa trình' })).toBeDisabled()
})

it('does not write after an invalid identity read', async () => {
  vi.mocked(getPlayer).mockResolvedValue({ ...player, id: 'other' })
  mount()
  choose()
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  expect(await screen.findByText(/Không thể kiểm tra trình hiện tại/)).toBeVisible()
  expect(updatePlayerSkillLevel).not.toHaveBeenCalled()
})
it('known 409 conflict leaves the editor available for a safe re-read and retry', async () => {
  vi.mocked(updatePlayerSkillLevel).mockRejectedValueOnce(new HttpError(409, 'Conflict'))
  mount()
  choose()
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(updatePlayerSkillLevel).toHaveBeenCalledTimes(1))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Lưu' })).toBeEnabled())
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(updatePlayerSkillLevel).toHaveBeenCalledTimes(2))
  expect(getPlayer).toHaveBeenCalledTimes(2)
})
