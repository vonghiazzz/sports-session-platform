import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PropsWithChildren } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  MatchResponse,
  SessionCourtResponse,
  SessionParticipantResponse,
} from '../../api/contracts'
import { HttpError } from '../../api/http'
import {
  cancelMatch,
  completeMatch,
  getPlayers,
  getSession,
  getSessionCourts,
  getSessionMatches,
  getSessionParticipants,
  getVenue,
  getVenueCourts,
  startMatch,
} from '../../api/liveSessionApi'
import { createLiveSessionInput } from '../../test/liveSessionFixtures'
import { getSessionMatchPlans } from '../../api/matchPlanApi'
import { LiveSessionScreen } from './LiveSessionPage'
import { useLiveSessionData } from './useLiveSessionData'

vi.mock('../../api/liveSessionApi', () => ({
  cancelMatch: vi.fn(),
  checkInParticipant: vi.fn(),
  completeMatch: vi.fn(),
  createManualMatch: vi.fn(),
  disableSessionCourt: vi.fn(),
  enableSessionCourt: vi.fn(),
  getPlayers: vi.fn(),
  getSession: vi.fn(),
  getSessionCourts: vi.fn(),
  getSessionMatches: vi.fn(),
  getSessionParticipants: vi.fn(),
  getVenue: vi.fn(),
  getVenueCourts: vi.fn(),
  leaveParticipant: vi.fn(),
  pauseParticipant: vi.fn(),
  resumeParticipant: vi.fn(),
  startMatch: vi.fn(),
}))
vi.mock('../../api/matchPlanApi', () => ({
  getSessionMatchPlans: vi.fn(),
}))

const SESSION_ID = 'session-1'
const NOW = new Date('2026-09-02T10:00:00Z')
const queryClients: QueryClient[] = []

const cancelMatchMock = vi.mocked(cancelMatch)
const completeMatchMock = vi.mocked(completeMatch)
const getPlayersMock = vi.mocked(getPlayers)
const getSessionMock = vi.mocked(getSession)
const getSessionCourtsMock = vi.mocked(getSessionCourts)
const getSessionMatchesMock = vi.mocked(getSessionMatches)
const getSessionParticipantsMock = vi.mocked(getSessionParticipants)
const getVenueMock = vi.mocked(getVenue)
const getVenueCourtsMock = vi.mocked(getVenueCourts)
const startMatchMock = vi.mocked(startMatch)
const getSessionMatchPlansMock = vi.mocked(getSessionMatchPlans)

function deferred<T>() {
  let resolvePromise: (value: T | PromiseLike<T>) => void = () => {
    throw new Error('Deferred promise resolver is unavailable')
  }
  const promise = new Promise<T>((resolve) => {
    resolvePromise = resolve
  })
  return { promise, resolve: resolvePromise }
}

function arrangeReadSuccess() {
  const input = createLiveSessionInput()
  getSessionMock.mockResolvedValue(input.session)
  getSessionParticipantsMock.mockResolvedValue(input.participants)
  getSessionCourtsMock.mockResolvedValue(input.sessionCourts)
  getPlayersMock.mockResolvedValue(input.players)
  getSessionMatchesMock.mockResolvedValue(input.matches)
  getSessionMatchPlansMock.mockResolvedValue(input.matchPlans)
  getVenueMock.mockResolvedValue(input.venue)
  getVenueCourtsMock.mockResolvedValue(input.venueCourts)
  return input
}

function renderControlRoom() {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
      queries: { retry: false },
    },
  })
  queryClients.push(queryClient)

  function Wrapper({ children }: PropsWithChildren) {
    return (
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      </MemoryRouter>
    )
  }

  function Harness() {
    const state = useLiveSessionData(SESSION_ID)
    return <LiveSessionScreen state={state} now={NOW} />
  }

  return render(<Harness />, { wrapper: Wrapper })
}

