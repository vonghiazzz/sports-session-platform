import type {
  MatchParticipantResponse,
  MatchPlanParticipantResponse,
  ParticipantStatus,
  PlayerSessionSnapshotAssignmentResponse,
  PlayerSessionSnapshotResponse,
  SessionParticipantResponse,
} from '../../api/contracts'
import type { LiveSessionData } from '../live-session/useLiveSessionData'

export type PlayerSessionDisplayState = ParticipantStatus | 'QUEUED'

export interface PlayerSessionPersonView {
  readonly sessionParticipantId: string
  readonly participantCode: number
  readonly displayName: string
}

export interface PlayerSessionActivityView {
  readonly courtName: string
  readonly teammate: PlayerSessionPersonView | null
  readonly opponents: readonly PlayerSessionPersonView[]
  readonly detailsIncomplete: boolean
}

export interface PlayerSessionViewModel {
  readonly sessionId: string
  readonly sessionTitle: string
  readonly sessionStatus: LiveSessionData['session']['status']
  readonly participant: PlayerSessionPersonView
  readonly displayState: PlayerSessionDisplayState
  readonly playingMatchId: string | null
  readonly queuedMatch: PlayerQueuedMatch | null
  readonly activity: PlayerSessionActivityView | null
  readonly detailsIncomplete: boolean
}

export interface PlayerQueuedMatch {
  readonly planId: string
  readonly position: number
  readonly courtName: string
}

function resolveCourtName(
  data: LiveSessionData,
  sessionCourtId: string,
): string | null {
  const sessionCourt = data.sessionCourts.find(
    (candidate) => candidate.id === sessionCourtId,
  )
  if (sessionCourt === undefined) {
    return null
  }
  return (
    data.venueCourts.find((court) => court.id === sessionCourt.courtId)?.name ??
    null
  )
}

function resolveActivity(
  assignments:
    | readonly MatchParticipantResponse[]
    | readonly MatchPlanParticipantResponse[],
  sessionParticipantId: string,
  courtName: string | null,
  personByParticipantId: ReadonlyMap<string, PlayerSessionPersonView>,
): PlayerSessionActivityView {
  const targetAssignments = assignments.filter(
    (assignment) =>
      assignment.sessionParticipantId === sessionParticipantId,
  )
  if (targetAssignments.length !== 1) {
    return {
      courtName: courtName ?? 'Không có dữ liệu sân',
      teammate: null,
      opponents: [],
      detailsIncomplete: true,
    }
  }

  const targetSide = targetAssignments[0].teamSide
  const teammateAssignments = assignments.filter(
    (assignment) =>
      assignment.teamSide === targetSide &&
      assignment.sessionParticipantId !== sessionParticipantId,
  ).toSorted(
    (left, right) =>
      left.teamSlot - right.teamSlot ||
      left.sessionParticipantId.localeCompare(right.sessionParticipantId),
  )
  const opponentAssignments = assignments
    .filter((assignment) => assignment.teamSide !== targetSide)
    .toSorted(
      (left, right) =>
        left.teamSlot - right.teamSlot ||
        left.sessionParticipantId.localeCompare(right.sessionParticipantId),
    )
  const teammate =
    teammateAssignments.length === 1
      ? personByParticipantId.get(
          teammateAssignments[0].sessionParticipantId,
        ) ?? null
      : null
  const opponents = opponentAssignments.flatMap((assignment) => {
    const opponent = personByParticipantId.get(
      assignment.sessionParticipantId,
    )
    return opponent === undefined ? [] : [opponent]
  })
  const uniqueAssignmentIds = new Set(
    assignments.map((assignment) => assignment.sessionParticipantId),
  )
  const assignmentSlots = new Set(
    assignments.map(
      (assignment) => `${assignment.teamSide}${assignment.teamSlot}`,
    ),
  )
  const completeDoublesAssignment =
    assignments.length === 4 &&
    uniqueAssignmentIds.size === 4 &&
    assignmentSlots.size === 4 &&
    ['A1', 'A2', 'B1', 'B2'].every((slot) => assignmentSlots.has(slot)) &&
    teammate !== null &&
    opponents.length === 2

  return {
    courtName: courtName ?? 'Không có dữ liệu sân',
    teammate,
    opponents,
    detailsIncomplete: courtName === null || !completeDoublesAssignment,
  }
}

