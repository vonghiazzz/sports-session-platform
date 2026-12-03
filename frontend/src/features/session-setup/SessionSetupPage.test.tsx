import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { listDrafts, readDraft } from './draftWorkspace'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PropsWithChildren } from 'react'
import type { CourtResponse, PlayerResponse, VenueResponse } from '../../api/contracts'
import { SessionSetupPage } from './SessionSetupPage'
import { useSessionSetupData } from './useSessionSetupData'
import { useSessionSetupExecution } from './useSessionSetupExecution'

vi.mock('./useSessionSetupData')
vi.mock('./useSessionSetupExecution')

const createVenueMock = vi.fn()
const createCourtMock = vi.fn()
const createPlayerMock = vi.fn()
const retryVenuesMock = vi.fn()
const retryCourtsMock = vi.fn()
const retryPlayersMock = vi.fn()
const executeMock = vi.fn()

const venues: readonly VenueResponse[] = [
  {
    id: 'venue-1',
    name: 'Nhà thi đấu A',
    locationText: 'Quận 1',
    active: true,
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
  },
  {
    id: 'venue-2',
    name: 'Nhà thi đấu B',
    locationText: null,
    active: true,
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
  },
]

const courts: readonly CourtResponse[] = [
  {
    id: 'court-1',
    venueId: 'venue-1',
    name: 'Sân 1',
    sport: 'BADMINTON',
    active: true,
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
  },
  {
    id: 'court-2',
    venueId: 'venue-1',
    name: 'Sân 2',
    sport: 'BADMINTON',
    active: true,
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
  },
]

const players: readonly PlayerResponse[] = [
  {
    id: 'player-1',
    playerCode: 'P000001',
    displayName: 'Nguyễn An',
    sportProfiles: [
      {
        id: 'profile-1',
        sport: 'BADMINTON',
        skillLevel: 'INTERMEDIATE_PLUS',
        rating: {
          ratingValue: 31,
          uncertainty: 8.333333333,
          ratedMatches: 0,
          ratingBasis: 'INITIAL_PRIOR',
          ratingAlgorithmVersion: null,
        },
        createdAt: '2026-09-01T00:00:00Z',
        updatedAt: '2026-09-01T00:00:00Z',
      },
    ],
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
  },
  {
    id: 'player-2',
    playerCode: 'P000002',
    displayName: 'Trần Bình',
    sportProfiles: [
      {
        id: 'profile-2',
        sport: 'BADMINTON',
        skillLevel: 'WEAK',
        rating: {
          ratingValue: 15,
          uncertainty: 8.333333333,
          ratedMatches: 0,
          ratingBasis: 'INITIAL_PRIOR',
          ratingAlgorithmVersion: null,
        },
        createdAt: '2026-09-01T00:00:00Z',
        updatedAt: '2026-09-01T00:00:00Z',
      },
    ],
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
  },
]

function arrangeHooks(
  availablePlayers: readonly PlayerResponse[] = players,
  errors: {
    readonly venues?: boolean
    readonly courts?: boolean
    readonly players?: boolean
    readonly venuesRetrying?: boolean
    readonly courtsRetrying?: boolean
    readonly playersRetrying?: boolean
  } = {},
) {
  vi.mocked(useSessionSetupData).mockImplementation((venueId) => ({
    venues,
    players: availablePlayers,
    courts: venueId === 'venue-1' ? courts : [],
    venuesLoading: false,
    playersLoading: false,
    courtsLoading: false,
    venuesError: errors.venues ?? false,
    playersError: errors.players ?? false,
    courtsError: errors.courts ?? false,
    venuesRetrying: errors.venuesRetrying ?? false,
    playersRetrying: errors.playersRetrying ?? false,
    courtsRetrying: errors.courtsRetrying ?? false,
    retryVenues: retryVenuesMock,
    retryPlayers: retryPlayersMock,
    retryCourts: retryCourtsMock,
    createSetupVenue: createVenueMock,
    createSetupCourt: createCourtMock,
    createSetupPlayer: createPlayerMock,
    venueCreationPending: false,
    courtCreationPending: false,
    playerCreationPending: false,
    issue: null,
    clearIssue: vi.fn(),
  }))
  vi.mocked(useSessionSetupExecution).mockReturnValue({
    execute: executeMock,
    isPending: false,
    progressMessage: null,
    sessionId: null,
    errorMessage: null,
    unknownCreateOutcome: false,
  })
}

