import type {
  MatchResponse,
  PlayerRatingHistoryResponse,
  PlayerResponse,
  SessionFinanceResponse,
  SessionParticipantResponse,
  SessionResponse,
  VenueResponse,
} from '../../api/contracts'
import {
  composeFairPlayAnalytics,
  type FairPlaySessionAnalytics,
} from './fairPlayAnalyticsModel'

export interface SessionReportAttendanceRow {
  readonly sessionParticipantId: string
  readonly participantCode: number
  readonly displayName: string
  readonly checkedIn: boolean
  readonly status: SessionParticipantResponse['status']
  readonly completedMatches: number
}

export interface SessionReportMatchResult {
  readonly matchId: string
  readonly completedAt: string | null
  readonly teamA: readonly string[]
  readonly teamB: readonly string[]
  readonly winnerTeam: 'A' | 'B' | null
  readonly teamAScore: number | null
  readonly teamBScore: number | null
}

export interface SessionReportRatingChange {
  readonly sessionParticipantId: string
  readonly participantCode: number
  readonly displayName: string
  readonly ratedMatchCount: number
  readonly beforeRating: number | null
  readonly afterRating: number | null
  readonly delta: number | null
}

export interface SessionReport {
  readonly sessionId: string
  readonly title: string
  readonly venueName: string
  readonly status: SessionResponse['status']
  readonly plannedStartAt: string
  readonly startedAt: string | null
  readonly completedAt: string | null
  readonly participantCount: number
  readonly checkedInCount: number
  readonly notCheckedInCount: number
  readonly leftCount: number
  readonly completedMatchCount: number
  readonly cancelledMatchCount: number
  readonly playingMatchCount: number
  readonly attendance: readonly SessionReportAttendanceRow[]
  readonly matchResults: readonly SessionReportMatchResult[]
  readonly ratingChanges: readonly SessionReportRatingChange[]
  readonly ratingHistoryComplete: boolean
  readonly fairness: FairPlaySessionAnalytics
  readonly finance: SessionFinanceResponse | null
}

function roundRating(value: number): number {
  return Math.round(value * 100) / 100
}

function participantLabel(
  participantId: string,
  participantById: ReadonlyMap<string, SessionParticipantResponse>,
  playerById: ReadonlyMap<string, PlayerResponse>,
): string {
  const participant = participantById.get(participantId)
  if (participant === undefined) return 'Không rõ người chơi'
  const player = playerById.get(participant.playerId)
  return `#${participant.participantCode} ${player?.displayName ?? 'Không có dữ liệu người chơi'}`
}

export function composeSessionReport({
  session,
  venue,
  participants,
  players,
  matches,
  ratingHistories,
  ratingHistoryComplete,
  finance,
  now,
}: {
  readonly session: SessionResponse
  readonly venue: VenueResponse
  readonly participants: readonly SessionParticipantResponse[]
  readonly players: readonly PlayerResponse[]
  readonly matches: readonly MatchResponse[]
  readonly ratingHistories: ReadonlyMap<string, PlayerRatingHistoryResponse>
  readonly ratingHistoryComplete: boolean
  readonly finance: SessionFinanceResponse | null
  readonly now: Date
}): SessionReport {
  const playerById = new Map(players.map((player) => [player.id, player]))
  const participantById = new Map(
    participants.map((participant) => [participant.id, participant]),
  )
  const completedMatches = matches.filter((match) => match.status === 'COMPLETED')
  const completedMatchIds = new Set(completedMatches.map((match) => match.id))

  const completedMatchesByParticipant = new Map<string, number>()
  for (const match of completedMatches) {
    for (const assignment of match.participants) {
      completedMatchesByParticipant.set(
        assignment.sessionParticipantId,
        (completedMatchesByParticipant.get(assignment.sessionParticipantId) ?? 0) + 1,
      )
    }
  }

  const attendance = [...participants]
    .sort((left, right) => left.participantCode - right.participantCode)
    .map((participant): SessionReportAttendanceRow => ({
      sessionParticipantId: participant.id,
      participantCode: participant.participantCode,
      displayName:
        playerById.get(participant.playerId)?.displayName ??
        'Không có dữ liệu người chơi',
      checkedIn: participant.checkedInAt !== null,
      status: participant.status,
      completedMatches: completedMatchesByParticipant.get(participant.id) ?? 0,
    }))

  const matchResults = completedMatches
    .toSorted((left, right) =>
      (left.completedAt ?? left.updatedAt).localeCompare(
        right.completedAt ?? right.updatedAt,
      ),
    )
    .map((match): SessionReportMatchResult => ({
      matchId: match.id,
      completedAt: match.completedAt,
      teamA: match.participants
        .filter((assignment) => assignment.teamSide === 'A')
        .toSorted((left, right) => left.teamSlot - right.teamSlot)
        .map((assignment) =>
          participantLabel(
            assignment.sessionParticipantId,
            participantById,
            playerById,
          ),
        ),
      teamB: match.participants
        .filter((assignment) => assignment.teamSide === 'B')
        .toSorted((left, right) => left.teamSlot - right.teamSlot)
        .map((assignment) =>
          participantLabel(
            assignment.sessionParticipantId,
            participantById,
            playerById,
          ),
        ),
      winnerTeam: match.winnerTeam,
      teamAScore: match.teamAScore,
      teamBScore: match.teamBScore,
    }))

  const ratingChanges = [...participants]
    .sort((left, right) => left.participantCode - right.participantCode)
    .map((participant): SessionReportRatingChange => {
      const history = ratingHistories.get(participant.playerId)
      const events = (history?.events ?? [])
        .filter((event) => completedMatchIds.has(event.matchId))
        .toSorted((left, right) =>
          left.matchCompletedAt.localeCompare(right.matchCompletedAt),
        )
      const first = events[0]
      const last = events.at(-1)
      const beforeRating = first?.beforeRatingValue ?? null
      const afterRating = last?.afterRatingValue ?? null
      return {
        sessionParticipantId: participant.id,
        participantCode: participant.participantCode,
        displayName:
          playerById.get(participant.playerId)?.displayName ??
          'Không có dữ liệu người chơi',
        ratedMatchCount: events.length,
        beforeRating,
        afterRating,
        delta:
          beforeRating === null || afterRating === null
            ? null
            : roundRating(afterRating - beforeRating),
      }
    })

  return {
    sessionId: session.id,
    title: session.title,
    venueName: venue.name,
    status: session.status,
    plannedStartAt: session.plannedStartAt,
    startedAt: session.startedAt,
    completedAt: session.completedAt,
    participantCount: participants.length,
    checkedInCount: participants.filter(
      (participant) => participant.checkedInAt !== null,
    ).length,
    notCheckedInCount: participants.filter(
      (participant) => participant.checkedInAt === null,
    ).length,
    leftCount: participants.filter((participant) => participant.status === 'LEFT')
      .length,
    completedMatchCount: completedMatches.length,
    cancelledMatchCount: matches.filter((match) => match.status === 'CANCELLED')
      .length,
    playingMatchCount: matches.filter((match) => match.status === 'PLAYING')
      .length,
    attendance,
    matchResults,
    ratingChanges,
    ratingHistoryComplete,
    fairness: composeFairPlayAnalytics(participants, players, matches, now),
    finance,
  }
}
