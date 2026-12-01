import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PropsWithChildren } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SessionResponse, SessionStatus } from '../../api/contracts'
import { HttpError } from '../../api/http'
import {
  cancelSession,
  completeSession,
  getPlayers,
  getSession,
  getSessionCourts,
  getSessionMatches,
  getSessionParticipants,
  getVenue,
  getVenueCourts,
} from '../../api/liveSessionApi'
import { createLiveSessionInput } from '../../test/liveSessionFixtures'
import { getSessionMatchPlans } from '../../api/matchPlanApi'
import { startSetupSession } from '../../api/sessionSetupApi'
import { LiveSessionScreen } from './LiveSessionPage'
import { useLiveSessionData } from './useLiveSessionData'

vi.mock('../../api/liveSessionApi', () => ({
  cancelMatch: vi.fn(),
  cancelSession: vi.fn(),
  checkInParticipant: vi.fn(),
  completeMatch: vi.fn(),
  completeSession: vi.fn(),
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
vi.mock('../../api/sessionSetupApi', () => ({
  startSetupSession: vi.fn(),
}))

const SESSION_ID = 'session-1'
const NOW = new Date('2026-09-02T10:00:00Z')
const queryClients: QueryClient[] = []

const cancelSessionMock = vi.mocked(cancelSession)
const completeSessionMock = vi.mocked(completeSession)
const startSetupSessionMock = vi.mocked(startSetupSession)
const getPlayersMock = vi.mocked(getPlayers)
const getSessionMock = vi.mocked(getSession)
const getSessionCourtsMock = vi.mocked(getSessionCourts)
const getSessionMatchesMock = vi.mocked(getSessionMatches)
const getSessionParticipantsMock = vi.mocked(getSessionParticipants)
const getVenueMock = vi.mocked(getVenue)
const getVenueCourtsMock = vi.mocked(getVenueCourts)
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

function sessionWithStatus(
  session: SessionResponse,
  status: SessionStatus,
): SessionResponse {
  return {
    ...session,
    status,
    startedAt: status === 'PLANNED' ? null : session.startedAt,
    completedAt:
      status === 'COMPLETED' ? '2026-09-02T10:05:00Z' : null,
    cancelledAt:
      status === 'CANCELLED' ? '2026-09-02T10:05:00Z' : null,
    version: session.version + 1,
  }
}

function arrangeReadSuccess({
  session,
  matches,
}: {
  readonly session?: SessionResponse
  readonly matches?: ReturnType<typeof createLiveSessionInput>['matches']
} = {}) {
  const input = createLiveSessionInput()
  getSessionMock.mockResolvedValue(session ?? input.session)
  getSessionParticipantsMock.mockResolvedValue(input.participants)
  getSessionCourtsMock.mockResolvedValue(input.sessionCourts)
  getPlayersMock.mockResolvedValue(input.players)
  getSessionMatchesMock.mockResolvedValue(matches ?? input.matches)
  getSessionMatchPlansMock.mockResolvedValue(input.matchPlans)
  getVenueMock.mockResolvedValue(input.venue)
  getVenueCourtsMock.mockResolvedValue(input.venueCourts)
  return input
}

function renderControlRoom() {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: { retry: 3 },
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

  return { queryClient, ...render(<Harness />, { wrapper: Wrapper }) }
}

function sessionHeader() {
  const header = screen
    .getByRole('heading', { name: 'Wednesday Badminton' })
    .closest('header')
  if (header === null) {
    throw new Error('Expected the Session header')
  }
  return header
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
    throw new Error('Expected a CREATED Match card in planning history')
  }
  return card
}

async function confirmComplete(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Kết thúc phiên' }))
  await user.click(screen.getByRole('button', { name: 'Xác nhận kết thúc' }))
}

async function confirmStart(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Bắt đầu phiên' }))
  await user.click(screen.getByRole('button', { name: 'Xác nhận bắt đầu' }))
}

async function confirmCancel(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Hủy phiên' }))
  await user.click(screen.getByRole('button', { name: 'Xác nhận hủy' }))
}

async function expectRuntimeReadsTwice() {
  await waitFor(() => {
    expect(getSessionMock).toHaveBeenCalledTimes(2)
    expect(getSessionMatchesMock).toHaveBeenCalledTimes(2)
    expect(getSessionParticipantsMock).toHaveBeenCalledTimes(2)
    expect(getSessionCourtsMock).toHaveBeenCalledTimes(2)
  })
  expect(getPlayersMock).toHaveBeenCalledTimes(1)
  expect(getVenueMock).toHaveBeenCalledTimes(1)
  expect(getVenueCourtsMock).toHaveBeenCalledTimes(1)
}

beforeEach(() => {
  vi.resetAllMocks()
})

afterEach(() => {
  queryClients.forEach((queryClient) => queryClient.clear())
  queryClients.length = 0
})

describe('Session lifecycle action matrix', () => {
  it('offers Start and Cancel but not Complete for a PLANNED Session', async () => {
    const input = createLiveSessionInput()
    arrangeReadSuccess({
      session: sessionWithStatus(input.session, 'PLANNED'),
      matches: input.matches.filter((match) => match.status !== 'PLAYING'),
    })
    renderControlRoom()

    expect(
      await screen.findByRole('button', { name: 'Bắt đầu phiên' }),
    ).toBeEnabled()
    expect(
      screen.getByRole('button', { name: 'Hủy phiên' }),
    ).toBeEnabled()
    expect(
      screen.queryByRole('button', { name: 'Kết thúc phiên' }),
    ).not.toBeInTheDocument()
  })

  it('offers Complete and Cancel for an IN_PROGRESS Session without a PLAYING Match', async () => {
    const input = arrangeReadSuccess()
    getSessionMatchesMock.mockResolvedValue(
      input.matches.filter((match) => match.status !== 'PLAYING'),
    )
    renderControlRoom()

    expect(
      await screen.findByRole('button', { name: 'Kết thúc phiên' }),
    ).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Hủy phiên' })).toBeEnabled()
    expect(
      screen.queryByRole('button', { name: 'Bắt đầu phiên' }),
    ).not.toBeInTheDocument()
  })

  it.each(['COMPLETED', 'CANCELLED'] as const)(
    'offers no Session terminal action for a %s Session',
    async (status) => {
      const input = createLiveSessionInput()
      arrangeReadSuccess({ session: sessionWithStatus(input.session, status) })
      renderControlRoom()

      await screen.findByRole('heading', { name: 'Wednesday Badminton' })
      expect(
        screen.queryByRole('heading', { name: 'Kết thúc phiên' }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Kết thúc phiên' }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Hủy phiên' }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Bắt đầu phiên' }),
      ).not.toBeInTheDocument()
    },
  )

  it('blocks Complete with an explanation but keeps Cancel available for a PLAYING Match', async () => {
    arrangeReadSuccess()
    renderControlRoom()

    expect(
      await screen.findByRole('button', { name: 'Kết thúc phiên' }),
    ).toBeDisabled()
    expect(
      screen.getByText(/không thể kết thúc phiên khi đang có trận thi đấu/i),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Hủy phiên' })).toBeEnabled()
    expect(completeSessionMock).not.toHaveBeenCalled()
  })
})

describe('Session lifecycle authoritative reconciliation', () => {
  it('starts a reopened PLANNED Session by UUID and renders IN_PROGRESS only from refreshed GET', async () => {
    const user = userEvent.setup()
    const input = createLiveSessionInput()
    const plannedSession = sessionWithStatus(input.session, 'PLANNED')
    const startedSession = sessionWithStatus(input.session, 'IN_PROGRESS')
    arrangeReadSuccess({
      session: plannedSession,
      matches: input.matches.filter((match) => match.status !== 'PLAYING'),
    })
    getSessionMock
      .mockResolvedValueOnce(plannedSession)
      .mockResolvedValue(startedSession)
    startSetupSessionMock.mockResolvedValue(startedSession)
    const { queryClient } = renderControlRoom()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    expect(
      await screen.findByRole('button', { name: 'Bắt đầu phiên' }),
    ).toBeEnabled()
    expect(within(sessionHeader()).getByText('Đã lên kế hoạch')).toBeVisible()
    await confirmStart(user)

    await waitFor(() => expect(getSessionMock).toHaveBeenCalledTimes(2))
    expect(startSetupSessionMock).toHaveBeenCalledOnce()
    expect(startSetupSessionMock).toHaveBeenCalledWith(SESSION_ID)
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ['session', SESSION_ID],
      exact: true,
    })
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ['sessions'],
      exact: true,
    })
    expect(getSessionMatchesMock).toHaveBeenCalledOnce()
    expect(getSessionParticipantsMock).toHaveBeenCalledOnce()
    expect(getSessionCourtsMock).toHaveBeenCalledOnce()
    expect(within(sessionHeader()).getByText('Đang diễn ra')).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Bắt đầu phiên' }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Kết thúc phiên' }),
    ).toBeEnabled()
  })

  it('completes from refreshed GET while preserving a CREATED Match recovery path', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    const createdMatches = input.matches.filter(
      (match) => match.status === 'CREATED',
    )
    const completedSession = sessionWithStatus(input.session, 'COMPLETED')
    getSessionMock
      .mockResolvedValueOnce(input.session)
      .mockResolvedValue(completedSession)
    getSessionMatchesMock.mockResolvedValue(createdMatches)
    completeSessionMock.mockResolvedValue(completedSession)
    renderControlRoom()

    await screen.findByRole('button', { name: 'Kết thúc phiên' })
    await user.click(screen.getByRole('button', { name: 'Kết thúc phiên' }))
    expect(
      screen.getByText(/thao tác cuối cùng này không thể hoàn tác/i),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Xác nhận kết thúc' }))

    await expectRuntimeReadsTwice()
    expect(completeSessionMock).toHaveBeenCalledOnce()
    expect(completeSessionMock).toHaveBeenCalledWith(SESSION_ID)
    expect(within(sessionHeader()).getByText('Đã kết thúc')).toBeVisible()
    const matchCard = createdMatchCard()
    expect(
      within(matchCard).queryByRole('button', { name: 'Bắt đầu trận' }),
    ).not.toBeInTheDocument()
    expect(
      within(matchCard).getByRole('button', { name: 'Hủy trận' }),
    ).toBeEnabled()
  })

  it('cancels from refreshed GET without releasing a PLAYING Match, Court, or Participants', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    const cancelledSession = sessionWithStatus(input.session, 'CANCELLED')
    getSessionMock
      .mockResolvedValueOnce(input.session)
      .mockResolvedValue(cancelledSession)
    cancelSessionMock.mockResolvedValue(cancelledSession)
    renderControlRoom()

    await screen.findByRole('button', { name: 'Hủy phiên' })
    await user.click(screen.getByRole('button', { name: 'Hủy phiên' }))
    expect(
      screen.getByText(/trận đang chơi không tự kết thúc/i),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Xác nhận hủy' }))

    await expectRuntimeReadsTwice()
    expect(cancelSessionMock).toHaveBeenCalledOnce()
    expect(within(sessionHeader()).getByText('Đã hủy')).toBeVisible()
    const playingCourt = screen
      .getByRole('heading', { name: 'Bảng sân' })
      .closest('section')
    expect(playingCourt).not.toBeNull()
    const courtOne = within(playingCourt as HTMLElement)
      .getByRole('heading', { name: 'Court One' })
      .closest('article')
    expect(courtOne).not.toBeNull()
    expect(within(courtOne as HTMLElement).getByText('Đang chơi')).toBeVisible()
    expect(
      within(courtOne as HTMLElement).getByRole('button', {
        name: 'Kết thúc trận',
      }),
    ).toBeEnabled()
    expect(
      within(courtOne as HTMLElement).getByRole('button', {
        name: 'Hủy trận',
      }),
    ).toBeEnabled()
    const playingParticipants = screen
      .getByRole('heading', { name: 'Đang chơi' })
      .closest('section')
    expect(playingParticipants).not.toBeNull()
    expect(playingParticipants).toHaveTextContent('Giang Vo')
    expect(playingParticipants).toHaveTextContent('Linh Ho')
  })

  it.each([
    ['COMPLETE', 'COMPLETED'],
    ['CANCEL', 'CANCELLED'],
  ] as const)(
    'does not trust a %s POST response when refreshed GET remains IN_PROGRESS',
    async (action, responseStatus) => {
      const user = userEvent.setup()
      const input = arrangeReadSuccess()
      const matches = input.matches.filter(
        (match) => match.status !== 'PLAYING',
      )
      getSessionMatchesMock.mockResolvedValue(matches)
      const response = sessionWithStatus(input.session, responseStatus)
      if (action === 'COMPLETE') {
        completeSessionMock.mockResolvedValue(response)
      } else {
        cancelSessionMock.mockResolvedValue(response)
      }
      renderControlRoom()

      await screen.findByRole('button', {
        name: action === 'COMPLETE' ? 'Kết thúc phiên' : 'Hủy phiên',
      })
      if (action === 'COMPLETE') {
        await confirmComplete(user)
      } else {
        await confirmCancel(user)
      }

      await expectRuntimeReadsTwice()
      expect(within(sessionHeader()).getByText('Đang diễn ra')).toBeVisible()
      expect(
        screen.queryByText(responseStatus === 'COMPLETED' ? 'Đã kết thúc' : 'Đã hủy'),
      ).not.toBeInTheDocument()
    },
  )
})