function compareQueuedPlans(
  left: LiveSessionData['matchPlans'][number],
  right: LiveSessionData['matchPlans'][number],
): number {
  return (
    (left.queuePosition ?? Number.MAX_SAFE_INTEGER) -
      (right.queuePosition ?? Number.MAX_SAFE_INTEGER) ||
    left.createdAt.localeCompare(right.createdAt) ||
    left.id.localeCompare(right.id)
  )
}

function comparePlayingMatches(
  left: LiveSessionData['matches'][number],
  right: LiveSessionData['matches'][number],
): number {
  return (
    (left.startedAt ?? left.createdAt).localeCompare(
      right.startedAt ?? right.createdAt,
    ) || left.id.localeCompare(right.id)
  )
}

function personView(
  participant: SessionParticipantResponse,
  data: LiveSessionData,
): PlayerSessionPersonView {
  const player = data.players.find(
    (candidate) => candidate.id === participant.playerId,
  )
  return {
    sessionParticipantId: participant.id,
    participantCode: participant.participantCode,
    displayName: player?.displayName ?? 'Không có dữ liệu người chơi',
  }
}

export function composePlayerSessionViewModel(
  data: LiveSessionData,
  sessionParticipantId: string,
): PlayerSessionViewModel | null {
  const participant = data.participants.find(
    (candidate) => candidate.id === sessionParticipantId,
  )
  if (participant === undefined) {
    return null
  }

  const personByParticipantId = new Map(
    data.participants.map((candidate) => [
      candidate.id,
      personView(candidate, data),
    ]),
  )
  const base = {
    sessionId: data.session.id,
    sessionTitle: data.session.title,
    sessionStatus: data.session.status,
    participant: personView(participant, data),
    playingMatchId: null,
    queuedMatch: null,
  }

  if (participant.status === 'LEFT' || participant.status === 'PAUSED') {
    return {
      ...base,
      displayState: participant.status,
      activity: null,
      detailsIncomplete: false,
    }
  }

  const playingMatches = data.matches
    .filter(
      (match) =>
        match.status === 'PLAYING' &&
        match.participants.some(
          (assignment) =>
            assignment.sessionParticipantId === participant.id,
        ),
    )
    .toSorted(comparePlayingMatches)
  const playingMatch = playingMatches[0]
  if (playingMatch !== undefined) {
    const activity = resolveActivity(
      playingMatch.participants,
      participant.id,
      resolveCourtName(data, playingMatch.sessionCourtId),
      personByParticipantId,
    )
    return {
      ...base,
      displayState: 'PLAYING',
      playingMatchId: playingMatches.length === 1 ? playingMatch.id : null,
      activity,
      detailsIncomplete:
        playingMatches.length !== 1 || activity.detailsIncomplete,
    }
  }

  const queuedPlans = data.matchPlans
    .filter(
      (plan) =>
        plan.status === 'QUEUED' &&
        plan.participants.some(
          (assignment) =>
            assignment.sessionParticipantId === participant.id,
        ),
    )
    .toSorted(compareQueuedPlans)
  const queuedPlan = queuedPlans[0]
  if (queuedPlan !== undefined) {
    const courtName = resolveCourtName(data, queuedPlan.sessionCourtId)
    const activity = resolveActivity(
      queuedPlan.participants,
      participant.id,
      courtName,
      personByParticipantId,
    )
    const { id, queuePosition } = queuedPlan
    const queuedMatch = data.session.status === 'IN_PROGRESS'
      && participant.status === 'WAITING'
      && queuedPlans.length === 1
      && queuedPlan.sessionId === data.session.id
      && queuedPlan.participants.filter((assignment) => assignment.sessionParticipantId === participant.id).length === 1
      && typeof id === 'string' && id.trim().length > 0
      && typeof queuePosition === 'number' && Number.isSafeInteger(queuePosition) && queuePosition > 0
      && courtName?.trim()
      ? { planId: id, position: queuePosition, courtName }
      : null
    return {
      ...base,
      displayState: 'QUEUED',
      queuedMatch,
      activity,
      detailsIncomplete: queuedPlans.length !== 1 || activity.detailsIncomplete,
    }
  }

  return {
    ...base,
    displayState: participant.status,
    activity: null,
    detailsIncomplete: participant.status === 'PLAYING',
  }
}


function snapshotPerson(
  assignment: PlayerSessionSnapshotAssignmentResponse,
): PlayerSessionPersonView {
  return {
    sessionParticipantId: assignment.sessionParticipantId,
    participantCode: assignment.participantCode,
    displayName: assignment.displayName,
  }
}