function playingCourtCard() {
  const board = screen.getByRole('heading', { name: 'Bảng sân' }).closest('section')
  const heading = board
    ? within(board).getByRole('heading', { name: 'Court One' })
    : null
  const card = heading?.closest('article')
  if (card === null || card === undefined) {
    throw new Error('Expected the PLAYING Match Court card')
  }
  return card
}

function createdMatchCard() {
  if (screen.queryByRole('dialog', { name: 'Lịch sử sắp trận' }) === null) {
    fireEvent.click(
      screen.getByRole('button', { name: /Lịch sử sắp trận/ }),
    )
  }
  const marker = screen.getByText('Đã tạo trực tiếp')
  const card = marker.closest('article')
  if (card === null) {
    throw new Error('Expected the CREATED Match card in planning history')
  }
  return card
}

function resolveMatch(
  match: MatchResponse,
  status: 'COMPLETED' | 'CANCELLED',
): MatchResponse {
  return {
    ...match,
    status,
    winnerTeam: status === 'COMPLETED' ? 'A' : null,
    teamAScore: status === 'COMPLETED' ? 21 : null,
    teamBScore: status === 'COMPLETED' ? 17 : null,
    resultVersion: status === 'COMPLETED' ? 1 : 0,
    completedAt:
      status === 'COMPLETED' ? '2026-09-02T10:02:00Z' : null,
    cancelledAt:
      status === 'CANCELLED' ? '2026-09-02T10:02:00Z' : null,
  }
}

function releaseParticipants(
  participants: readonly SessionParticipantResponse[],
  participantIds: ReadonlySet<string>,
): readonly SessionParticipantResponse[] {
  return participants.map((participant) =>
    participantIds.has(participant.id)
      ? {
          ...participant,
          status: 'WAITING',
          waitingSince: '2026-09-02T10:02:00Z',
        }
      : participant,
  )
}

function releaseCourt(
  courts: readonly SessionCourtResponse[],
  sessionCourtId: string,
): readonly SessionCourtResponse[] {
  return courts.map((court) =>
    court.id === sessionCourtId ? { ...court, status: 'AVAILABLE' } : court,
  )
}

function arrangeResolvedReads(
  input: ReturnType<typeof createLiveSessionInput>,
  status: 'COMPLETED' | 'CANCELLED',
) {
  const playing = input.matches.find((match) => match.status === 'PLAYING')
  if (playing === undefined) {
    throw new Error('Expected a PLAYING Match fixture')
  }
  const resolved = resolveMatch(playing, status)
  const participantIds = new Set(
    playing.participants.map((participant) => participant.sessionParticipantId),
  )
  getSessionMatchesMock
    .mockResolvedValueOnce(input.matches)
    .mockResolvedValue(
      input.matches.map((match) => (match.id === playing.id ? resolved : match)),
    )
  getSessionParticipantsMock
    .mockResolvedValueOnce(input.participants)
    .mockResolvedValue(releaseParticipants(input.participants, participantIds))
  getSessionCourtsMock
    .mockResolvedValueOnce(input.sessionCourts)
    .mockResolvedValue(releaseCourt(input.sessionCourts, playing.sessionCourtId))
  return { playing, resolved }
}

async function chooseWinner(
  user: ReturnType<typeof userEvent.setup>,
  winner: 'A' | 'B',
) {
  await user.selectOptions(
    within(playingCourtCard()).getByLabelText('Đội thắng'),
    winner,
  )
}

async function enterScores(
  user: ReturnType<typeof userEvent.setup>,
  teamAScore: string,
  teamBScore: string,
) {
  const card = playingCourtCard()
  if (teamAScore !== '') {
    await user.type(within(card).getByLabelText('Tỷ số Đội A (không bắt buộc)'), teamAScore)
  }
  if (teamBScore !== '') {
    await user.type(within(card).getByLabelText('Tỷ số Đội B (không bắt buộc)'), teamBScore)
  }
}

