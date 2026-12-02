import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PropsWithChildren } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  MatchPlanResponse,
  MatchRecommendationResponse,
} from '../../api/contracts'
import { HttpError } from '../../api/http'
import {
  generateMatchmakingRecommendation,
  queueMatchmakingRecommendation,
} from '../../api/matchmakingApi'
import type { CourtView, ParticipantView } from './liveSessionModel'
import { MatchmakingRecommendation } from './MatchmakingRecommendation'

vi.mock('../../api/matchmakingApi', () => ({
  acceptMatchmakingRecommendation: vi.fn(),
  queueMatchmakingRecommendation: vi.fn(),
  generateMatchmakingRecommendation: vi.fn(),
}))

const generateMock = vi.mocked(generateMatchmakingRecommendation)
const queueMock = vi.mocked(queueMatchmakingRecommendation)
const queryClients: QueryClient[] = []
const algorithmVersion =
  'fairness-anchor-level-session-count-rating-sum-v3'

const court: CourtView = {
  sessionCourtId: 'session-court-2',
  name: 'Sân Hai',
  status: 'AVAILABLE',
  activeMatch: null,
  dataUnavailable: false,
}

const participants: readonly ParticipantView[] = [
  ['participant-1', 'An Nguyen', 'WEAK', 'Yếu', '30 phút'],
  ['participant-2', 'Bao Tran', 'WEAK_PLUS', 'Yếu+', '25 phút'],
  ['participant-3', 'Chi Le', 'INTERMEDIATE_MINUS', 'TB-', '20 phút'],
  ['participant-4', 'Dung Pham', 'INTERMEDIATE', 'TB', '15 phút'],
].map(([sessionParticipantId, displayName, skillLevel, skillLabel, waitingDuration], index) => ({
  sessionParticipantId,
  participantCode: index + 1,
  buddyPairId: null,
  displayName,
  status: 'WAITING',
  skillLevel,
  skillLabel,
  waitingSince: '2026-09-02T09:30:00Z',
  waitingDuration,
  dataUnavailable: false,
  completedMatchCount: 0,
  plannedMatchCount: 0,
  planningLabel: null,
})) as readonly ParticipantView[]

function recommendedPlayer(
  sessionParticipantId: string,
  playerId: string,
  teamSide: 'A' | 'B',
  teamSlot: 1 | 2,
) {
  return {
    sessionParticipantId,
    playerId,
    teamSide,
    teamSlot,
    waitingSince: '2026-09-02T09:30:00Z',
    waitingSeconds: 1800,
    sessionMatchesPlayed: 0,
    ratingValue: 25,
    uncertainty: 8.33,
    ratedMatches: 0,
    ratingBasis: 'INITIAL_PRIOR' as const,
  }
}

const recommendation: MatchRecommendationResponse = {
  outcome: 'RECOMMENDED',
  algorithmVersion,
  evaluationTime: '2026-09-02T10:00:00Z',
  sessionId: 'session-1',
  sessionCourtId: court.sessionCourtId,
  sportCode: 'BADMINTON',
  matchFormat: 'DOUBLES',
  eligiblePlayerCount: 5,
  teamA: {
    slot1: {
      ...recommendedPlayer('participant-1', 'player-1', 'A', 1),
      sessionMatchesPlayed: 2,
      ratedMatches: 12,
      ratingBasis: 'PERSISTED',
    },
    slot2: recommendedPlayer('participant-4', 'player-4', 'A', 2),
  },
  teamB: {
    slot1: recommendedPlayer('participant-2', 'player-2', 'B', 1),
    slot2: recommendedPlayer('participant-3', 'player-3', 'B', 2),
  },
  teamARatingTotal: 50,
  teamBRatingTotal: 50,
  ratingDifference: 0,
  immediateQuartetRepeat: false,
  teammateRepeatCount: 0,
  opponentRepeatCount: 0,
  oldestWaitingSince: '2026-09-02T09:30:00Z',
  explanation: {
    explanationVersion: 1,
    skillLevelSpread: 1,
    sessionMatchCountSpread: 2,
    selectedBuddyPairCount: 0,
    immediateQuartetRepeat: false,
    teammateRepeatCount: 0,
    opponentRepeatCount: 0,
    ratingDifference: 0,
    oldestWaitingSeconds: 1800,
    priorityOrder: [
      'SKILL_LEVEL_SPREAD',
      'SESSION_MATCH_COUNT_FAIRNESS',
      'IMMEDIATE_QUARTET_REPEAT',
      'TEAMMATE_REPEAT',
      'OPPONENT_REPEAT',
      'RATING_DIFFERENCE',
      'WAITING_TIME',
      'DETERMINISTIC_TIE_BREAK',
    ],
  },
}

