import type {
  MatchResponse,
  PlayerResponse,
  SessionParticipantResponse,
} from '../../api/contracts'

export interface FairPlayPlayerAnalytics {
  readonly sessionParticipantId: string
  readonly participantCode: number
  readonly displayName: string
  readonly matchesPlayed: number
  readonly estimatedMinutesPlayed: number
  readonly estimatedTotalWaitingMinutes: number
  readonly estimatedAverageWaitingMinutes: number
  readonly waitIntervalCount: number
  readonly uniqueTeammates: number
  readonly uniqueOpponents: number
  readonly repeatedTeammateCount: number
  readonly repeatedOpponentCount: number
}

export interface FairPlaySessionAnalytics {
  readonly eligiblePlayerCount: number
  readonly matchCountMin: number
  readonly matchCountMax: number
  readonly matchCountSpread: number
  readonly waitP50Minutes: number
  readonly waitP95Minutes: number
  readonly workloadBalanceScore: number | null
  readonly waitBalanceScore: number | null
  readonly diversityScore: number | null
  readonly fairnessScore: number | null
  readonly players: readonly FairPlayPlayerAnalytics[]
  readonly methodology: string
}

function minutesBetween(start: string | null, end: string | Date): number {
  if (start === null) return 0
  const startMs = Date.parse(start)
  const endMs = typeof end === 'string' ? Date.parse(end) : end.getTime()
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return 0
  return (endMs - startMs) / 60_000
}

function percentile(values: readonly number[], quantile: number): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.max(0, Math.min(sorted.length - 1, Math.ceil(sorted.length * quantile) - 1))
  return sorted[index]
}

function rounded(value: number): number {
  return Math.round(value * 10) / 10
}

function score(value: number): number {
  return Math.round(Math.max(0, Math.min(100, value)))
}

function startedMatchesFor(
  participantId: string,
  matches: readonly MatchResponse[],
): readonly MatchResponse[] {
  return matches
    .filter(
      (match) =>
        (match.status === 'PLAYING' || match.status === 'COMPLETED') &&
        match.startedAt !== null &&
        match.participants.some(
          (assignment) => assignment.sessionParticipantId === participantId,
        ),
    )
    .toSorted((left, right) =>
      (left.startedAt ?? left.createdAt).localeCompare(right.startedAt ?? right.createdAt),
    )
}

function estimateWaitingMinutes(
  participant: SessionParticipantResponse,
  matches: readonly MatchResponse[],
  now: Date,
): { readonly total: number; readonly intervals: number } {
  const anchor = participant.checkedInAt ?? participant.joinedAt
  let cursorMs = Date.parse(anchor)
  let totalMinutes = 0
  let intervals = 0

  for (const match of matches) {
    if (match.startedAt === null) continue
    const startMs = Date.parse(match.startedAt)
    if (Number.isFinite(cursorMs) && Number.isFinite(startMs) && startMs > cursorMs) {
      totalMinutes += (startMs - cursorMs) / 60_000
      intervals += 1
    }
    if (match.completedAt !== null) {
      const completedMs = Date.parse(match.completedAt)
      if (Number.isFinite(completedMs)) cursorMs = completedMs
    } else {
      cursorMs = now.getTime()
    }
  }

  if (participant.status === 'WAITING' && participant.waitingSince !== null) {
    const currentWait = minutesBetween(participant.waitingSince, now)
    if (currentWait > 0) {
      totalMinutes += currentWait
      intervals += 1
    }
  }

  const pausedMinutes = Math.max(0, participant.totalPausedSeconds) / 60
  return {
    total: Math.max(0, totalMinutes - pausedMinutes),
    intervals,
  }
}