async function requestCancel(
  user: ReturnType<typeof userEvent.setup>,
  card: HTMLElement,
) {
  await user.click(within(card).getByRole('button', { name: 'Hủy trận' }))
  await user.click(within(card).getByRole('button', { name: 'Xác nhận hủy' }))
}

beforeEach(() => {
  vi.resetAllMocks()
})

afterEach(() => {
  queryClients.forEach((queryClient) => queryClient.clear())
  queryClients.length = 0
})

describe('Complete Match result form', () => {
  it('allows winner-only completion and serializes blank scores as null', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    const playing = input.matches.find((match) => match.status === 'PLAYING')
    if (playing === undefined) {
      throw new Error('Expected a PLAYING Match fixture')
    }
    completeMatchMock.mockResolvedValue(resolveMatch(playing, 'COMPLETED'))
    renderControlRoom()
    await screen.findByRole('heading', { name: 'Wednesday Badminton' })

    await chooseWinner(user, 'A')
    await user.click(
      within(playingCourtCard()).getByRole('button', { name: 'Kết thúc trận' }),
    )

    expect(completeMatchMock).toHaveBeenCalledOnce()
    expect(completeMatchMock).toHaveBeenCalledWith('match-playing', {
      winnerTeam: 'A',
      teamAScore: null,
      teamBScore: null,
    })
  })

  it.each([
    {
      name: 'missing winner',
      winner: '' as const,
      a: '',
      b: '',
      message: 'Hãy chọn đội thắng.',
    },
    {
      name: 'one missing score',
      winner: 'A' as const,
      a: '21',
      b: '',
      message: 'Hãy nhập cả hai tỷ số hoặc để trống cả hai.',
    },
    {
      name: 'negative score',
      winner: 'A' as const,
      a: '-1',
      b: '0',
      message: 'Tỷ số không được là số âm.',
    },
    {
      name: 'non-integer score',
      winner: 'A' as const,
      a: '21.5',
      b: '17',
      message: 'Tỷ số phải là số nguyên.',
    },
    {
      name: 'tie',
      winner: 'A' as const,
      a: '15',
      b: '15',
      message: 'Trận đấu không thể kết thúc với tỷ số hòa.',
    },
    {
      name: 'Team A winner with lower score',
      winner: 'A' as const,
      a: '15',
      b: '21',
      message: 'Đội thắng phải có tỷ số cao hơn.',
    },
    {
      name: 'Team B winner with lower score',
      winner: 'B' as const,
      a: '21',
      b: '15',
      message: 'Đội thắng phải có tỷ số cao hơn.',
    },
  ])('rejects $name without a POST', async ({ winner, a, b, message }) => {
    const user = userEvent.setup()
    arrangeReadSuccess()
    renderControlRoom()
    await screen.findByRole('heading', { name: 'Wednesday Badminton' })
    if (winner !== '') {
      await chooseWinner(user, winner)
    }
    await enterScores(user, a, b)

    await user.click(
      within(playingCourtCard()).getByRole('button', { name: 'Kết thúc trận' }),
    )

    expect(completeMatchMock).not.toHaveBeenCalled()
    expect(within(playingCourtCard()).getByRole('alert')).toHaveTextContent(message)
  })

  it.each([
    { winner: 'A' as const, a: '21', b: '17' },
    { winner: 'B' as const, a: '12', b: '21' },
    { winner: 'A' as const, a: '1', b: '0' },
  ])('submits exact valid $winner score $a-$b', async ({ winner, a, b }) => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    const playing = input.matches.find((match) => match.status === 'PLAYING')
    if (playing === undefined) {
      throw new Error('Expected a PLAYING Match fixture')
    }
    completeMatchMock.mockResolvedValue(resolveMatch(playing, 'COMPLETED'))
    renderControlRoom()
    await screen.findByRole('heading', { name: 'Wednesday Badminton' })
    await chooseWinner(user, winner)
    await enterScores(user, a, b)

    await user.click(
      within(playingCourtCard()).getByRole('button', { name: 'Kết thúc trận' }),
    )

    expect(completeMatchMock).toHaveBeenCalledWith('match-playing', {
      winnerTeam: winner,
      teamAScore: Number(a),
      teamBScore: Number(b),
    })
  })
})