function renderPage(draftId?: string) {
  const queryClient = new QueryClient()
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={draftId ? ['/sessions/drafts/' + draftId] : ['/']}>
          {draftId ? <Routes><Route path="/sessions/drafts/:draftId" element={children} /></Routes> : children}
        </MemoryRouter>
      </QueryClientProvider>
    )
  }
  return { user: userEvent.setup(), ...render(<SessionSetupPage />, { wrapper: Wrapper }) }
}

describe('SessionSetupPage', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.resetAllMocks()
    arrangeHooks()
  })

  it('restores a saved workspace including new venue, court and player without any API writes', async () => {
    const first = renderPage('restore-test')
    await first.user.type(screen.getByLabelText('Tiêu đề phiên'), 'Phiên nháp thứ Bảy')
    await first.user.click(screen.getByRole('button', { name: 'Thêm địa điểm vào nháp' }))
    await first.user.type(screen.getByLabelText('Tên địa điểm'), 'Địa điểm nháp')
    await first.user.click(screen.getByRole('button', { name: 'Thêm địa điểm vào nháp' }))
    await first.user.click(screen.getByRole('button', { name: 'Thêm sân vào nháp' }))
    await first.user.type(screen.getByLabelText('Tên sân'), 'Sân nháp')
    await first.user.click(screen.getByRole('button', { name: 'Thêm sân vào nháp' }))
    await first.user.click(screen.getByRole('button', { name: 'Thêm người chơi vào nháp' }))
    await first.user.type(screen.getByLabelText('Tên hiển thị'), 'Người nháp')
    await first.user.selectOptions(screen.getByLabelText('Trình độ'), 'WEAK')
    await first.user.click(screen.getByRole('button', { name: 'Thêm người chơi vào nháp' }))
    const saved = readDraft('restore-test')!
    expect(saved.venues).toHaveLength(1)
    expect(saved.courts).toHaveLength(1)
    expect(saved.players).toHaveLength(1)
    expect(createVenueMock).not.toHaveBeenCalled()
    expect(createCourtMock).not.toHaveBeenCalled()
    expect(createPlayerMock).not.toHaveBeenCalled()
    first.unmount()
    renderPage('restore-test')
    expect(screen.getByLabelText('Tiêu đề phiên')).toHaveValue('Phiên nháp thứ Bảy')
    expect(screen.getByRole('checkbox', { name: 'Sân nháp (Nháp)' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: /Nháp · Người nháp/ })).toBeChecked()
    expect(listDrafts()).toHaveLength(1)
  })

  it('never reports a saved draft when browser storage rejects the write', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    })
    const { user } = renderPage('storage-failure')
    await user.type(screen.getByLabelText('Tiêu đề phiên'), 'Không thể lưu')
    expect(screen.getByText('Chưa lưu được')).toBeVisible()
    expect(screen.getByRole('alert')).toHaveTextContent('Không thể lưu bản nháp.')
    expect(screen.queryByText('Đã lưu nháp')).not.toBeInTheDocument()
    expect(readDraft('storage-failure')).toBeNull()
    setItem.mockRestore()
  })

  it('shows useful selected values when setup sections are collapsed', async () => {
    const { user } = renderPage('summary-test')
    await user.type(screen.getByLabelText('Ngày'), '2026-09-05')
    await user.type(screen.getByLabelText('Giờ bắt đầu'), '18:00')
    await user.type(screen.getByLabelText('Giờ kết thúc'), '20:00')
    await user.selectOptions(screen.getByLabelText('Chọn địa điểm'), 'venue-1')
    await user.click(screen.getByRole('checkbox', { name: 'Sân 1' }))
    await user.click(screen.getByRole('checkbox', { name: /Nguyễn An/ }))
    await user.click(screen.getByRole('button', { name: 'Thu gọn Thông tin phiên' }))
    await user.click(screen.getByRole('button', { name: 'Thu gọn Địa điểm' }))
    await user.click(screen.getByRole('button', { name: 'Thu gọn Sân' }))
    await user.click(screen.getByRole('button', { name: 'Thu gọn Người chơi' }))
    expect(screen.getByText('2026-09-05 · 18:00–20:00')).toBeVisible()
    expect(screen.getAllByText('Nhà thi đấu A').some(element => element.classList.contains('section-disclosure-summary'))).toBe(true)
    expect(screen.getByText('1 sân đã chọn · 0 sân mới lưu tạm')).toBeVisible()
    expect(screen.getByText('1 người đã chọn · 0 hồ sơ mới lưu tạm')).toBeVisible()
  })

  it('removes staged resources from the draft without making API writes', async () => {
    const { user } = renderPage('remove-staged')
    await user.click(screen.getByRole('button', { name: 'Thêm địa điểm vào nháp' }))
    await user.type(screen.getByLabelText('Tên địa điểm'), 'Địa điểm tạm')
    await user.click(screen.getByRole('button', { name: 'Thêm địa điểm vào nháp' }))
    await user.click(screen.getByRole('button', { name: 'Thêm sân vào nháp' }))
    await user.type(screen.getByLabelText('Tên sân'), 'Sân tạm')
    await user.click(screen.getByRole('button', { name: 'Thêm sân vào nháp' }))
    await user.click(screen.getByRole('button', { name: 'Thêm người chơi vào nháp' }))
    await user.type(screen.getByLabelText('Tên hiển thị'), 'Người tạm')
    await user.selectOptions(screen.getByLabelText('Trình độ'), 'WEAK')
    await user.click(screen.getByRole('button', { name: 'Thêm người chơi vào nháp' }))
    await user.click(screen.getByRole('button', { name: 'Xóa hồ sơ tạm Người tạm' }))
    await user.click(screen.getByRole('button', { name: 'Xóa địa điểm tạm Địa điểm tạm' }))
    expect(readDraft('remove-staged')).toMatchObject({ venues: [], courts: [], players: [], venueId: '', courtIds: [], playerIds: [] })
    expect(createVenueMock).not.toHaveBeenCalled()
    expect(createCourtMock).not.toHaveBeenCalled()
    expect(createPlayerMock).not.toHaveBeenCalled()
  })

  it('paginates the filtered roster and retains exact selected IDs across pages and search', async () => {
    const roster = Array.from({ length: 45 }, (_, i) => ({
      ...players[0], id: `roster-${i + 1}`,
      playerCode: `P${String(i + 1).padStart(6, '0')}`,
      displayName: `Người chơi ${i + 1}`,
    }))
    arrangeHooks(roster)
    const { user } = renderPage()
    const list = within(screen.getByRole('region', { name: 'Người chơi' }))
    expect(list.getAllByRole('checkbox')).toHaveLength(20)
    expect(list.getByText('Hiển thị 1–20 / 45 người chơi')).toBeVisible()
    expect(list.getByRole('button', { name: 'Trước' })).toBeDisabled()
    await user.click(list.getByRole('checkbox', { name: /P000001 ·/ }))
    await user.click(list.getByRole('button', { name: 'Sau' }))
    expect(list.getByText('Trang 2 / 3')).toBeVisible()
    await user.click(list.getByRole('checkbox', { name: /P000021 ·/ }))
    await user.click(list.getByRole('button', { name: 'Sau' }))
    expect(list.getAllByRole('checkbox')).toHaveLength(5)
    expect(list.getByRole('button', { name: 'Sau' })).toBeDisabled()
    await user.type(list.getByLabelText('Tìm người chơi'), 'P000045')
    expect(list.getAllByRole('checkbox')).toHaveLength(1)
    await user.click(list.getByRole('checkbox', { name: /P000045 ·/ }))
    await user.clear(list.getByLabelText('Tìm người chơi'))
    expect(list.getByText('Trang 1 / 3')).toBeVisible()
    expect(list.getByRole('checkbox', { name: /P000001 ·/ })).toBeChecked()
    expect(list.getByText('Đã chọn 3 người chơi.')).toBeVisible()
    await user.selectOptions(list.getByLabelText('Số người chơi mỗi trang'), '10')
    expect(list.getAllByRole('checkbox')).toHaveLength(10)
    expect(list.getByText('Trang 1 / 5')).toBeVisible()
    await user.type(screen.getByLabelText('Tiêu đề phiên'), 'Phiên phân trang')
    await user.type(screen.getByLabelText('Ngày'), '2026-09-05')
    await user.type(screen.getByLabelText('Giờ bắt đầu'), '18:00')
    await user.type(screen.getByLabelText('Giờ kết thúc'), '20:00')
    await user.selectOptions(screen.getByLabelText('Chọn địa điểm'), 'venue-1')
    await user.click(screen.getByRole('checkbox', { name: 'Sân 1' }))
    await user.click(screen.getByRole('button', { name: 'Tạo và bắt đầu phiên' }))
    expect(executeMock).toHaveBeenCalledWith(expect.objectContaining({
      playerIds: ['roster-1', 'roster-21', 'roster-45'],
    }))
  })

  it('clamps the current roster page when refreshed data shrinks', async () => {
    const roster = Array.from({ length: 41 }, (_, i) => ({
      ...players[0], id: `roster-${i}`, playerCode: `P${String(i).padStart(6, '0')}`,
    }))
    arrangeHooks(roster)
    const { user, rerender } = renderPage()
    await user.click(screen.getByRole('button', { name: 'Sau' }))
    await user.click(screen.getByRole('button', { name: 'Sau' }))
    arrangeHooks(roster.slice(0, 21))
    rerender(<SessionSetupPage />)
    expect(screen.getByText('Trang 2 / 2')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Sau' })).toBeDisabled()
    expect(screen.getByText('Hiển thị 21–21 / 21 người chơi')).toBeVisible()
  })

  it('loads a selected Venue and clears its Court selections when Venue changes', async () => {
    const { user } = renderPage()

    await user.selectOptions(screen.getByLabelText('Chọn địa điểm'), 'venue-1')
    await user.click(screen.getByRole('checkbox', { name: 'Sân 1' }))
    expect(screen.getByRole('checkbox', { name: 'Sân 1' })).toBeChecked()

    await user.selectOptions(screen.getByLabelText('Chọn địa điểm'), 'venue-2')
    await user.selectOptions(screen.getByLabelText('Chọn địa điểm'), 'venue-1')

    expect(screen.getByRole('checkbox', { name: 'Sân 1' })).not.toBeChecked()
  })

  it('supports compact search, multi-select, and Vietnamese Skill labels', async () => {
    const { user } = renderPage()

    expect(screen.getByText('TB+')).toBeInTheDocument()
    expect(screen.getByText('Yếu')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Tìm người chơi'), 'an')

    expect(screen.getByText('P000001 · Nguyễn An')).toBeInTheDocument()
    expect(screen.queryByText('Trần Bình')).not.toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: /Nguyễn An/ }))
    expect(screen.getByText('Đã chọn 1 người chơi.')).toBeInTheDocument()
  })

  it('creates a Venue and a Court with fixed active BADMINTON values', async () => {
    createVenueMock.mockResolvedValue({ ...venues[0], id: 'venue-new' })
    createCourtMock.mockResolvedValue({ ...courts[0], id: 'court-new' })
    const { user } = renderPage()

    await user.click(screen.getByRole('button', { name: 'Thêm địa điểm vào nháp' }))
    await user.type(screen.getByLabelText('Tên địa điểm'), 'Nhà thi đấu mới')
    await user.type(screen.getByLabelText('Địa chỉ hoặc mô tả (không bắt buộc)'), 'Quận 7')
    await user.click(screen.getByRole('button', { name: 'Thêm địa điểm vào nháp' }))

    expect(createVenueMock).not.toHaveBeenCalled()
    expect(screen.getByRole('option', { name: /Nhà thi đấu mới.*Nháp/ })).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Chọn địa điểm'), 'venue-1')
    await user.click(screen.getByRole('button', { name: 'Thêm sân vào nháp' }))
    await user.type(screen.getByLabelText('Tên sân'), 'Sân mới')
    await user.click(screen.getByRole('button', { name: 'Thêm sân vào nháp' }))

    expect(createCourtMock).not.toHaveBeenCalled()
    expect(screen.getByRole('checkbox', { name: 'Sân mới (Nháp)' })).toBeChecked()
  })

  it('requires an explicit Skill when creating a new Player', async () => {
    const { user } = renderPage()

    await user.click(screen.getByRole('button', { name: 'Thêm người chơi vào nháp' }))

    const skill = screen.getByLabelText('Trình độ')
    expect(skill).toHaveValue('')
    expect(within(skill).getAllByRole('option')).toHaveLength(15)
    expect(screen.getByRole('button', { name: 'Thêm người chơi vào nháp' })).toBeDisabled()

    await user.type(screen.getByLabelText('Tên hiển thị'), 'Người mới')
    expect(screen.getByRole('button', { name: 'Thêm người chơi vào nháp' })).toBeDisabled()

    await user.selectOptions(skill, 'NEWBIE')
    expect(screen.getByRole('button', { name: 'Thêm người chơi vào nháp' })).toBeEnabled()
  })

  it('requires confirmation for a similar name and allows selecting the existing UUID', async () => {
    const { user } = renderPage()
    await user.type(screen.getByLabelText('Tìm người chơi'), 'nguyen an')
    await user.click(screen.getByRole('button', { name: 'Thêm người chơi vào nháp' }))
    await user.selectOptions(screen.getByLabelText('Trình độ'), 'GOOD')
    expect(screen.getByRole('button', { name: 'Thêm người chơi vào nháp' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Dùng P000001' }))
    expect(createPlayerMock).not.toHaveBeenCalled()
    expect(screen.getByText('Đã chọn 1 người chơi.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Thêm người chơi vào nháp' }))
    await user.selectOptions(screen.getByLabelText('Trình độ'), 'GOOD')
    await user.click(screen.getByLabelText('Đây là người khác, vẫn tạo hồ sơ mới'))
    createPlayerMock.mockResolvedValue({ ...players[0], id: 'new-duplicate' })
    await user.click(screen.getByRole('button', { name: 'Thêm người chơi vào nháp' }))
    expect(createPlayerMock).not.toHaveBeenCalled()
    expect(screen.getByText('Đã chọn 2 người chơi.')).toBeInTheDocument()
  })

  it('creates a missing Player with the backend Skill enum and selects its ID', async () => {
    createPlayerMock.mockResolvedValue({
      ...players[0],
      id: 'player-new',
      displayName: 'Lê Chi',
    })
    const { user } = renderPage()

    await user.type(screen.getByLabelText('Tìm người chơi'), 'Lê Chi')
    await user.click(screen.getByRole('button', { name: 'Thêm người chơi vào nháp' }))
    await user.selectOptions(screen.getByLabelText('Trình độ'), 'GOOD')
    await user.click(screen.getByRole('button', { name: 'Thêm người chơi vào nháp' }))

    expect(createPlayerMock).not.toHaveBeenCalled()
    expect(screen.getByRole('checkbox', { name: /Nháp · Lê Chi/ })).toBeChecked()
    expect(screen.getByText('Đã chọn 1 người chơi.')).toBeInTheDocument()
  })

  it('offers direct retry actions for failed Venue and Player reference data', async () => {
    arrangeHooks(players, { venues: true, players: true })
    const { user } = renderPage()

    expect(screen.getByText('Không thể tải danh sách địa điểm.')).toHaveAttribute(
      'role',
      'alert',
    )
    expect(screen.getByText('Không thể tải danh sách người chơi.')).toHaveAttribute(
      'role',
      'alert',
    )
    await user.click(screen.getByRole('button', { name: 'Thử lại địa điểm' }))
    await user.click(screen.getByRole('button', { name: 'Thử lại người chơi' }))

    expect(retryVenuesMock).toHaveBeenCalledTimes(1)
    expect(retryPlayersMock).toHaveBeenCalledTimes(1)
  })

  it('disables retry actions while reference data is being refetched', () => {
    arrangeHooks(players, {
      venues: true,
      players: true,
      venuesRetrying: true,
      playersRetrying: true,
    })
    renderPage()

    expect(
      screen.getByRole('button', { name: 'Đang thử lại địa điểm…' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Đang thử lại người chơi…' }),
    ).toBeDisabled()
  })

  it('disables Court retry while Court data is being refetched', async () => {
    arrangeHooks(players, { courts: true, courtsRetrying: true })
    const { user } = renderPage()

    await user.selectOptions(screen.getByLabelText('Chọn địa điểm'), 'venue-1')

    expect(
      screen.getByRole('button', { name: 'Đang thử lại sân…' }),
    ).toBeDisabled()
  })

  it('offers direct Court retry after a Venue has been selected', async () => {
    arrangeHooks(players, { courts: true })
    const { user } = renderPage()

    await user.selectOptions(screen.getByLabelText('Chọn địa điểm'), 'venue-1')
    await user.click(screen.getByRole('button', { name: 'Thử lại sân' }))

    expect(retryCourtsMock).toHaveBeenCalledTimes(1)
  })

  it('reviews selections and executes the exact end-to-end setup input', async () => {
    const { user } = renderPage()

    await user.type(screen.getByLabelText('Tiêu đề phiên'), 'Phiên tối')
    await user.type(screen.getByLabelText('Ngày'), '2026-09-05')
    await user.type(screen.getByLabelText('Giờ bắt đầu'), '18:00')
    await user.type(screen.getByLabelText('Giờ kết thúc'), '20:00')
    await user.selectOptions(screen.getByLabelText('Chọn địa điểm'), 'venue-1')
    await user.click(screen.getByRole('checkbox', { name: 'Sân 1' }))
    await user.click(screen.getByRole('checkbox', { name: /Nguyễn An/ }))

    const review = screen.getByRole('heading', { name: 'Xem lại' }).closest('section')
    expect(review).not.toBeNull()
    expect(within(review!).getByText('Nhà thi đấu A')).toBeInTheDocument()
    expect(within(review!).getByText('05/09/2026 · 18:00 – 20:00')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tạo và bắt đầu phiên' }))

    expect(executeMock).toHaveBeenCalledWith({
      session: {
        venueId: 'venue-1',
        title: 'Phiên tối',
        sport: 'BADMINTON',
        matchFormat: 'DOUBLES',
        plannedStartAt: '2026-09-05T11:00:00.000Z',
        plannedEndAt: '2026-09-05T13:00:00.000Z',
      },
      courtIds: ['court-1'],
      playerIds: ['player-1'],
      draftRevision: expect.any(Number),
      startImmediately: true,
    })
  })

  it('distinguishes duplicate names and allocates the selected Player UUID', async () => {
    arrangeHooks([
      players[0],
      { ...players[1], displayName: players[0].displayName },
    ])
    const { user } = renderPage()

    expect(
      screen.getByRole('checkbox', { name: /P000001 · Nguyễn An/ }),
    ).toBeVisible()
    expect(
      screen.getByRole('checkbox', { name: /P000002 · Nguyễn An/ }),
    ).toBeVisible()
    await user.type(screen.getByLabelText('Tìm người chơi'), '000002')
    expect(
      screen.queryByRole('checkbox', { name: /P000001 · Nguyễn An/ }),
    ).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('checkbox', { name: /P000002 · Nguyễn An/ }),
    )

    await user.type(screen.getByLabelText('Tiêu đề phiên'), 'Phiên mã Player')
    await user.type(screen.getByLabelText('Ngày'), '2026-09-05')
    await user.type(screen.getByLabelText('Giờ bắt đầu'), '18:00')
    await user.type(screen.getByLabelText('Giờ kết thúc'), '20:00')
    await user.selectOptions(screen.getByLabelText('Chọn địa điểm'), 'venue-1')
    await user.click(screen.getByRole('checkbox', { name: 'Sân 1' }))
    await user.click(screen.getByRole('button', { name: 'Tạo và bắt đầu phiên' }))

    expect(executeMock).toHaveBeenCalledWith(expect.objectContaining({
      playerIds: ['player-2'],
    }))
  })
})
