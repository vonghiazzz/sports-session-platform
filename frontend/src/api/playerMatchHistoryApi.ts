import { apiUrl } from './apiConfig'

export interface HistoryPerson {
  readonly displayName: string
  readonly participantCode: number
}

export interface HistoryItem {
  readonly matchId: string
  readonly courtName: string
  readonly startedAt: string
  readonly completedAt: string
  readonly teammates: readonly HistoryPerson[]
  readonly opponents: readonly HistoryPerson[]
  readonly outcome: 'WIN' | 'LOSS'
  readonly score: { readonly ownTeam: number; readonly opponentTeam: number } | null
}

export interface PlayerMatchHistory {
  readonly summary: {
    readonly totalMatches: number
    readonly wins: number
    readonly losses: number
    readonly winRate: number | null
  }
  readonly page: number
  readonly size: number
  readonly totalElements: number
  readonly totalPages: number
  readonly items: readonly HistoryItem[]
}

export class HistoryRequestError extends Error {
  readonly status: number
  readonly retryAt: number

  constructor(status: number, retryAt = 0) {
    super('Không thể tải lịch sử chơi.')
    this.status = status
    this.retryAt = retryAt
  }
}

export async function getPlayerMatchHistory(
  token: string, page: number, signal: AbortSignal,
): Promise<PlayerMatchHistory> {
  const response = await fetch(apiUrl(
    '/api/player-session-access/' + encodeURIComponent(token) + '/match-history?page=' + page + '&size=10',
  ), {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
  })
  if (!response.ok) {
    const raw = response.headers.get('Retry-After')
    const seconds = raw === null ? NaN : Number(raw)
    const delay = Number.isFinite(seconds) && seconds >= 0
      ? seconds * 1000 : raw ? Date.parse(raw) - Date.now() : 60_000
    const retryAt = response.status === 429
      ? Date.now() + (Number.isFinite(delay) ? Math.max(1000, delay) : 60_000) : 0
    throw new HistoryRequestError(response.status, retryAt)
  }
  const body: unknown = await response.json()
  if (!isHistory(body, page)) throw new HistoryRequestError(502)
  return body
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function person(value: unknown): value is HistoryPerson {
  return record(value) && typeof value.displayName === 'string'
    && count(value.participantCode) && value.participantCode > 0
}

function instant(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function item(value: unknown): value is HistoryItem {
  if (!record(value) || typeof value.matchId !== 'string' || typeof value.courtName !== 'string'
    || !instant(value.startedAt) || !instant(value.completedAt)
    || !Array.isArray(value.teammates) || value.teammates.length !== 1 || !value.teammates.every(person)
    || !Array.isArray(value.opponents) || value.opponents.length !== 2 || !value.opponents.every(person)
    || (value.outcome !== 'WIN' && value.outcome !== 'LOSS')) return false
  const score = value.score
  return score === null || (record(score) && count(score.ownTeam) && count(score.opponentTeam)
    && (value.outcome === 'WIN' ? score.ownTeam > score.opponentTeam : score.ownTeam < score.opponentTeam))
}

function isHistory(value: unknown, page: number): value is PlayerMatchHistory {
  if (!record(value) || !record(value.summary) || value.page !== page || value.size !== 10
    || !count(value.totalElements) || !count(value.totalPages)
    || !Array.isArray(value.items) || value.items.length > 10 || !value.items.every(item)) return false
  const { totalMatches, wins, losses, winRate } = value.summary
  return count(totalMatches) && count(wins) && count(losses) && totalMatches === wins + losses
    && totalMatches === value.totalElements && value.totalPages === Math.ceil(totalMatches / 10)
    && (totalMatches === 0 ? winRate === null
      : typeof winRate === 'number' && Number.isFinite(winRate) && winRate >= 0 && winRate <= 100)
}