function resolveSnapshotActivity(
  assignments: readonly PlayerSessionSnapshotAssignmentResponse[],
  sessionParticipantId: string,
  courtName: string,
): PlayerSessionActivityView {
  const targets = assignments.filter(
    (assignment) => assignment.sessionParticipantId === sessionParticipantId,
  )
  if (targets.length !== 1) {
    return {
      courtName,
      teammate: null,
      opponents: [],
      detailsIncomplete: true,
    }
  }

  const targetSide = targets[0].teamSide
  const teammates = assignments
    .filter(
      (assignment) =>
        assignment.teamSide === targetSide &&
        assignment.sessionParticipantId !== sessionParticipantId,
    )
    .toSorted((left, right) => left.teamSlot - right.teamSlot)
  const opponents = assignments
    .filter((assignment) => assignment.teamSide !== targetSide)
    .toSorted((left, right) => left.teamSlot - right.teamSlot)
    .map(snapshotPerson)
  const uniqueIds = new Set(
    assignments.map((assignment) => assignment.sessionParticipantId),
  )
  const slots = new Set(
    assignments.map(
      (assignment) => `${assignment.teamSide}${assignment.teamSlot}`,
    ),
  )
  const teammate = teammates.length === 1 ? snapshotPerson(teammates[0]) : null
  const completeDoubles =
    assignments.length === 4 &&
    uniqueIds.size === 4 &&
    slots.size === 4 &&
    ['A1', 'A2', 'B1', 'B2'].every((slot) => slots.has(slot)) &&
    teammate !== null &&
    opponents.length === 2

  return {
    courtName: courtName.trim().length > 0 ? courtName : 'Không có dữ liệu sân',
    teammate,
    opponents,
    detailsIncomplete: courtName.trim().length === 0 || !completeDoubles,
  }
}

export function composePlayerSessionSnapshotViewModel(
  snapshot: PlayerSessionSnapshotResponse,
): PlayerSessionViewModel {
  const participant: PlayerSessionPersonView = {
    sessionParticipantId: snapshot.participant.id,
    participantCode: snapshot.participant.participantCode,
    displayName: snapshot.participant.playerDisplayName,
  }
  const base = {
    sessionId: snapshot.session.id,
    sessionTitle: snapshot.session.title,
    sessionStatus: snapshot.session.status,
    participant,
    playingMatchId: null,
    queuedMatch: null,
  }

  if (
    snapshot.participant.status === 'LEFT' ||
    snapshot.participant.status === 'PAUSED'
  ) {
    return {
      ...base,
      displayState: snapshot.participant.status,
      activity: null,
      detailsIncomplete: false,
    }
  }

  const activeMatch = snapshot.activeMatch
  if (activeMatch !== null && activeMatch.status === 'PLAYING') {
    const activity = resolveSnapshotActivity(
      activeMatch.participants,
      snapshot.participant.id,
      activeMatch.courtName,
    )
    const playingMatchId = activeMatch.id.trim().length > 0
      ? activeMatch.id
      : null
    return {
      ...base,
      displayState: 'PLAYING',
      playingMatchId,
      activity,
      detailsIncomplete: playingMatchId === null || activity.detailsIncomplete,
    }
  }

  const queuedPlan = snapshot.queuedMatchPlan
  if (queuedPlan !== null && queuedPlan.status === 'QUEUED') {
    const activity = resolveSnapshotActivity(
      queuedPlan.participants,
      snapshot.participant.id,
      queuedPlan.courtName,
    )
    const queuePosition = queuedPlan.queuePosition
    const targetAssignments = queuedPlan.participants.filter(
      (assignment) =>
        assignment.sessionParticipantId === snapshot.participant.id,
    )
    const queuedMatch =
      snapshot.session.status === 'IN_PROGRESS' &&
      snapshot.participant.status === 'WAITING' &&
      targetAssignments.length === 1 &&
      queuedPlan.id.trim().length > 0 &&
      typeof queuePosition === 'number' &&
      Number.isSafeInteger(queuePosition) &&
      queuePosition > 0 &&
      queuedPlan.courtName.trim().length > 0
        ? {
            planId: queuedPlan.id,
            position: queuePosition,
            courtName: queuedPlan.courtName,
          }
        : null
    return {
      ...base,
      displayState: 'QUEUED',
      queuedMatch,
      activity,
      detailsIncomplete: queuedMatch === null || activity.detailsIncomplete,
    }
  }

  return {
    ...base,
    displayState: snapshot.participant.status,
    activity: null,
    detailsIncomplete: snapshot.participant.status === 'PLAYING',
  }
}