describe('Complete Match lifecycle', () => {
  it('renders completed resource release only from authoritative GET responses', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    const { resolved } = arrangeResolvedReads(input, 'COMPLETED')
    completeMatchMock.mockResolvedValue(resolved)
    renderControlRoom()
    await screen.findByRole('heading', { name: 'Wednesday Badminton' })
    await chooseWinner(user, 'A')
    await enterScores(user, '21', '17')

    await user.click(
      within(playingCourtCard()).getByRole('button', { name: 'Kết thúc trận' }),
    )

    await waitFor(() => expect(getSessionMatchesMock).toHaveBeenCalledTimes(2))
    expect(getSessionParticipantsMock).toHaveBeenCalledTimes(2)
    expect(getSessionCourtsMock).toHaveBeenCalledTimes(2)
    expect(getSessionMock).toHaveBeenCalledTimes(1)
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Kết thúc trận' })).not.toBeInTheDocument(),
    )
    expect(within(playingCourtCard()).getByText('Sẵn sàng')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Đang chờ' }).closest('section')).toHaveTextContent('Giang Vo')
  })

  it('keeps PLAYING state pending, blocks duplicate Complete and same-Match Cancel', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    const request = deferred<MatchResponse>()
    completeMatchMock.mockReturnValue(request.promise)
    renderControlRoom()
    await screen.findByRole('heading', { name: 'Wednesday Badminton' })
    await chooseWinner(user, 'A')
    const card = playingCourtCard()

    await user.click(within(card).getByRole('button', { name: 'Kết thúc trận' }))

    const pendingButton = within(card).getByRole('button', { name: 'Đang kết thúc…' })
    expect(pendingButton).toBeDisabled()
    expect(within(card).getByText('Đang chơi')).toBeVisible()
    expect(within(card).getByRole('button', { name: 'Hủy trận' })).toBeDisabled()
    expect(screen.getByRole('heading', { name: 'Đang chơi' }).closest('section')).toHaveTextContent('Giang Vo')
    await user.click(pendingButton)
    await user.click(within(card).getByRole('button', { name: 'Hủy trận' }))
    expect(completeMatchMock).toHaveBeenCalledOnce()
    expect(cancelMatchMock).not.toHaveBeenCalled()

    request.resolve(resolveMatch(input.matches[0], 'COMPLETED'))
    await waitFor(() => expect(getSessionMatchesMock).toHaveBeenCalledTimes(2))
  })

  it('keeps GET PLAYING state when only the Complete response says COMPLETED', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    completeMatchMock.mockResolvedValue(resolveMatch(input.matches[0], 'COMPLETED'))
    renderControlRoom()
    await screen.findByRole('heading', { name: 'Wednesday Badminton' })
    await chooseWinner(user, 'A')
    await user.click(
      within(playingCourtCard()).getByRole('button', { name: 'Kết thúc trận' }),
    )

    await waitFor(() => expect(getSessionMatchesMock).toHaveBeenCalledTimes(2))
    expect(within(playingCourtCard()).getByText('Đang chơi')).toBeVisible()
    expect(within(playingCourtCard()).getByLabelText('Đội thắng')).toHaveValue('A')
    expect(screen.getByRole('heading', { name: 'Đang chơi' }).closest('section')).toHaveTextContent('Giang Vo')
  })

  it('reconciles three reads and retains GET state after a Complete 409', async () => {
    const user = userEvent.setup()
    arrangeReadSuccess()
    completeMatchMock.mockRejectedValue(new HttpError(409, 'Conflict'))
    renderControlRoom()
    await screen.findByRole('heading', { name: 'Wednesday Badminton' })
    await chooseWinner(user, 'A')
    await user.click(
      within(playingCourtCard()).getByRole('button', { name: 'Kết thúc trận' }),
    )

    await waitFor(() => expect(getSessionMatchesMock).toHaveBeenCalledTimes(2))
    expect(completeMatchMock).toHaveBeenCalledOnce()
    expect(getSessionParticipantsMock).toHaveBeenCalledTimes(2)
    expect(getSessionCourtsMock).toHaveBeenCalledTimes(2)
    expect(getSessionMock).toHaveBeenCalledTimes(1)
    expect(within(playingCourtCard()).getAllByRole('alert').at(-1)).toHaveTextContent(
      'Tài nguyên trực tiếp đã thay đổi. Trạng thái trận hiện tại đã được tải lại.',
    )
    expect(within(playingCourtCard()).getByText('Đang chơi')).toBeVisible()
  })

  it('does not retry an unknown Complete outcome and lets refreshed GETs resolve it', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    arrangeResolvedReads(input, 'COMPLETED')
    completeMatchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    renderControlRoom()
    await screen.findByRole('heading', { name: 'Wednesday Badminton' })
    await chooseWinner(user, 'A')
    await user.click(
      within(playingCourtCard()).getByRole('button', { name: 'Kết thúc trận' }),
    )

    await waitFor(() => expect(getSessionMatchesMock).toHaveBeenCalledTimes(2))
    expect(completeMatchMock).toHaveBeenCalledOnce()
    expect(getSessionParticipantsMock).toHaveBeenCalledTimes(2)
    expect(getSessionCourtsMock).toHaveBeenCalledTimes(2)
    expect(getSessionMock).toHaveBeenCalledTimes(1)
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Kết thúc trận' })).not.toBeInTheDocument(),
    )
    expect(within(playingCourtCard()).getByText('Sẵn sàng')).toBeVisible()
  })

  it('shows safe scoped feedback when an unknown Complete outcome remains PLAYING', async () => {
    const user = userEvent.setup()
    arrangeReadSuccess()
    completeMatchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    renderControlRoom()
    await screen.findByRole('heading', { name: 'Wednesday Badminton' })
    await chooseWinner(user, 'A')

    await user.click(
      within(playingCourtCard()).getByRole('button', { name: 'Kết thúc trận' }),
    )

    await waitFor(() => expect(getSessionMatchesMock).toHaveBeenCalledTimes(2))
    expect(completeMatchMock).toHaveBeenCalledOnce()
    expect(within(playingCourtCard()).getByRole('alert')).toHaveTextContent(
      'Mất kết nối nên chưa xác định được kết quả. Dữ liệu đã được tải lại; hãy kiểm tra trận đã kết thúc hay chưa.',
    )
    expect(within(playingCourtCard()).getByText('Đang chơi')).toBeVisible()
    expect(within(playingCourtCard()).getByLabelText('Đội thắng')).toHaveValue('A')
  })
})

