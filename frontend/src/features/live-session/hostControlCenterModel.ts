import type {
  MatchPlanResponse,
  SessionFinanceResponse,
  TurnCallResponse,
} from '../../api/contracts'
import type { LiveSessionModel, ParticipantView } from './liveSessionModel'

export interface HostCallParticipantSummary {
  readonly id: string
  readonly playerDisplayName: string
  readonly state: 'ACKNOWLEDGED' | 'ARRIVED' | 'OVERDUE' | 'PENDING'
}

export interface HostCallingMatchSummary {
  readonly matchId: string
  readonly courtName: string
  readonly acknowledgedCount: number
  readonly totalCount: number
  readonly participants: readonly HostCallParticipantSummary[]
}

export interface HostControlCenterSummary {
  readonly callingMatches: readonly HostCallingMatchSummary[]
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
  const callsByMatch = new Map<string, TurnCallResponse[]>()
  for (const call of turnCalls ?? []) {
    const group = callsByMatch.get(call.matchId) ?? []
    group.push(call)
    callsByMatch.set(call.matchId, group)
  }
  const callingMatches = [...callsByMatch.entries()]
    .map(([matchId, calls]) => {
      const participants = calls.map((call) => ({
        id: call.sessionParticipantId,
        playerDisplayName: call.playerDisplayName,
        state: call.arrivedAt !== null
          ? 'ARRIVED' as const
          : call.acknowledgedAt !== null
            ? 'ACKNOWLEDGED' as const
            : call.status === 'OVERDUE'
              ? 'OVERDUE' as const
              : 'PENDING' as const,
      }))
      return {
        matchId,
        courtName: calls[0]?.courtName ?? 'Không rõ sân',
        acknowledgedCount: participants.filter((participant) =>
          participant.state === 'ACKNOWLEDGED' || participant.state === 'ARRIVED'
        ).length,
        totalCount: participants.length,
        participants,
      }
    })
    .sort((left, right) => left.courtName.localeCompare(right.courtName))
  const unacknowledged = (turnCalls ?? []).filter(
    (call) =>
      !playingMatchIds.has(call.matchId) &&
      (call.status === 'NOT_ACKNOWLEDGED' || call.status === 'OVERDUE'),
  )

  return {
    callingMatches,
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