const queuedRecommendationPlan: MatchPlanResponse = {
  id: 'recommended-plan-1',
  sessionId: 'session-1',
  sessionCourtId: court.sessionCourtId,
  source: 'RECOMMENDATION',
  status: 'QUEUED',
  queuePosition: 1,
  startedMatchId: null,
  participants: [
    {
      id: 'plan-participant-1',
      sessionParticipantId: 'participant-1',
      teamSide: 'A',
      teamSlot: 1,
    },
    {
      id: 'plan-participant-2',
      sessionParticipantId: 'participant-4',
      teamSide: 'A',
      teamSlot: 2,
    },
    {
      id: 'plan-participant-3',
      sessionParticipantId: 'participant-2',
      teamSide: 'B',
      teamSlot: 1,
    },
    {
      id: 'plan-participant-4',
      sessionParticipantId: 'participant-3',
      teamSide: 'B',
      teamSlot: 2,
    },
  ],
  createdAt: '2026-09-02T10:00:00Z',
  startedAt: null,
  cancelledAt: null,
  updatedAt: '2026-09-02T10:00:00Z',
  version: 0,
}

function deferred<T>() {
  let resolvePromise: (value: T | PromiseLike<T>) => void = () => {
    throw new Error('Deferred promise resolver is unavailable')
  }
  const promise = new Promise<T>((resolve) => {
    resolvePromise = resolve
  })
  return { promise, resolve: resolvePromise }
}

function renderRecommendation(courtOverride: CourtView = court) {
    const queryClient = new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
      queries: { retry: false },
    },
  })
  queryClients.push(queryClient)
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    )
  }
  const rendered = render(
    <MatchmakingRecommendation
      sessionId="session-1"
      court={courtOverride}
      participants={participants}
    />,
    { wrapper: Wrapper },
  )
  return { ...rendered, queryClient }
}

async function generate(user: ReturnType<typeof userEvent.setup>) {
  generateMock.mockResolvedValue(recommendation)
  await user.click(screen.getByRole('button', { name: 'Tạo đề xuất ghép trận' }))
  await screen.findByRole('button', { name: 'Đưa vào hàng chờ' })
}

beforeEach(() => {
  vi.resetAllMocks()
})

afterEach(() => {
  queryClients.forEach((queryClient) => queryClient.clear())
  queryClients.length = 0
})

