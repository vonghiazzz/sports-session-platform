import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { PlayerResponse } from '../../api/contracts'
import { BulkRosterImport } from './BulkRosterImport'

const existing: PlayerResponse = {
  id: 'existing', playerCode: 'P000001', displayName: 'Test An',
  phoneLast4: '1234', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  sportProfiles: [{ id: 'profile', sport: 'BADMINTON', skillLevel: 'INTERMEDIATE',
    rating: { ratingValue: 27, uncertainty: 8, ratedMatches: 0, ratingBasis: 'INITIAL_PRIOR', ratingAlgorithmVersion: null },
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }],
}
function arrange(roster: readonly PlayerResponse[] = [existing]) {
  const createPlayer = vi.fn(async (request: import('./draftWorkspace').DraftPlayerRequest): Promise<PlayerResponse | null> => ({
    ...existing, id: request.displayName, displayName: request.displayName,
  }))
  const refreshPlayers = vi.fn(async () => roster)
  const onSelect = vi.fn()
  render(<BulkRosterImport players={roster} disabled={false} refreshPlayers={refreshPlayers} createPlayer={createPlayer} onSelect={onSelect} onBusy={vi.fn()} />)
  return { user: userEvent.setup(), createPlayer, refreshPlayers, onSelect }
}
async function analyze(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.click(screen.getByRole('button', { name: '+ Thêm nhanh nhiều người chơi' }))
  await user.click(screen.getByLabelText('Danh sách tên và trình độ (mỗi người một dòng)'))
  await user.paste(text)
  await user.click(screen.getByRole('button', { name: 'Kiểm tra danh sách' }))
}
describe('BulkRosterImport', () => {
  it('reuses existing UUID without changing skill and creates only reviewed new rows', async () => {
    const { user, createPlayer, onSelect } = arrange()
    await analyze(user, '1 Test An Y\n2 Test Mới TBY\n3 Test Thiếu\n4 Test Lạ Y++')
    const apply = screen.getByRole('button', { name: 'Thêm danh sách vào phiên' })
    expect(apply).toBeDisabled()
    expect(screen.getByText(/Giữ trình hiện tại: TB/)).toBeVisible()
    await user.selectOptions(screen.getByLabelText('Trình mặc định cho người mới chưa ghi trình'), 'WEAK')
    await user.click(screen.getByRole('button', { name: 'Áp dụng cho dòng thiếu trình' }))
    expect(apply).toBeDisabled()
    await user.selectOptions(screen.getByLabelText('Trình dòng 4'), 'WEAK_PLUS')
    await user.click(apply)
    expect(await screen.findByText(/Đã chọn 4 người chơi từ danh sách/)).toBeVisible()
    expect(createPlayer).toHaveBeenCalledTimes(3)
    expect(createPlayer).toHaveBeenNthCalledWith(1, { displayName: 'Test Mới', sport: 'BADMINTON', skillLevel: 'LOWER_INTERMEDIATE' })
    expect(onSelect).toHaveBeenCalledWith(existing)
    expect(apply).toBeDisabled()
  })
  it('does not report success if saving the selected existing player fails', async () => {
    const { user, onSelect, createPlayer } = arrange()
    onSelect.mockReturnValue(false)
    await analyze(user, 'Test An Y')
    await user.click(screen.getByRole('button', { name: 'Thêm danh sách vào phiên' }))
    expect(await screen.findByText(/Không lưu được lựa chọn ở dòng 1/)).toBeVisible()
    expect(createPlayer).not.toHaveBeenCalled()
    expect(screen.queryByText(/Đã chọn 1 người chơi từ danh sách/)).not.toBeInTheDocument()
  })

  it('requires explicit selection when multiple profiles share a name', async () => {
    const other = { ...existing, id: 'other', playerCode: 'P000002' }
    const { user, createPlayer, onSelect } = arrange([existing, other])
    await analyze(user, 'Test An Y')
    const apply = screen.getByRole('button', { name: 'Thêm danh sách vào phiên' })
    expect(apply).toBeDisabled()
    await user.selectOptions(screen.getByLabelText('Hồ sơ dòng 1'), 'id:other')
    await user.click(apply)
    expect(await screen.findByText(/Đã chọn 1 người chơi từ danh sách/)).toBeVisible()
    expect(onSelect).toHaveBeenCalledWith(other)
    expect(createPlayer).not.toHaveBeenCalled()
  })
  it('stops after a failed creation, retains earlier success and never automatically retries', async () => {
    const { user, createPlayer, onSelect } = arrange()
    createPlayer.mockResolvedValueOnce(null)
    await analyze(user, 'Test An\nTest Mới Y\nTest Sau TB')
    await user.click(screen.getByRole('button', { name: 'Thêm danh sách vào phiên' }))
    expect(await screen.findByText(/Đã dừng tại dòng 2/)).toBeVisible()
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(createPlayer).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Thêm danh sách vào phiên' })).toBeDisabled()
  })
  it('requires review if a matching profile appears after analysis', async () => {
    const { user, createPlayer, refreshPlayers } = arrange([])
    await analyze(user, 'Test An Y')
    refreshPlayers.mockResolvedValueOnce([existing])
    await user.click(screen.getByRole('button', { name: 'Thêm danh sách vào phiên' }))
    expect(await screen.findByText(/Danh sách đã thay đổi/)).toBeVisible()
    expect(createPlayer).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Hồ sơ dòng 1')).toHaveValue('id:existing')
  })
})

it('stages a name-only row without inventing skill', async () => {
  const { user, createPlayer } = arrange([])
  await analyze(user, 'Nguyen Van C')
  await user.click(screen.getByRole('button', { name: 'Thêm danh sách vào phiên' }))
  expect(await screen.findByText(/Đã chọn 1 người chơi từ danh sách/)).toBeVisible()
  expect(createPlayer).toHaveBeenCalledExactlyOnceWith({ displayName: 'Nguyen Van C', sport: 'BADMINTON', skillLevel: null })
})

it('reuses an existing profileless Player with no create request', async () => {
  const unknown = { ...existing, sportProfiles: [] }
  const { user, createPlayer, onSelect } = arrange([unknown])
  await analyze(user, 'Test An')
  await user.click(screen.getByRole('button', { name: 'Thêm danh sách vào phiên' }))
  expect(await screen.findByText(/Đã chọn 1 người chơi từ danh sách/)).toBeVisible()
  expect(onSelect).toHaveBeenCalledWith(unknown)
  expect(createPlayer).not.toHaveBeenCalled()
})