describe('Cancel Match lifecycle', () => {
  it('cancels CREATED and rereads Matches, Participants, and Courts for race safety', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    const created = input.matches.find((match) => match.status === 'CREATED')
    if (created === undefined) {
      throw new Error('Expected a CREATED Match fixture')
    }
    const cancelled = resolveMatch(created, 'CANCELLED')
    cancelMatchMock.mockResolvedValue(cancelled)
    getSessionMatchesMock
      .mockResolvedValueOnce(input.matches)
      .mockResolvedValue(
        input.matches.map((match) => (match.id === created.id ? cancelled : match)),
      )
    renderControlRoom()
    await screen.findByRole('heading', { name: 'Wednesday Badminton' })

    await requestCancel(user, createdMatchCard())

    await waitFor(() => expect(getSessionMatchesMock).toHaveBeenCalledTimes(2))
    expect(cancelMatchMock).toHaveBeenCalledOnce()
    expect(getSessionParticipantsMock).toHaveBeenCalledTimes(2)
    expect(getSessionCourtsMock).toHaveBeenCalledTimes(2)
    expect(getSessionMock).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Đã tạo trực tiếp')).not.toBeInTheDocument()
    expect(screen.getByText('Sẵn sàng')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Đang chờ' }).closest('section')).toHaveTextContent('An Nguyen')
  })

  it('cancels PLAYING and renders resource release from GET data', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    const { resolved } = arrangeResolvedReads(input, 'CANCELLED')
    cancelMatchMock.mockResolvedValue(resolved)
    renderControlRoom()
    await screen.findByRole('heading', { name: 'Wednesday Badminton' })

    await requestCancel(user, playingCourtCard())

    await waitFor(() => expect(getSessionMatchesMock).toHaveBeenCalledTimes(2))
    expect(getSessionParticipantsMock).toHaveBeenCalledTimes(2)
    expect(getSessionCourtsMock).toHaveBeenCalledTimes(2)
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Kết thúc trận' })).not.toBeInTheDocument(),
    )
    expect(within(playingCourtCard()).getByText('Sẵn sàng')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Đang chờ' }).closest('section')).toHaveTextContent('Giang Vo')
  })

  it('keeps PLAYING state when Cancel is pending or only its POST response is CANCELLED', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    const request = deferred<MatchResponse>()
    cancelMatchMock.mockReturnValue(request.promise)
    renderControlRoom()
    await screen.findByRole('heading', { name: 'Wednesday Badminton' })
    const card = playingCourtCard()
    await user.click(within(card).getByRole('button', { name: 'Hủy trận' }))
    await user.click(within(card).getByRole('button', { name: 'Xác nhận hủy' }))

    const pendingButton = within(card).getByRole('button', { name: 'Đang hủy…' })
    expect(pendingButton).toBeDisabled()
    expect(within(card).getByText('Đang chơi')).toBeVisible()
    expect(within(card).getByRole('button', { name: 'Kết thúc trận' })).toBeDisabled()
    expect(screen.getByRole('heading', { name: 'Đang chơi' }).closest('section')).toHaveTextContent('Giang Vo')
    await user.click(pendingButton)
    await user.click(within(card).getByRole('button', { name: 'Kết thúc trận' }))
    expect(cancelMatchMock).toHaveBeenCalledOnce()
    expect(completeMatchMock).not.toHaveBeenCalled()

    request.resolve(resolveMatch(input.matches[0], 'CANCELLED'))
    await waitFor(() => expect(getSessionMatchesMock).toHaveBeenCalledTimes(2))
    expect(within(playingCourtCard()).getByText('Đang chơi')).toBeVisible()
  })

  it('blocks same-Match Cancel while Start is pending', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    const request = deferred<MatchResponse>()
    startMatchMock.mockReturnValue(request.promise)
    renderControlRoom()
    await screen.findByRole('heading', { name: 'Wednesday Badminton' })
    const card = createdMatchCard()
    await user.click(within(card).getByRole('button', { name: 'Bắt đầu trận' }))

    expect(within(card).getByRole('button', { name: 'Đang bắt đầu…' })).toBeDisabled()
    expect(within(card).getByRole('button', { name: 'Hủy trận' })).toBeDisabled()
    await user.click(within(card).getByRole('button', { name: 'Hủy trận' }))
    expect(startMatchMock).toHaveBeenCalledOnce()
    expect(cancelMatchMock).not.toHaveBeenCalled()

    request.resolve(input.matches[1])
    await waitFor(() => expect(getSessionMatchesMock).toHaveBeenCalledTimes(2))
  })

  it('reconciles three reads and keeps GET state after a Cancel 409', async () => {
    const user = userEvent.setup()
    arrangeReadSuccess()
    cancelMatchMock.mockRejectedValue(new HttpError(409, 'Conflict'))
    renderControlRoom()
    await screen.findByRole('heading', { name: 'Wednesday Badminton' })
    const card = playingCourtCard()

    await requestCancel(user, card)

    await waitFor(() => expect(getSessionMatchesMock).toHaveBeenCalledTimes(2))
    expect(cancelMatchMock).toHaveBeenCalledOnce()
    expect(getSessionParticipantsMock).toHaveBeenCalledTimes(2)
    expect(getSessionCourtsMock).toHaveBeenCalledTimes(2)
    expect(getSessionMock).toHaveBeenCalledTimes(1)
    expect(within(card).getAllByRole('alert').at(-1)).toHaveTextContent(
      'Tài nguyên trực tiếp đã thay đổi. Trạng thái trận hiện tại đã được tải lại.',
    )
    expect(within(card).getByText('Đang chơi')).toBeVisible()
  })

  it('does not retry an unknown Cancel outcome and lets refreshed GETs decide', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    arrangeResolvedReads(input, 'CANCELLED')
    cancelMatchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    renderControlRoom()
    await screen.findByRole('heading', { name: 'Wednesday Badminton' })

    await requestCancel(user, playingCourtCard())

    await waitFor(() => expect(getSessionMatchesMock).toHaveBeenCalledTimes(2))
    expect(cancelMatchMock).toHaveBeenCalledOnce()
    expect(getSessionParticipantsMock).toHaveBeenCalledTimes(2)
    expect(getSessionCourtsMock).toHaveBeenCalledTimes(2)
    expect(getSessionMock).toHaveBeenCalledTimes(1)
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Kết thúc trận' })).not.toBeInTheDocument(),
    )
    expect(within(playingCourtCard()).getByText('Sẵn sàng')).toBeVisible()
  })

  it('shows safe scoped feedback when an unknown Cancel outcome remains PLAYING', async () => {
    const user = userEvent.setup()
    arrangeReadSuccess()
    cancelMatchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    renderControlRoom()
    await screen.findByRole('heading', { name: 'Wednesday Badminton' })
    const card = playingCourtCard()

    await requestCancel(user, card)

    await waitFor(() => expect(getSessionMatchesMock).toHaveBeenCalledTimes(2))
    expect(cancelMatchMock).toHaveBeenCalledOnce()
    expect(within(card).getByRole('alert')).toHaveTextContent(
      'Mất kết nối nên chưa xác định được kết quả. Dữ liệu đã được tải lại; hãy kiểm tra trận đã bị hủy hay chưa.',
    )
    expect(within(card).getByText('Đang chơi')).toBeVisible()
  })

  it('keeps lifecycle guards target-scoped across different Matches', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    const completeRequest = deferred<MatchResponse>()
    const cancelRequest = deferred<MatchResponse>()
    completeMatchMock.mockReturnValue(completeRequest.promise)
    cancelMatchMock.mockReturnValue(cancelRequest.promise)
    renderControlRoom()
    await screen.findByRole('heading', { name: 'Wednesday Badminton' })
    await chooseWinner(user, 'A')

    await user.click(
      within(playingCourtCard()).getByRole('button', { name: 'Kết thúc trận' }),
    )
    const createdCard = createdMatchCard()
    expect(
      within(createdCard).getByRole('button', { name: 'Hủy trận' }),
    ).toBeEnabled()
    await requestCancel(user, createdCard)

    expect(completeMatchMock).toHaveBeenCalledOnce()
    expect(cancelMatchMock).toHaveBeenCalledOnce()

    completeRequest.resolve(resolveMatch(input.matches[0], 'COMPLETED'))
    cancelRequest.resolve(resolveMatch(input.matches[1], 'CANCELLED'))
    await waitFor(() => expect(getSessionMatchesMock).toHaveBeenCalledTimes(3))
  })
})
