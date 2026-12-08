import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLiveSessionInput } from '../../test/liveSessionFixtures'
import { LiveSessionScreen } from './LiveSessionPage'
import { courtVisibilityKey } from './useCourtVisibility'
import type { LiveSessionDataState } from './useLiveSessionData'
import type { ParticipantStatus } from '../../api/contracts'

const refresh = vi.fn(async () => undefined)
const now = new Date('2026-09-02T10:00:00Z')
const queryClients: QueryClient[] = []

function state(
  status: 'loading' | 'not-found' | 'error',
): LiveSessionDataState {
  return {
    status,
    refresh,
    isRefreshing: false,
  }
}

function renderScreen(state: LiveSessionDataState, currentTime = now) {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
      queries: { retry: false },
    },
  })
  queryClients.push(queryClient)

  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <LiveSessionScreen state={state} now={currentTime} />
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

function readyState(): LiveSessionDataState {
  return {
    status: 'ready',
    data: createLiveSessionInput(),
    refresh,
    isRefreshing: false,
  }
}

describe('LiveSessionScreen', () => {
  beforeEach(() => {
    refresh.mockClear()
  })

  afterEach(() => {
    queryClients.forEach((queryClient) => queryClient.clear())
    queryClients.length = 0
  })

  it('renders unassessed roster Player and inline assessment without confusing a missing Player', () => {
    const state = readyState()
    if (state.status !== 'ready') throw new Error('Expected ready fixture')
    const participant = state.data.participants.find(p => p.status === 'WAITING')
    if (!participant) throw new Error('Expected waiting participant')
    const player = state.data.players.find(p => p.id === participant.playerId)
    if (!player) throw new Error('Expected matching Player')
    renderScreen({ ...state, data: { ...state.data, players: state.data.players.map(p => p.id === player.id ? { ...p, sportProfiles: [] } : p) } })
    expect(screen.getByRole('button', { name: 'Chọn trình' })).toBeInTheDocument()
    expect(screen.getByText(/1 chưa xác định trình/)).toBeInTheDocument()
  })
  it('renders a distinct initial loading state', () => {
    renderScreen(state('loading'))

    expect(screen.getByRole('heading', { name: 'Đang tải phiên…' })).toBeVisible()
    expect(screen.getByText('Đang tải sân, người chơi và trận đấu.')).toBeVisible()
  })

  it('renders a clear Session not found state', () => {
    renderScreen(state('not-found'))

    expect(screen.getByRole('heading', { name: 'Không tìm thấy phiên' })).toBeVisible()
  })

  it('renders an essential-read error separately from empty data', () => {
    renderScreen(state('error'))

    expect(
      screen.getByRole('heading', {
        name: 'Không thể tải dữ liệu phiên trực tiếp.',
      }),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeEnabled()
  })

  it('keeps rendered data visible when a background refresh fails', () => {
    const currentState = readyState()
    if (currentState.status !== 'ready') {
      throw new Error('Expected ready fixture data')
    }

    renderScreen({ ...currentState, hasBackgroundError: true })

    expect(
      screen.getByRole('heading', { name: 'Wednesday Badminton' }),
    ).toBeVisible()
    expect(
      screen.getByText(/Dữ liệu gần nhất vẫn được giữ lại/),
    ).toBeVisible()
    expect(
      screen.queryByRole('heading', {
        name: 'Không thể tải dữ liệu phiên trực tiếp.',
      }),
    ).not.toBeInTheDocument()
  })

  it.each(['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const)(
    'shows explicit Session-list navigation for a %s Session without a runtime action',
    (sessionStatus) => {
      const currentState = readyState()
      if (currentState.status !== 'ready') {
        throw new Error('Expected ready fixture data')
      }

      renderScreen({
        ...currentState,
        data: {
          ...currentState.data,
          session: {
            ...currentState.data.session,
            status: sessionStatus,
          },
        },
      })

      expect(
        screen.getByRole('link', { name: '← Danh sách phiên' }),
      ).toHaveAttribute('href', '/')
      expect(refresh).not.toHaveBeenCalled()
    },
  )

  it('renders realistic multi-Court and multi-Participant data read-only', () => {
    const { now: fixtureNow, ...data } = createLiveSessionInput()
    const readyState: LiveSessionDataState = {
      status: 'ready',
      data,
      refresh,
      isRefreshing: false,
    }

    renderScreen(readyState, fixtureNow)

    expect(
      screen.getByRole('heading', { name: 'Wednesday Badminton' }),
    ).toBeVisible()
    expect(screen.getByText('Riverside Sports Hall · District 2')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Court One' })).toBeVisible()
    expect(screen.getAllByRole('heading', { name: 'Court Two' })).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Court Three' })).toBeVisible()
    expect(
      within(screen.getByRole('region', { name: 'Người chơi' }))
        .getAllByText('An Nguyen'),
    ).toHaveLength(1)
    expect(screen.getByText('Chờ 30 phút')).toBeVisible()
    expect(
      screen.queryByRole('heading', { name: 'Trận chờ bắt đầu' }),
    ).not.toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', { name: /Lịch sử sắp trận/ }),
    )
    const historyDialog = screen.getByRole('dialog', { name: 'Lịch sử sắp trận' })
    expect(historyDialog).toBeVisible()
    expect(screen.getByText('Đã tạo trực tiếp')).toBeVisible()
    expect(within(historyDialog).getAllByText('An Nguyen')).toHaveLength(1)
    expect(screen.getByText(/16:00 02\/09\/2026/)).toBeVisible()
    expect(screen.getByText(/19:00 02\/09\/2026/)).toBeVisible()
    expect(screen.getByText('16:05 02/09/2026')).toBeVisible()
    expect(screen.getByText('Tạo lúc 16:40 02/09/2026')).toBeVisible()
    expect(screen.getByText('16:45 02/09/2026')).toBeVisible()
    expect(screen.getByText('Đang diễn ra')).toBeVisible()
    expect(screen.getByText('Cầu lông')).toBeVisible()
    expect(screen.getByText('Đánh đôi')).toBeVisible()
    expect(screen.getAllByText('Thủ công')).toHaveLength(2)
    expect(screen.getByText('Sẵn sàng')).toBeVisible()
    expect(screen.getByText('Tạm khóa')).toBeVisible()
    expect(screen.queryByText('IN_PROGRESS')).not.toBeInTheDocument()
    expect(screen.queryByText('INTERMEDIATE_MINUS')).not.toBeInTheDocument()
    expect(screen.queryByText('AVAILABLE')).not.toBeInTheDocument()
    expect(screen.queryByText(/reserved/i)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Làm mới' })).toBeEnabled()
    expect(screen.getByRole('link', { name: 'Mở bàn điểm danh' })).toHaveAttribute(
      'href',
      '/sessions/session-1/check-in',
    )
  })

  it('renders People groups in operational priority order with counts', () => {
    renderScreen(readyState())
    const panel = screen.getByRole('heading', { name: 'Người chơi' }).closest('section')
    expect(panel).not.toBeNull()
    const people = within(panel as HTMLElement)

    expect(
      people.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(['Đang chờ', 'Đang chơi', 'Đã đăng ký', 'Tạm nghỉ', 'Đã rời'])
    expect(people.getByText('8 người chơi')).toBeVisible()
    expect(people.getByRole('region', { name: 'Đang chờ: 2 người' })).toBeVisible()
    expect(people.getByRole('region', { name: 'Đang chơi: 4 người' })).toBeVisible()
    expect(people.getByRole('region', { name: 'Đã đăng ký: 1 người' })).toBeVisible()
    expect(people.getByRole('region', { name: 'Tạm nghỉ: 1 người' })).toBeVisible()
    expect(people.getByRole('region', { name: 'Đã rời: 0 người' })).toBeVisible()
    expect(people.getAllByText('Trận đã hoàn tất: 0')).toHaveLength(8)
    expect(
      people.getByText(
        'Số trận đã hoàn tất được tính trong phiên hiện tại và là một trong các tiêu chí ghép trận công bằng.',
      ),
    ).toBeVisible()
    expect(people.getAllByText('An Nguyen')).toHaveLength(1)
    expect(people.getByText('#1').closest('strong')).toHaveTextContent(
      '#1 An Nguyen',
    )
    expect(
      people.getAllByRole('button', {
        name: /^Sao chép liên kết người chơi cho /,
      }),
    ).toHaveLength(8)
    expect(
      people.getAllByRole('button', {
        name: /^QR người chơi cho /,
      }),
    ).toHaveLength(8)
  })

  it('renders completed-session Match counts from authoritative Match data', () => {
    const currentState = readyState()
    if (currentState.status !== 'ready') {
      throw new Error('Expected ready fixture data')
    }
    renderScreen({
      ...currentState,
      data: {
        ...currentState.data,
        matches: currentState.data.matches.map((match) =>
          match.status === 'CREATED'
            ? {
                ...match,
                status: 'COMPLETED',
                startedAt: '2026-09-02T09:40:00Z',
                completedAt: '2026-09-02T09:50:00Z',
              }
            : match,
        ),
      },
    })

    const participantOne = screen.getByText('#1').closest('li')
    const participantFive = screen.getByText('#5').closest('li')
    expect(participantOne).not.toBeNull()
    expect(participantFive).not.toBeNull()
    expect(within(participantOne!).getByText('Trận đã hoàn tất: 1')).toBeVisible()
    expect(within(participantFive!).getByText('Trận đã hoàn tất: 0')).toBeVisible()
  })

  it('distinguishes duplicate Player names with Session-local Participant codes', () => {
    const currentState = readyState()
    if (currentState.status !== 'ready') {
      throw new Error('Expected ready fixture data')
    }
    renderScreen({
      ...currentState,
      data: {
        ...currentState.data,
        players: currentState.data.players.map((player) =>
          player.id === 'player-1' || player.id === 'player-2'
            ? { ...player, displayName: 'Nguyễn An' }
            : player,
        ),
      },
    })

    const waiting = screen.getByRole('region', { name: 'Đang chờ: 2 người' })
    expect(within(waiting).getByText('#1').closest('strong')).toHaveTextContent(
      '#1 Nguyễn An',
    )
    expect(within(waiting).getByText('#2').closest('strong')).toHaveTextContent(
      '#2 Nguyễn An',
    )
  })

  it('keeps Participant code visible with malformed Buddy data', () => {
    const currentState = readyState()
    if (currentState.status !== 'ready') {
      throw new Error('Expected ready fixture data')
    }
    renderScreen({
      ...currentState,
      data: {
        ...currentState.data,
        participants: currentState.data.participants.map((participant) =>
          participant.id === 'participant-1'
            ? { ...participant, buddyPairId: 'orphan-buddy' }
            : participant,
        ),
      },
    })

    const waiting = screen.getByRole('region', { name: 'Đang chờ: 2 người' })
    expect(within(waiting).getByText('#1').closest('strong')).toHaveTextContent(
      '#1 An Nguyen',
    )
    expect(within(waiting).getByText('Đã ghép bạn')).toBeVisible()
  })

  it('filters current Participants across groups case- and diacritic-insensitively', async () => {
    const user = userEvent.setup()
    const currentState = readyState()
    if (currentState.status !== 'ready') {
      throw new Error('Expected ready fixture data')
    }
    renderScreen({
      ...currentState,
      data: {
        ...currentState.data,
        players: currentState.data.players.map((player) =>
          player.id === 'player-1'
            ? { ...player, displayName: 'Nguyễn Nghĩa' }
            : player.id === 'player-4'
              ? { ...player, displayName: 'Nghĩa Tạm Nghỉ' }
              : player,
        ),
      },
    })

    await user.type(screen.getByLabelText('Tìm người chơi'), 'NGHIA')

    expect(screen.getByRole('region', { name: 'Đang chờ: 1 người' })).toBeVisible()
    expect(screen.getByRole('region', { name: 'Tạm nghỉ: 1 người' })).toBeVisible()
    expect(screen.queryByRole('region', { name: /Đang chơi:/ })).not.toBeInTheDocument()
    expect(
      within(screen.getByRole('region', { name: 'Đang chờ: 1 người' })).getByText(
        'Nguyễn Nghĩa',
      ),
    ).toBeVisible()
    expect(
      within(screen.getByRole('region', { name: 'Tạm nghỉ: 1 người' })).getByText(
        'Nghĩa Tạm Nghỉ',
      ),
    ).toBeVisible()
  })

  it('shows a Session-scoped empty state when People search has no match', async () => {
    const user = userEvent.setup()
    renderScreen(readyState())

    await user.type(screen.getByLabelText('Tìm người chơi'), 'không tồn tại')

    expect(screen.getByText('Không tìm thấy người chơi trong phiên.')).toBeVisible()
  })

  it('renders a representative 25-Participant Session with exact group counts', () => {
    const currentState = readyState()
    if (currentState.status !== 'ready') {
      throw new Error('Expected ready fixture data')
    }
    const playerTemplate = currentState.data.players[0]
    const participantTemplate = currentState.data.participants[0]
    const statuses: ParticipantStatus[] = [
      ...Array<ParticipantStatus>(8).fill('WAITING'),
      ...Array<ParticipantStatus>(8).fill('PLAYING'),
      ...Array<ParticipantStatus>(4).fill('REGISTERED'),
      ...Array<ParticipantStatus>(3).fill('PAUSED'),
      ...Array<ParticipantStatus>(2).fill('LEFT'),
    ]
    const players = statuses.map((_, index) => ({
      ...playerTemplate,
      id: `scale-player-${index}`,
      displayName: `Người chơi ${index + 1}`,
    }))
    const participants = statuses.map((status, index) => ({
      ...participantTemplate,
      id: `scale-participant-${index}`,
      playerId: `scale-player-${index}`,
      participantCode: index + 1,
      status,
      waitingSince:
        status === 'WAITING'
          ? `2026-09-02T09:${String(index).padStart(2, '0')}:00Z`
          : null,
    }))
    renderScreen({
      ...currentState,
      data: { ...currentState.data, players, participants, matches: [] },
    })

    const panel = screen.getByRole('heading', { name: 'Người chơi' }).closest('section')
    expect(panel).not.toBeNull()
    const people = within(panel as HTMLElement)
    expect(people.getByText('25 người chơi')).toBeVisible()
    expect(people.getByRole('region', { name: 'Đang chờ: 8 người' })).toBeVisible()
    expect(people.getByRole('region', { name: 'Đang chơi: 8 người' })).toBeVisible()
    expect(people.getByRole('region', { name: 'Đã đăng ký: 4 người' })).toBeVisible()
    expect(people.getByRole('region', { name: 'Tạm nghỉ: 3 người' })).toBeVisible()
    expect(people.getByRole('region', { name: 'Đã rời: 2 người' })).toBeVisible()
    expect(people.getAllByText('Trận đã hoàn tất: 0')).toHaveLength(25)
  })

  it('uses the single manual Refresh control for read refresh', async () => {
    const user = userEvent.setup()
    const { now: fixtureNow, ...data } = createLiveSessionInput()
    const readyState: LiveSessionDataState = {
      status: 'ready',
      data,
      refresh,
      isRefreshing: false,
    }
    renderScreen(readyState, fixtureNow)

    await user.click(screen.getByRole('button', { name: 'Làm mới' }))

    expect(refresh).toHaveBeenCalledOnce()
  })

  it('offers Participant actions from authoritative runtime states', () => {
    renderScreen(readyState())
    const heading = screen.getByRole('heading', { name: 'Người chơi' })
    const participantPanel = heading.closest('section')

    expect(participantPanel).not.toBeNull()
    const panel = within(participantPanel as HTMLElement)
    expect(panel.getByRole('button', { name: 'Điểm danh' })).toBeEnabled()
    expect(panel.getAllByRole('button', { name: 'Tạm nghỉ' })).toHaveLength(2)
    expect(panel.getByRole('button', { name: 'Trở lại' })).toBeEnabled()
    expect(panel.getAllByRole('button', { name: 'Rời phiên' })).toHaveLength(4)
  })

  it('does not offer Check In before the Session is in progress', () => {
    const input = createLiveSessionInput()
    const registered = input.participants.find(
      (participant) => participant.status === 'REGISTERED',
    )
    expect(registered).toBeDefined()
    const plannedState = readyState()
    if (plannedState.status !== 'ready' || registered === undefined) {
      throw new Error('Expected ready fixture data')
    }

    renderScreen({
      ...plannedState,
      data: {
        ...plannedState.data,
        session: {
          ...plannedState.data.session,
          status: 'PLANNED',
          startedAt: null,
        },
        participants: [registered],
      },
    })

    const heading = screen.getByRole('heading', { name: 'Người chơi' })
    const participantPanel = heading.closest('section')
    expect(participantPanel).not.toBeNull()
    const panel = within(participantPanel as HTMLElement)
    expect(panel.queryByRole('button', { name: 'Điểm danh' })).not.toBeInTheDocument()
    expect(panel.getByRole('button', { name: 'Rời phiên' })).toBeEnabled()
    expect(
      panel.getByText('Phiên phải đang diễn ra để điểm danh.'),
    ).toBeVisible()
  })

  it('offers no Participant action for PLAYING or LEFT', () => {
    const input = createLiveSessionInput()
    const playing = input.participants.find(
      (participant) => participant.status === 'PLAYING',
    )
    const waiting = input.participants.find(
      (participant) => participant.status === 'WAITING',
    )
    const currentState = readyState()
    if (
      currentState.status !== 'ready' ||
      playing === undefined ||
      waiting === undefined
    ) {
      throw new Error('Expected ready fixture data')
    }

    renderScreen({
      ...currentState,
      data: {
        ...currentState.data,
        participants: [
          playing,
          {
            ...waiting,
            status: 'LEFT',
            waitingSince: null,
            leftAt: '2026-09-02T09:55:00Z',
          },
        ],
      },
    })

    const heading = screen.getByRole('heading', { name: 'Người chơi' })
    const participantPanel = heading.closest('section')
    expect(participantPanel).not.toBeNull()
    const panel = within(participantPanel as HTMLElement)
    expect(
      panel.queryByRole('button', {
        name: /^(?:Điểm danh|Tạm nghỉ|Trở lại|Rời phiên|Đang điểm danh…|Đang tạm nghỉ…|Đang đưa trở lại…|Đang rời phiên…)$/,
      }),
    ).not.toBeInTheDocument()
    expect(panel.getByRole('button', { name: '+ Thêm người chơi' })).toBeEnabled()
    expect(panel.getByRole('region', { name: 'Đã rời: 1 người' })).toBeVisible()
  })

  it('keeps Recommendation available on all runtime Court states while preserving valid Court actions', () => {
    renderScreen(readyState())

    const boardHeading = screen.getByRole('heading', { name: 'Bảng sân' })
    const board = boardHeading.closest('section')

    expect(board).not.toBeNull()

    const boardQueries = within(board as HTMLElement)

    expect(
      boardQueries.queryByRole('button', {
        name: 'Tạo đề xuất cho các sân sẵn sàng',
      }),
    ).not.toBeInTheDocument()

    const playingCard = boardQueries
      .getByRole('heading', { name: 'Court One' })
      .closest('article')

    const availableCard = boardQueries
      .getByRole('heading', { name: 'Court Two' })
      .closest('article')

    const unavailableCard = boardQueries
      .getByRole('heading', { name: 'Court Three' })
      .closest('article')

    expect(playingCard).not.toBeNull()
    expect(availableCard).not.toBeNull()
    expect(unavailableCard).not.toBeNull()

    const playing = within(playingCard as HTMLElement)
    const available = within(availableCard as HTMLElement)
    const unavailable = within(unavailableCard as HTMLElement)

    // PLAYING Court:
    // no manual enable/disable Court action,
    // but Recommendation can still be prepared for the next Match.
    expect(
      playing.queryByRole('button', {
        name: /Mở sân|Tạm khóa sân/,
      }),
    ).not.toBeInTheDocument()

    expect(
      playing.getByRole('button', {
        name: 'Tạo đề xuất ghép trận',
      }),
    ).toBeEnabled()

    // AVAILABLE Court:
    // can be temporarily disabled and can generate Recommendation.
    expect(
      available.getByRole('button', {
        name: 'Tạm khóa sân',
      }),
    ).toBeEnabled()

    expect(
      available.getByRole('button', {
        name: 'Tạo đề xuất ghép trận',
      }),
    ).toBeEnabled()

    // UNAVAILABLE Court:
    // can be enabled again, while future Recommendation preparation
    // remains available.
    expect(
      unavailable.getByRole('button', {
        name: 'Mở sân',
      }),
    ).toBeEnabled()

    expect(
      unavailable.getByRole('button', {
        name: 'Tạo đề xuất ghép trận',
      }),
    ).toBeEnabled()
  })

  it('shows only the two primary placement entry points and preserves CREATED Match recovery', () => {
    renderScreen(readyState())

    expect(
      screen.getAllByRole('button', { name: 'Tạo đề xuất ghép trận' }),
    ).toHaveLength(3)
    expect(
      screen.getAllByRole('button', { name: 'Xếp vào hàng chờ' }),
    ).toHaveLength(3)
    expect(
      screen.queryByRole('heading', { name: 'Tạo trận thủ công' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Tạo trận' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', {
        name: 'Tạo đề xuất cho các sân sẵn sàng',
      }),
    ).not.toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', { name: /Lịch sử sắp trận/ }),
    )
    expect(screen.getByRole('button', { name: 'Bắt đầu trận' })).toBeEnabled()
  })

  it.each(['PLANNED', 'COMPLETED', 'CANCELLED'] as const)(
    'keeps Manual Match controls inactive for a %s Session',
    (sessionStatus) => {
      const currentState = readyState()
      if (currentState.status !== 'ready') {
        throw new Error('Expected ready fixture data')
      }

      renderScreen({
        ...currentState,
        data: {
          ...currentState.data,
          session: {
            ...currentState.data.session,
            status: sessionStatus,
          },
        },
      })

      expect(screen.queryByRole('button', { name: 'Tạo trận' })).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Xếp vào hàng chờ' }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Tạo đề xuất ghép trận' }),
      ).not.toBeInTheDocument()
      expect(
        screen.getAllByRole('button', {
          name: /^Sao chép liên kết người chơi cho /,
        }),
      ).toHaveLength(8)
      expect(
        screen.getAllByRole('button', {
          name: /^QR người chơi cho /,
        }),
      ).toHaveLength(8)
      expect(
        screen.queryByRole('button', {
          name: 'Tạo đề xuất cho các sân sẵn sàng',
        }),
      ).not.toBeInTheDocument()
      fireEvent.click(
        screen.getByRole('button', { name: /Lịch sử sắp trận/ }),
      )
      const history = screen.getByRole('dialog', { name: 'Lịch sử sắp trận' })
      expect(
        within(history).queryByRole('button', { name: 'Bắt đầu trận' }),
      ).not.toBeInTheDocument()
      expect(
        within(history).getByRole('button', { name: 'Hủy trận' }),
      ).toBeEnabled()
      expect(
        within(history).getByText(
          'Trận này chỉ có thể bắt đầu khi phiên đang diễn ra.',
        ),
      ).toBeVisible()
    },
  )

  it.each(['PLAYING', 'COMPLETED', 'CANCELLED'] as const)(
    'does not offer Start for a %s Match',
    (matchStatus) => {
      const currentState = readyState()
      if (currentState.status !== 'ready') {
        throw new Error('Expected ready fixture data')
      }
      const createdMatch = currentState.data.matches.find(
        (match) => match.status === 'CREATED',
      )
      if (createdMatch === undefined) {
        throw new Error('Expected a CREATED Match fixture')
      }

      renderScreen({
        ...currentState,
        data: {
          ...currentState.data,
          matches: [{ ...createdMatch, status: matchStatus }],
        },
      })

      expect(screen.queryByRole('button', { name: 'Bắt đầu trận' })).not.toBeInTheDocument()
      if (matchStatus === 'PLAYING') {
        expect(screen.getByRole('button', { name: 'Kết thúc trận' })).toBeEnabled()
        expect(screen.getByRole('button', { name: 'Hủy trận' })).toBeEnabled()
      } else {
        expect(screen.queryByRole('button', { name: 'Kết thúc trận' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Hủy trận' })).not.toBeInTheDocument()
      }
    },
  )

  it('does not restrict Start by Match source', () => {
    const currentState = readyState()
    if (currentState.status !== 'ready') {
      throw new Error('Expected ready fixture data')
    }

    renderScreen({
      ...currentState,
      data: {
        ...currentState.data,
        matches: currentState.data.matches.map((match) =>
          match.status === 'CREATED'
            ? { ...match, source: 'RECOMMENDATION' }
            : match,
        ),
      },
    })

    fireEvent.click(
      screen.getByRole('button', { name: /Lịch sử sắp trận/ }),
    )
    expect(screen.getByRole('button', { name: 'Bắt đầu trận' })).toBeEnabled()
  })

  it('keeps Complete and Cancel actionable for a PLAYING Match after Session cancellation', () => {
    const currentState = readyState()
    if (currentState.status !== 'ready') {
      throw new Error('Expected ready fixture data')
    }

    renderScreen({
      ...currentState,
      data: {
        ...currentState.data,
        session: { ...currentState.data.session, status: 'CANCELLED' },
        matches: currentState.data.matches.filter(
          (match) => match.status === 'PLAYING',
        ),
      },
    })

    expect(screen.getByRole('button', { name: 'Kết thúc trận' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Hủy trận' })).toBeEnabled()
    const peoplePanel = screen
      .getByRole('heading', { name: 'Người chơi' })
      .closest('section')
    expect(peoplePanel).not.toBeNull()
    const people = within(peoplePanel as HTMLElement)
    expect(people.getByRole('region', { name: 'Đang chơi: 4 người' })).toBeVisible()
    expect(people.getByText('Giang Vo')).toBeVisible()
    expect(people.getByText('#5').closest('strong')).toHaveTextContent('#5 Giang Vo')
    expect(
      people.queryByRole('button', {
        name: /^(?:Điểm danh|Tạm nghỉ|Trở lại|Rời phiên|Đang điểm danh…|Đang tạm nghỉ…|Đang đưa trở lại…|Đang rời phiên…|\+ Thêm người chơi)$/,
      }),
    ).not.toBeInTheDocument()
  })

  it('reopens a collapsed court board through the quick navigation', async () => {
    const user = userEvent.setup()
    const scrollIntoView = vi.fn()
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    })
    renderScreen(readyState())
    await user.click(screen.getByRole('button', { name: 'Thu gọn Bảng sân' }))
    expect(screen.getByRole('heading', { name: 'Bảng sân' })).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Court One' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Bảng sân' }))
    expect(screen.getByRole('heading', { name: 'Court One' })).toBeVisible()
    expect(scrollIntoView).toHaveBeenCalled()
  })

  it('opens and scrolls to the audit log only from an explicit Host action', async () => {
    const user = userEvent.setup()
    const scrollIntoView = vi.fn()
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    })
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    })

    renderScreen(readyState())

    expect(screen.queryByRole('heading', { name: 'Nhật ký phiên' }))
      .not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Nhật ký' }))

    expect(await screen.findByRole('heading', { name: 'Nhật ký phiên' }))
      .toBeVisible()
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    })

    scrollIntoView.mockClear()
    await user.click(screen.getByRole('button', { name: 'Nhật ký' }))
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
  })

  it('respects reduced motion when scrolling to the audit log', async () => {
    const user = userEvent.setup()
    const scrollIntoView = vi.fn()
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    })
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    })

    renderScreen(readyState())
    await user.click(screen.getByRole('button', { name: 'Nhật ký' }))

    expect(await screen.findByRole('heading', { name: 'Nhật ký phiên' }))
      .toBeVisible()
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: 'auto',
      block: 'start',
    })
  })

})