describe('Matchmaking recommendation', () => {
  it('shows the generated teams under the correct Court without raw identifiers', async () => {
    const user = userEvent.setup()
    renderRecommendation()
    await generate(user)

    const proposal = screen.getByRole('region', {
      name: 'Đề xuất trận cho Sân Hai',
    })
    expect(
      within(proposal).getByRole('heading', { name: 'Sân Hai' }),
    ).toBeVisible()

    expect(
      within(proposal).getByRole('heading', {
        name: 'Đội A · Tổng điểm xếp hạng 50,0',
      }),
    ).toBeVisible()

    expect(
      within(proposal).getByRole('heading', {
        name: 'Đội B · Tổng điểm xếp hạng 50,0',
      }),
    ).toBeVisible()

    expect(
      within(proposal).getAllByText(
        'Điểm xếp hạng: 25,0 · Điểm khởi tạo',
      ),
    ).toHaveLength(3)

    expect(
      within(proposal).getAllByText('Trong phiên: 0 trận hoàn tất'),
    ).toHaveLength(3)

    expect(
      within(proposal).getByText('Trong phiên: 2 trận hoàn tất'),
    ).toBeVisible()

    expect(
      within(proposal).getByText(
        'Điểm xếp hạng: 25,0 · điểm xếp hạng từ 12 trận',
      ),
    ).toBeVisible()

    expect(
      within(proposal).getByText(
        /Chênh lệch điểm xếp hạng giữa hai đội:/,
      ),
    ).toBeVisible()

    expect(
      within(proposal).getByRole('heading', { name: 'Vì sao đề xuất này?' }),
    ).toBeVisible()
    const explanation = within(proposal).getByLabelText('Lý do đề xuất')
    expect(explanation).toHaveTextContent('Có người đã chờ ít nhất 30 phút')
    expect(explanation).toHaveTextContent('Chênh trình độ hồ sơ tối đa: 1 bậc')
    expect(explanation).toHaveTextContent('Chênh số trận đã chơi trong phiên: 2 trận')
    expect(explanation).toHaveTextContent('Không lặp ngay cùng nhóm 4 người')
    expect(explanation).toHaveTextContent('Lặp đồng đội: 0')
    expect(explanation).toHaveTextContent(
      'độ gần trình độ hồ sơ → cân bằng số trận trong phiên',
    )

    expect(
      within(proposal).getByText(
        /Ghép trận cân đội bằng điểm xếp hạng hiện tại/,
      ),
    ).toBeVisible()
    expect(within(proposal).getByText('An Nguyen')).toBeVisible()
    expect(
      within(proposal).getByText('Trình độ: Yếu'),
    ).toBeVisible()
    expect(within(proposal).getByText('Chờ 30 phút')).toBeVisible()
    expect(proposal).not.toHaveTextContent('participant-1')
    expect(proposal).not.toHaveTextContent(algorithmVersion)
    expect(
      within(proposal).queryByRole('button', { name: 'Chấp nhận & bắt đầu' }),
    ).not.toBeInTheDocument()
  })

  it('guards duplicate Generate and does not retry it', async () => {
    const user = userEvent.setup()
    const request = deferred<MatchRecommendationResponse>()
    generateMock.mockReturnValue(request.promise)
    const { queryClient } = renderRecommendation()

    const button = screen.getByRole('button', { name: 'Tạo đề xuất ghép trận' })
    await user.click(button)
    await user.click(screen.getByRole('button', { name: 'Đang tạo đề xuất…' }))
    expect(generateMock).toHaveBeenCalledOnce()
    expect(
      queryClient
        .getMutationCache()
        .getAll()
        .map((mutation) => mutation.options.retry),
    ).toEqual([false])
    expect(
      queryClient
        .getQueryCache()
        .findAll()
        .some((query) => query.queryKey.includes('match-recommendations')),
    ).toBe(false)

    request.resolve(recommendation)
    await screen.findByRole('button', { name: 'Đưa vào hàng chờ' })
  })

  it('dismisses only local state and leaves manual Queue selection as the fallback', async () => {
    const user = userEvent.setup()
    renderRecommendation()
    await generate(user)

    await user.click(screen.getByRole('button', { name: 'Bỏ đề xuất' }))

    expect(
      screen.getByRole('button', { name: 'Tạo đề xuất ghép trận' }),
    ).toBeEnabled()
    expect(screen.getByText(/Xếp vào hàng chờ/i)).toBeVisible()
  })

  it('shows an unavailable outcome as scoped guidance without fabricating teams', async () => {
    const user = userEvent.setup()
    generateMock.mockResolvedValue({
      outcome: 'UNAVAILABLE',
      algorithmVersion: recommendation.algorithmVersion,
      evaluationTime: recommendation.evaluationTime,
      sessionId: recommendation.sessionId,
      sessionCourtId: recommendation.sessionCourtId,
      sportCode: recommendation.sportCode,
      matchFormat: recommendation.matchFormat,
      eligiblePlayerCount: 3,
      reason: 'INSUFFICIENT_ELIGIBLE_PLAYERS',
    })
    renderRecommendation()

    await user.click(
      screen.getByRole('button', { name: 'Tạo đề xuất ghép trận' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa đủ bốn người chơi',
    )
    expect(
      screen.queryByRole('button', { name: 'Chấp nhận & bắt đầu' }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Tạo đề xuất ghép trận' }),
    ).toBeEnabled()
  })

  it('queues exact recommendation evidence and reconciles MatchPlans', async () => {
    const user = userEvent.setup()
    queueMock.mockResolvedValue(queuedRecommendationPlan)

    const { queryClient } = renderRecommendation()
    const refetch = vi.spyOn(queryClient, 'refetchQueries')

    await generate(user)

    await user.click(
      screen.getByRole('button', { name: 'Đưa vào hàng chờ' }),
    )

    await waitFor(() => expect(queueMock).toHaveBeenCalledOnce())

    expect(queueMock).toHaveBeenCalledWith(
      'session-1',
      'session-court-2',
      {
        algorithmVersion,
        assignments: [
          {
            sessionParticipantId: 'participant-1',
            teamSide: 'A',
            teamSlot: 1,
          },
          {
            sessionParticipantId: 'participant-4',
            teamSide: 'A',
            teamSlot: 2,
          },
          {
            sessionParticipantId: 'participant-2',
            teamSide: 'B',
            teamSlot: 1,
          },
          {
            sessionParticipantId: 'participant-3',
            teamSide: 'B',
            teamSlot: 2,
          },
        ],
      },
    )

    expect(
      queryClient
        .getMutationCache()
        .getAll()
        .find(
          (mutation) =>
            mutation.options.mutationKey?.[0] ===
            'queueMatchmakingRecommendation',
        )?.options.retry,
    ).toBe(false)

    await waitFor(() =>
      expect(refetch).toHaveBeenCalledWith(
        {
          queryKey: ['sessionMatchPlans', 'session-1'],
          exact: true,
          type: 'active',
        },
        { throwOnError: true },
      ),
    )
    expect(refetch).toHaveBeenCalledWith(
      {
        queryKey: ['sessionParticipants', 'session-1'],
        exact: true,
        type: 'active',
      },
      { throwOnError: true },
    )

    expect(
      screen.queryByRole('button', { name: 'Chấp nhận & bắt đầu' }),
    ).not.toBeInTheDocument()
  })

  it('blocks duplicate Queue submission while the request is pending', async () => {
    const user = userEvent.setup()
    const request = deferred<MatchPlanResponse>()
    queueMock.mockReturnValue(request.promise)
    renderRecommendation()
    await generate(user)

    await user.click(
      screen.getByRole('button', { name: 'Đưa vào hàng chờ' }),
    )
    const pendingButton = screen.getByRole('button', {
      name: 'Đang đưa vào hàng chờ…',
    })
    expect(pendingButton).toBeDisabled()
    await user.click(pendingButton)
    expect(queueMock).toHaveBeenCalledOnce()

    request.resolve(queuedRecommendationPlan)
    await screen.findByRole('button', { name: 'Tạo đề xuất ghép trận' })
  })

  it.each(['PLAYING', 'UNAVAILABLE'] as const)(
    'allows recommendation Queue while Court is %s without exposing immediate Accept',
    async (status) => {
      const user = userEvent.setup()

      renderRecommendation({
        ...court,
        status,
      })

      await generate(user)

      expect(
        screen.queryByRole('button', {
          name: 'Chấp nhận & bắt đầu',
        }),
      ).not.toBeInTheDocument()

      expect(
        screen.getByRole('button', {
          name: 'Đưa vào hàng chờ',
        }),
      ).toBeEnabled()

      expect(generateMock).toHaveBeenCalledOnce()
    },
  )

  it('treats a known stale Queue conflict as failed and requires a new recommendation', async () => {
    const user = userEvent.setup()

    queueMock.mockRejectedValue(
      new HttpError(409, 'Submitted recommendation is stale'),
    )

    renderRecommendation()
    await generate(user)

    await user.click(
      screen.getByRole('button', { name: 'Đưa vào hàng chờ' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Đề xuất không còn hợp lệ để thêm vào hàng chờ',
    )

    expect(queueMock).toHaveBeenCalledOnce()

    expect(
      screen.queryByRole('button', {
        name: 'Chấp nhận & bắt đầu',
      }),
    ).not.toBeInTheDocument()

    expect(
      screen.getByRole('button', {
        name: 'Tạo đề xuất ghép trận',
      }),
    ).toBeEnabled()
  })

  it('uses a newly observed MatchPlan as authoritative truth after a lost Queue response', async () => {
    const user = userEvent.setup()

    queueMock.mockRejectedValue(new TypeError('Failed to fetch'))

    const { queryClient } = renderRecommendation()

    vi.spyOn(queryClient, 'refetchQueries').mockImplementation(
      async (filters) => {
        if (filters?.queryKey?.[0] === 'sessionMatchPlans') {
          queryClient.setQueryData(
            ['sessionMatchPlans', 'session-1'],
            [queuedRecommendationPlan],
          )
        }
      },
    )

    await generate(user)

    await user.click(
      screen.getByRole('button', { name: 'Đưa vào hàng chờ' }),
    )

    await screen.findByRole('button', { name: 'Tạo đề xuất ghép trận' })

    expect(queueMock).toHaveBeenCalledOnce()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('blocks blind Queue retry when the server outcome cannot be determined', async () => {
    const user = userEvent.setup()

    queueMock.mockRejectedValue(new TypeError('Failed to fetch'))

    const { queryClient } = renderRecommendation()

    vi.spyOn(queryClient, 'refetchQueries').mockRejectedValue(
      new TypeError('Failed to refresh'),
    )

    await generate(user)

    await user.click(
      screen.getByRole('button', { name: 'Đưa vào hàng chờ' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Không xác định được đề xuất đã được thêm vào hàng chờ hay chưa',
    )

    expect(
      screen.getByRole('button', {
        name: 'Đưa vào hàng chờ',
      }),
    ).toBeDisabled()

    expect(
      screen.getByRole('button', {
        name: 'Kiểm tra lại',
      }),
    ).toBeEnabled()

    await user.click(
      screen.getByRole('button', {
        name: 'Đưa vào hàng chờ',
      }),
    )

    expect(queueMock).toHaveBeenCalledOnce()
  })

  it('clears an uncertain proposal when Check again observes the created MatchPlan', async () => {
    const user = userEvent.setup()

    queueMock.mockRejectedValue(new TypeError('Failed to fetch'))

    const { queryClient } = renderRecommendation()
    const refetch = vi.spyOn(queryClient, 'refetchQueries')

    refetch.mockRejectedValueOnce(
      new TypeError('Failed to refresh'),
    )

    await generate(user)

    await user.click(
      screen.getByRole('button', { name: 'Đưa vào hàng chờ' }),
    )

    await screen.findByRole('button', { name: 'Kiểm tra lại' })

    queryClient.setQueryData(
      ['sessionMatchPlans', 'session-1'],
      [queuedRecommendationPlan],
    )

    refetch.mockResolvedValue(undefined)

    await user.click(
      screen.getByRole('button', { name: 'Kiểm tra lại' }),
    )

    await waitFor(() =>
      expect(
        screen.queryByRole('button', {
          name: 'Kiểm tra lại',
        }),
      ).not.toBeInTheDocument(),
    )

    expect(
      screen.queryByRole('button', {
        name: 'Chấp nhận & bắt đầu',
      }),
    ).not.toBeInTheDocument()

    expect(queueMock).toHaveBeenCalledOnce()
  })

  it('unblocks Queue after Check again confirms no new MatchPlan exists', async () => {
    const user = userEvent.setup()

    queueMock.mockRejectedValue(new TypeError('Failed to fetch'))

    renderRecommendation()
    await generate(user)

    await user.click(
      screen.getByRole('button', { name: 'Đưa vào hàng chờ' }),
    )

    expect(
      await screen.findByRole('button', { name: 'Kiểm tra lại' }),
    ).toBeEnabled()

    await user.click(
      screen.getByRole('button', { name: 'Kiểm tra lại' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa thấy đề xuất mới trong hàng chờ',
    )

    expect(
      screen.getByRole('button', {
        name: 'Đưa vào hàng chờ',
      }),
    ).toBeEnabled()

    expect(queueMock).toHaveBeenCalledOnce()
  })
})