describe('Session lifecycle pending and failure safety', () => {
  it('keeps PLANNED authoritative state and prevents replay while Start is pending', async () => {
    const user = userEvent.setup()
    const input = createLiveSessionInput()
    const plannedSession = sessionWithStatus(input.session, 'PLANNED')
    arrangeReadSuccess({
      session: plannedSession,
      matches: input.matches.filter((match) => match.status !== 'PLAYING'),
    })
    const request = deferred<SessionResponse>()
    startSetupSessionMock.mockReturnValue(request.promise)
    renderControlRoom()

    await screen.findByRole('button', { name: 'Bắt đầu phiên' })
    await user.click(screen.getByRole('button', { name: 'Bắt đầu phiên' }))
    const confirmButton = screen.getByRole('button', {
      name: 'Xác nhận bắt đầu',
    })
    fireEvent.click(confirmButton)
    fireEvent.click(confirmButton)

    expect(
      await screen.findByRole('button', { name: 'Đang bắt đầu…' }),
    ).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Hủy phiên' })).toBeDisabled()
    expect(within(sessionHeader()).getByText('Đã lên kế hoạch')).toBeVisible()
    expect(startSetupSessionMock).toHaveBeenCalledOnce()

    request.resolve(plannedSession)
    await waitFor(() => expect(getSessionMock).toHaveBeenCalledTimes(2))
  })

  it('shows a safe Start error, keeps PLANNED, and restores the Start action without retry', async () => {
    const user = userEvent.setup()
    const input = createLiveSessionInput()
    const plannedSession = sessionWithStatus(input.session, 'PLANNED')
    arrangeReadSuccess({
      session: plannedSession,
      matches: input.matches.filter((match) => match.status !== 'PLAYING'),
    })
    startSetupSessionMock.mockRejectedValue(new HttpError(409, 'Conflict'))
    renderControlRoom()

    await screen.findByRole('button', { name: 'Bắt đầu phiên' })
    await confirmStart(user)

    await waitFor(() => expect(getSessionMock).toHaveBeenCalledTimes(2))
    expect(startSetupSessionMock).toHaveBeenCalledOnce()
    expect(
      screen.getByText(
        'Trạng thái phiên đã thay đổi. Dữ liệu vận hành hiện tại đã được tải lại.',
      ),
    ).toBeVisible()
    expect(within(sessionHeader()).getByText('Đã lên kế hoạch')).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Bắt đầu phiên' }),
    ).toBeEnabled()
  })

  it('keeps GET state and blocks duplicate or competing commands while Complete is pending', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    getSessionMatchesMock.mockResolvedValue(
      input.matches.filter((match) => match.status !== 'PLAYING'),
    )
    const request = deferred<SessionResponse>()
    completeSessionMock.mockReturnValue(request.promise)
    renderControlRoom()

    await screen.findByRole('button', { name: 'Kết thúc phiên' })
    await user.click(screen.getByRole('button', { name: 'Kết thúc phiên' }))
    const confirmButton = screen.getByRole('button', { name: 'Xác nhận kết thúc' })
    fireEvent.click(confirmButton)
    fireEvent.click(confirmButton)

    expect(await screen.findByRole('button', { name: 'Đang kết thúc…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Hủy phiên' })).toBeDisabled()
    expect(within(sessionHeader()).getByText('Đang diễn ra')).toBeVisible()
    expect(completeSessionMock).toHaveBeenCalledOnce()
    expect(cancelSessionMock).not.toHaveBeenCalled()

    request.resolve(input.session)
    await expectRuntimeReadsTwice()
  })

  it('keeps GET state and blocks duplicate or competing commands while Cancel is pending', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    getSessionMatchesMock.mockResolvedValue(
      input.matches.filter((match) => match.status !== 'PLAYING'),
    )
    const request = deferred<SessionResponse>()
    cancelSessionMock.mockReturnValue(request.promise)
    renderControlRoom()

    await screen.findByRole('button', { name: 'Hủy phiên' })
    await user.click(screen.getByRole('button', { name: 'Hủy phiên' }))
    const confirmButton = screen.getByRole('button', { name: 'Xác nhận hủy' })
    fireEvent.click(confirmButton)
    fireEvent.click(confirmButton)

    expect(await screen.findByRole('button', { name: 'Đang hủy…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Kết thúc phiên' })).toBeDisabled()
    expect(within(sessionHeader()).getByText('Đang diễn ra')).toBeVisible()
    expect(cancelSessionMock).toHaveBeenCalledOnce()
    expect(completeSessionMock).not.toHaveBeenCalled()

    request.resolve(input.session)
    await expectRuntimeReadsTwice()
  })

  it('does not retry Complete after 409 and adopts the refreshed PLAYING Match blocker', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    const createdMatches = input.matches.filter(
      (match) => match.status === 'CREATED',
    )
    getSessionMatchesMock
      .mockResolvedValueOnce(createdMatches)
      .mockResolvedValue(input.matches)
    completeSessionMock.mockRejectedValue(new HttpError(409, 'Conflict'))
    renderControlRoom()

    await screen.findByRole('button', { name: 'Kết thúc phiên' })
    await confirmComplete(user)

    await expectRuntimeReadsTwice()
    expect(completeSessionMock).toHaveBeenCalledOnce()
    expect(
      screen.getByText('Trạng thái phiên đã thay đổi. Dữ liệu vận hành hiện tại đã được tải lại.'),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Kết thúc phiên' })).toBeDisabled()
    expect(
      screen.getByText(/không thể kết thúc phiên khi đang có trận thi đấu/i),
    ).toBeVisible()
  })

  it('does not retry Cancel after 409 and keeps feedback scoped to Session controls', async () => {
    const user = userEvent.setup()
    arrangeReadSuccess()
    cancelSessionMock.mockRejectedValue(new HttpError(409, 'Conflict'))
    renderControlRoom()

    await screen.findByRole('button', { name: 'Hủy phiên' })
    await confirmCancel(user)

    await expectRuntimeReadsTwice()
    expect(cancelSessionMock).toHaveBeenCalledOnce()
    const controls = screen.getByRole('heading', { name: 'Kết thúc phiên' }).closest('section')
    expect(controls).not.toBeNull()
    expect(
      within(controls as HTMLElement).getByRole('alert'),
    ).toHaveTextContent('Trạng thái phiên đã thay đổi')
  })

  it('reconciles a network-unknown Complete without replay and renders COMPLETED only from GET', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    const createdMatches = input.matches.filter(
      (match) => match.status === 'CREATED',
    )
    const completedSession = sessionWithStatus(input.session, 'COMPLETED')
    getSessionMock
      .mockResolvedValueOnce(input.session)
      .mockResolvedValue(completedSession)
    getSessionMatchesMock.mockResolvedValue(createdMatches)
    completeSessionMock.mockRejectedValue(new TypeError('Network lost'))
    renderControlRoom()

    await screen.findByRole('button', { name: 'Kết thúc phiên' })
    await confirmComplete(user)

    await expectRuntimeReadsTwice()
    expect(completeSessionMock).toHaveBeenCalledOnce()
    expect(within(sessionHeader()).getByText('Đã kết thúc')).toBeVisible()
  })

  it('reconciles a network-unknown Cancel without replay or claiming a definite failure', async () => {
    const user = userEvent.setup()
    const input = arrangeReadSuccess()
    getSessionMatchesMock.mockResolvedValue(
      input.matches.filter((match) => match.status !== 'PLAYING'),
    )
    cancelSessionMock.mockRejectedValue(new TypeError('Network lost'))
    renderControlRoom()

    await screen.findByRole('button', { name: 'Hủy phiên' })
    await confirmCancel(user)

    await expectRuntimeReadsTwice()
    expect(cancelSessionMock).toHaveBeenCalledOnce()
    expect(within(sessionHeader()).getByText('Đang diễn ra')).toBeVisible()
    expect(
      screen.getByText(
        'Mất kết nối nên chưa xác định được kết quả. Dữ liệu đã được tải lại; hãy kiểm tra phiên đã bị hủy hay chưa.',
      ),
    ).toBeVisible()
  })
})