describe('COURT-VIEW-01 display-only board', () => {
  const key = courtVisibilityKey('session-1')
  beforeEach(() => localStorage.removeItem(key))
  afterEach(() => {
    localStorage.removeItem(key)
    queryClients.forEach(client => client.clear())
    queryClients.length = 0
  })

  it('hides and restores mounted cards without losing the score draft', () => {
    renderScreen(readyState())
    const board = screen.getByRole('region', { name: 'Bảng sân' })
    const card = within(board).getByRole('heading', { name: 'Court One' }).closest('article')!
    const score = within(card).getByLabelText('Tỷ số Đội A (không bắt buộc)')
    fireEvent.change(score, { target: { value: '21' } })
    fireEvent.click(within(card).getByRole('button', { name: 'Ẩn sân Court One' }))
    expect(card).not.toBeVisible()
    expect(card).toBeInTheDocument()
    expect(within(board).getByRole('button', { name: 'Hiển thị sân' })).toHaveFocus()
    expect(within(board).getByText(/Hiển thị 2\/3 sân · Đang ẩn 1 sân/)).toBeVisible()
    expect(within(board).getByText(/1 sân đang chơi bị ẩn/)).toBeVisible()
    fireEvent.click(within(board).getByRole('button', { name: 'Hiển thị sân' }))
    fireEvent.click(within(board).getByRole('checkbox', { name: 'Court Two' }))
    fireEvent.click(within(board).getByRole('checkbox', { name: 'Court Three' }))
    expect(within(board).getByText(/Tất cả sân đang bị ẩn/)).toBeVisible()
    fireEvent.click(within(board).getByRole('button', { name: 'Hiện tất cả' }))
    expect(card).toBeVisible()
    expect(score).toHaveValue(21)
    expect(within(board).getByText(/Hiển thị 3\/3 sân/)).toBeVisible()
  })

  it('restores stored IDs and preserves the CREATED count', () => {
    localStorage.setItem(key, JSON.stringify({ version: 1, hiddenCourtIds: ['session-court-2'] }))
    renderScreen(readyState())
    const board = screen.getByRole('region', { name: 'Bảng sân' })
    expect(within(board).queryByRole('heading', { name: 'Court Two' })).not.toBeInTheDocument()
    expect(within(board).getByRole('heading', { name: 'Court One' })).toBeVisible()
    expect(within(board).getByRole('heading', { name: 'Court Three' })).toBeVisible()
    expect(within(board).getByText(/1 sân có trận đã tạo bị ẩn/)).toBeVisible()
    fireEvent.click(within(board).getByRole('button', { name: 'Hiện tất cả' }))
    expect(within(board).getByRole('heading', { name: 'Court Two' })).toBeVisible()
  })
})