export function composeFairPlayAnalytics(
  participants: readonly SessionParticipantResponse[],
  players: readonly PlayerResponse[],
  matches: readonly MatchResponse[],
  now: Date,
): FairPlaySessionAnalytics {
  const playerById = new Map(players.map((player) => [player.id, player]))
  const eligible = participants.filter(
    (participant) =>
      participant.checkedInAt !== null ||
      matches.some((match) =>
        match.participants.some(
          (assignment) => assignment.sessionParticipantId === participant.id,
        ),
      ),
  )

  const analytics = eligible.map((participant): FairPlayPlayerAnalytics => {
    const startedMatches = startedMatchesFor(participant.id, matches)
    const completedMatches = startedMatches.filter((match) => match.status === 'COMPLETED')
    let playedMinutes = 0
    const teammates: string[] = []
    const opponents: string[] = []

    for (const match of startedMatches) {
      const own = match.participants.find(
        (assignment) => assignment.sessionParticipantId === participant.id,
      )
      if (!own) continue
      const end = match.completedAt ?? (match.status === 'PLAYING' ? now : null)
      if (match.startedAt !== null && end !== null) {
        playedMinutes += minutesBetween(match.startedAt, end)
      }
      for (const assignment of match.participants) {
        if (assignment.sessionParticipantId === participant.id) continue
        if (assignment.teamSide === own.teamSide) teammates.push(assignment.sessionParticipantId)
        else opponents.push(assignment.sessionParticipantId)
      }
    }

    const waiting = estimateWaitingMinutes(participant, startedMatches, now)
    const uniqueTeammates = new Set(teammates).size
    const uniqueOpponents = new Set(opponents).size
    const player = playerById.get(participant.playerId)

    return {
      sessionParticipantId: participant.id,
      participantCode: participant.participantCode,
      displayName: player?.displayName ?? 'Không có dữ liệu người chơi',
      matchesPlayed: completedMatches.length,
      estimatedMinutesPlayed: rounded(playedMinutes),
      estimatedTotalWaitingMinutes: rounded(waiting.total),
      estimatedAverageWaitingMinutes: rounded(
        waiting.intervals === 0 ? 0 : waiting.total / waiting.intervals,
      ),
      waitIntervalCount: waiting.intervals,
      uniqueTeammates,
      uniqueOpponents,
      repeatedTeammateCount: Math.max(0, teammates.length - uniqueTeammates),
      repeatedOpponentCount: Math.max(0, opponents.length - uniqueOpponents),
    }
  })

  const matchCounts = analytics.map((player) => player.matchesPlayed)
  const waits = analytics.map((player) => player.estimatedTotalWaitingMinutes)
  const minMatches = matchCounts.length === 0 ? 0 : Math.min(...matchCounts)
  const maxMatches = matchCounts.length === 0 ? 0 : Math.max(...matchCounts)
  const minWait = waits.length === 0 ? 0 : Math.min(...waits)
  const maxWait = waits.length === 0 ? 0 : Math.max(...waits)
  const anyStartedMatch = matches.some(
    (match) => match.status === 'PLAYING' || match.status === 'COMPLETED',
  )

  const workloadBalance = analytics.length < 2 || !anyStartedMatch
    ? null
    : score(maxMatches === 0 ? 100 : 100 * (1 - (maxMatches - minMatches) / maxMatches))
  const waitBalance = analytics.length < 2
    ? null
    : score(maxWait === 0 ? 100 : 100 * (1 - (maxWait - minWait) / maxWait))

  const diversityRatios = analytics.flatMap((player) => {
    const teammateOccurrences = player.uniqueTeammates + player.repeatedTeammateCount
    const opponentOccurrences = player.uniqueOpponents + player.repeatedOpponentCount
    const ratios: number[] = []
    if (teammateOccurrences > 0) ratios.push(player.uniqueTeammates / teammateOccurrences)
    if (opponentOccurrences > 0) ratios.push(player.uniqueOpponents / opponentOccurrences)
    return ratios
  })
  const diversity = diversityRatios.length === 0
    ? null
    : score(
        100 *
          diversityRatios.reduce((sum, value) => sum + value, 0) /
          diversityRatios.length,
      )
  const fairness = workloadBalance === null || waitBalance === null || diversity === null
    ? null
    : score(workloadBalance * 0.4 + waitBalance * 0.4 + diversity * 0.2)

  return {
    eligiblePlayerCount: analytics.length,
    matchCountMin: minMatches,
    matchCountMax: maxMatches,
    matchCountSpread: maxMatches - minMatches,
    waitP50Minutes: rounded(percentile(waits, 0.5)),
    waitP95Minutes: rounded(percentile(waits, 0.95)),
    workloadBalanceScore: workloadBalance,
    waitBalanceScore: waitBalance,
    diversityScore: diversity,
    fairnessScore: fairness,
    players: analytics.toSorted(
      (left, right) =>
        right.estimatedTotalWaitingMinutes - left.estimatedTotalWaitingMinutes ||
        left.participantCode - right.participantCode,
    ),
    methodology:
      'Điểm ước tính = 40% cân bằng số trận + 40% cân bằng thời gian chờ + 20% đa dạng đồng đội/đối thủ. Thời gian chờ được suy ra từ thời điểm điểm danh, dòng thời gian trận, trạng thái chờ hiện tại và tổng thời gian tạm nghỉ.',
  }
}
