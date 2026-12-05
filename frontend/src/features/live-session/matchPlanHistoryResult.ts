import type { MatchPlanResponse, MatchResponse, TeamSide } from '../../api/contracts'
import type { ParticipantView } from './liveSessionModel'

export function indexHistoryMatches(sessionId: string, matches: readonly MatchResponse[]) {
  const byId = new Map<string, MatchResponse | null>()
  for (const match of matches) {
    if (match.sessionId !== sessionId || !match.id) continue
    byId.set(match.id, byId.has(match.id) ? null : match)
  }
  return byId
}

export function linkedHistoryMatch(
  sessionId: string,
  plan: MatchPlanResponse,
  byId: ReadonlyMap<string, MatchResponse | null>,
) {
  if (plan.sessionId !== sessionId || plan.status !== 'STARTED' || !plan.startedMatchId) return null
  const match = byId.get(plan.startedMatchId)
  return match?.sessionId === sessionId ? match : null
}

export function unlinkedCompletedHistoryMatches(
  sessionId: string,
  plans: readonly MatchPlanResponse[],
  matches: readonly MatchResponse[],
): MatchResponse[] {
  const linked = new Set(plans.filter(plan => plan.sessionId === sessionId)
    .map(plan => plan.startedMatchId).filter(Boolean))
  return [...indexHistoryMatches(sessionId, matches).values()]
    .filter((match): match is MatchResponse =>
      match !== null && match.status === 'COMPLETED' && !linked.has(match.id))
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '') || b.id.localeCompare(a.id))
}

export function projectHistoryResult(
  match: MatchResponse,
  participants: ReadonlyMap<string, ParticipantView>,
) {
  if (match.status !== 'COMPLETED' || (match.winnerTeam !== 'A' && match.winnerTeam !== 'B')) return null
  if (match.participants.length !== 4) return null
  const slots = new Set<string>()
  const ids = new Set<string>()
  const teams: Record<TeamSide, { id: string; label: string; slot: number }[]> = { A: [], B: [] }
  for (const assignment of match.participants) {
    const { teamSide, teamSlot, sessionParticipantId } = assignment
    if ((teamSide !== 'A' && teamSide !== 'B') || (teamSlot !== 1 && teamSlot !== 2)
      || ids.has(sessionParticipantId) || slots.has(teamSide + teamSlot)) return null
    const player = participants.get(sessionParticipantId)
    if (!player || player.dataUnavailable || !player.displayName.trim()) return null
    ids.add(sessionParticipantId)
    slots.add(teamSide + teamSlot)
    teams[teamSide].push({ id: sessionParticipantId, label: '#' + player.participantCode + ' ' + player.displayName, slot: teamSlot })
  }
  if (teams.A.length !== 2 || teams.B.length !== 2) return null
  teams.A.sort((a, b) => a.slot - b.slot)
  teams.B.sort((a, b) => a.slot - b.slot)
  const a = match.teamAScore
  const b = match.teamBScore
  const absent = a == null && b == null
  const valid = typeof a === 'number' && typeof b === 'number'
    && Number.isSafeInteger(a) && Number.isSafeInteger(b) && a >= 0 && b >= 0
    && (match.winnerTeam === 'A' ? a > b : b > a)
  return {
    winner: match.winnerTeam,
    loser: match.winnerTeam === 'A' ? 'B' as const : 'A' as const,
    teams,
    score: valid ? { a, b } : null,
    scoreState: valid ? 'PRESENT' as const : absent ? 'ABSENT' as const : 'INVALID' as const,
  }
}