describe('HOST-MATCH-HISTORY-RESULT-01', () => {
  afterEach(() => {
    queryClients.forEach(client => client.clear())
    queryClients.length = 0
  })
  it('shows actual completed result inside the Host planning history rather than the session report', () => {
    const data = createLiveSessionInput()
    const created = data.matches.find(match => match.status === 'CREATED')!
    const completed = { ...created, status: 'COMPLETED' as const, winnerTeam: 'A' as const,
      teamAScore: null, teamBScore: null, resultVersion: 1, startedAt: created.createdAt, completedAt: created.updatedAt }
    renderScreen({ status: 'ready', refresh, isRefreshing: false,
      data: { ...data, matches: data.matches.map(match => match.id === created.id ? completed : match),
        matchPlans: [{ id: 'history-plan', sessionId: data.session.id, sessionCourtId: created.sessionCourtId,
          status: 'STARTED', source: 'MANUAL', queuePosition: null, startedMatchId: completed.id,
          participants: created.participants.map((p, i) => ({ ...p, id: 'slot-' + i })),
          createdAt: created.createdAt, startedAt: created.createdAt, cancelledAt: null,
          updatedAt: created.updatedAt, version: 1 }] } })
    fireEvent.click(screen.getByRole('button', { name: 'Lịch sử sắp trận (1)' }))
    const history = within(screen.getByRole('dialog', { name: 'Lịch sử sắp trận' }))
    expect(history.getByText('Đội A — Thắng')).toBeVisible()
    expect(history.getByText('Đội B — Thua')).toBeVisible()
    expect(history.getByText('Chưa nhập tỷ số')).toBeVisible()
  })
})
