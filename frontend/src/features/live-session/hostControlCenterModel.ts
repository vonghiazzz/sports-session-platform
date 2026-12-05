import type {
  MatchPlanResponse,
  SessionFinanceResponse,
  TurnCallResponse,
} from '../../api/contracts'
import type { LiveSessionModel, ParticipantView } from './liveSessionModel'

export interface HostControlCenterSummary {
  readonly activeCourtCount: number
  readonly availableCourtCount: number
  readonly unavailableCourtCount: number
  readonly currentMatches: readonly {
    readonly matchId: string
    readonly courtName: string
  }[]
  readonly nextQueuedMatch: {
    readonly planId: string
    readonly courtName: string
    readonly queuePosition: number
  } | null
  readonly plannedMatchCount: number
  readonly waitingCount: number
  readonly playingCount: number
  readonly longestWaiting: readonly ParticipantView[]
  readonly unacknowledgedTurnCalls: readonly TurnCallResponse[]
  readonly overdueTurnCallCount: number
  readonly finance: {
    readonly participantRevenue: number
    readonly totalExpense: number
    readonly netAmount: number
  } | null
}

export function composeHostControlCenterSummary(
  model: LiveSessionModel,
  matchPlans: readonly MatchPlanResponse[],
  turnCalls: readonly TurnCallResponse[] | undefined,
  finance: SessionFinanceResponse | undefined,
): HostControlCenterSummary {
  const courtNameById = new Map(
    model.courts.map((court) => [court.sessionCourtId, court.name]),
  )
  const queued = matchPlans
    .filter(
      (plan): plan is MatchPlanResponse & { readonly queuePosition: number } =>
        plan.status === 'QUEUED' &&
        typeof plan.queuePosition === 'number' &&
        Number.isSafeInteger(plan.queuePosition) &&
        plan.queuePosition > 0,
    )
    .toSorted((left, right) =>
      left.queuePosition - right.queuePosition ||
      left.createdAt.localeCompare(right.createdAt),
    )
  const nextQueued = queued[0]
  const playingMatchIds = new Set(
    model.courts.flatMap((court) =>
      court.activeMatch === null ? [] : [court.activeMatch.id],
    ),
  )
  const unacknowledged = (turnCalls ?? []).filter(
    (call) =>
      playingMatchIds.has(call.matchId) && call.acknowledgedAt === null && call.arrivedAt === null &&
      (call.status === 'NOT_ACKNOWLEDGED' || call.status === 'OVERDUE'),
  )

  return {
    activeCourtCount: model.courts.filter(
      (court) => court.activeMatch !== null || court.status === 'PLAYING',
    ).length,
    availableCourtCount: model.courts.filter(
      (court) => court.activeMatch === null && court.status === 'AVAILABLE',
    ).length,
    unavailableCourtCount: model.courts.filter(
      (court) => court.status === 'UNAVAILABLE',
    ).length,
    currentMatches: model.courts.flatMap((court) =>
      court.activeMatch === null
        ? []
        : [{ matchId: court.activeMatch.id, courtName: court.name }],
    ),
    nextQueuedMatch:
      nextQueued === undefined
        ? null
        : {
            planId: nextQueued.id,
            courtName:
              courtNameById.get(nextQueued.sessionCourtId) ?? 'Không rõ sân',
            queuePosition: nextQueued.queuePosition,
          },
    plannedMatchCount: matchPlans.filter((plan) => plan.status === 'PLANNED')
      .length,
    waitingCount: model.waitingParticipants.length,
    playingCount: model.playingParticipants.length,
    longestWaiting: model.waitingParticipants.slice(0, 3),
    unacknowledgedTurnCalls: unacknowledged,
    overdueTurnCallCount: unacknowledged.filter(
      (call) => call.status === 'OVERDUE',
    ).length,
    finance:
      finance === undefined
        ? null
        : {
            participantRevenue: finance.participantRevenue,
            totalExpense: finance.totalExpense,
            netAmount: finance.netAmount,
          },
  }
}
