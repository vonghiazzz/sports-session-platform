import type { CourtResponse, CreateCourtRequest, CreatePlayerRequest, CreateVenueRequest, PlayerResponse, VenueResponse } from '../../api/contracts'
import { BADMINTON_INITIAL_RATING, BADMINTON_SKILL_LEVELS } from '../../lib/badmintonSkillLevels'
import type { SessionSetupDraft } from './sessionSetupModel'

const PREFIX = 'sports.setup.draft.v1:'
const JOURNAL = 'sports.setup.publish.v1:'
export const newDraftId = () => crypto.randomUUID()
export const temporaryId = () => 'draft:' + newDraftId()
export const isTemporaryId = (id: string) => id.startsWith('draft:')
export interface PendingVenue { readonly id: string; readonly request: CreateVenueRequest }
export interface PendingCourt { readonly id: string; readonly venueId: string; readonly request: CreateCourtRequest }
// Preserve old drafts with omitted skill and explicitly-null new drafts.
export type DraftPlayerRequest = CreatePlayerRequest
export interface PendingPlayer { readonly id: string; readonly request: DraftPlayerRequest; readonly knownMatches: readonly string[] }
export interface DraftWorkspace extends SessionSetupDraft {
  readonly id: string
  readonly revision: number
  readonly updatedAt: string
  readonly venues: readonly PendingVenue[]
  readonly courts: readonly PendingCourt[]
  readonly players: readonly PendingPlayer[]
}
export interface PublishJournal {
  readonly revision: number
  readonly startImmediately: boolean
  readonly mapped: Readonly<Record<string, string>>
  readonly pending: string | null
  readonly sessionId: string | null
  readonly completed: boolean
}
export function emptyDraft(id: string): DraftWorkspace {
  return { id, revision: 0, updatedAt: '', title: '', date: '', startTime: '', endTime: '', venueId: '', courtIds: [], playerIds: [], venues: [], courts: [], players: [] }
}
function strings(v: unknown): v is string[] { return Array.isArray(v) && v.every(x => typeof x === 'string') }
export function readDraft(id: string): DraftWorkspace | null {
  const raw = localStorage.getItem(PREFIX + id)
  if (raw === null) return null
  const d = JSON.parse(raw) as DraftWorkspace
  if (!d || d.id !== id || !Number.isSafeInteger(d.revision) || d.revision < 1 ||
    ![d.updatedAt, d.title, d.date, d.startTime, d.endTime, d.venueId].every(v => typeof v === 'string') ||
    !strings(d.courtIds) || !strings(d.playerIds) ||
    !Array.isArray(d.venues) || !Array.isArray(d.courts) || !Array.isArray(d.players) ||
    !d.venues.every(v => v && typeof v.id === 'string' && isTemporaryId(v.id) && typeof v.request?.name === 'string' &&
      v.request.name.trim().length > 0 && v.request.name.length <= 120 && v.request.active === true &&
      (v.request.locationText === null || (typeof v.request.locationText === 'string' && v.request.locationText.length <= 500))) ||
    !d.courts.every(c => c && typeof c.id === 'string' && isTemporaryId(c.id) && typeof c.venueId === 'string' &&
      typeof c.request?.name === 'string' && c.request.name.trim().length > 0 && c.request.name.length <= 120 &&
      c.request.sport === 'BADMINTON' && c.request.active === true) ||
    !d.players.every(p => p && typeof p.id === 'string' && isTemporaryId(p.id) && typeof p.request?.displayName === 'string' &&
      p.request.displayName.trim().length > 0 && p.request.displayName.length <= 120 && p.request.sport === 'BADMINTON' &&
      (p.request.skillLevel == null || BADMINTON_SKILL_LEVELS.some(level => level === p.request.skillLevel)) && strings(p.knownMatches))) {
    throw new Error('Bản nháp không hợp lệ; không ghi đè dữ liệu.')
  }
  return d
}
export function readJournal(id: string): PublishJournal | null {
  const raw = localStorage.getItem(JOURNAL + id)
  if (raw === null) return null
  const j = JSON.parse(raw) as PublishJournal
  if (!j || !Number.isSafeInteger(j.revision) || typeof j.startImmediately !== 'boolean' ||
      !j.mapped || typeof j.mapped !== 'object' || !Object.values(j.mapped).every(v => typeof v === 'string') ||
      (j.pending !== null && typeof j.pending !== 'string') || (j.sessionId !== null && typeof j.sessionId !== 'string') ||
      typeof j.completed !== 'boolean') throw new Error('Nhật ký tạo phiên không hợp lệ; không gửi lại.')
  return j
}
export function saveDraft(previous: DraftWorkspace, patch: Partial<DraftWorkspace>): DraftWorkspace {
  if (readJournal(previous.id)) throw new Error('Bản nháp đang được xác nhận.')
  if ((readDraft(previous.id)?.revision ?? 0) !== previous.revision) throw new Error('Bản nháp đã đổi ở tab khác. Tải lại trang.')
  if (Object.keys(patch).length === 0) return previous
  const next = { ...previous, ...patch, id: previous.id, revision: previous.revision + 1, updatedAt: new Date().toISOString() }
  localStorage.setItem(PREFIX + next.id, JSON.stringify(next))
  return next
}
export function saveJournal(id: string, journal: PublishJournal) { localStorage.setItem(JOURNAL + id, JSON.stringify(journal)) }
export function releaseEmptyJournal(id: string) {
  const journal = readJournal(id)
  if (journal && !journal.pending && !journal.sessionId && Object.keys(journal.mapped).length === 0) localStorage.removeItem(JOURNAL + id)
}
export function finishDraft(id: string) {
  const journal = readJournal(id)
  if (journal) saveJournal(id, { ...journal, completed: true })
  localStorage.removeItem(PREFIX + id)
  localStorage.removeItem(JOURNAL + id)
}
export function discardDraft(id: string, expectedRevision?: number) {
  if (readJournal(id)) throw new Error('Không thể xóa nháp đang xác nhận.')
  if (expectedRevision !== undefined && readDraft(id)?.revision !== expectedRevision) throw new Error('Bản nháp đã thay đổi ở tab khác. Kiểm tra lại trước khi xóa.')
  localStorage.removeItem(PREFIX + id)
}
export function listDrafts(): DraftWorkspace[] {
  const drafts: DraftWorkspace[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (!key?.startsWith(PREFIX)) continue
    const draft = readDraft(key.slice(PREFIX.length))
    if (draft) drafts.push(draft)
  }
  return drafts.sort((a,b) => b.updatedAt.localeCompare(a.updatedAt))
}
const stamp = '1970-01-01T00:00:00.000Z'
export const previewVenue = (v: PendingVenue): VenueResponse => ({ id: v.id, ...v.request, createdAt: stamp, updatedAt: stamp })
export const previewCourt = (c: PendingCourt): CourtResponse => ({ id: c.id, venueId: c.venueId, ...c.request, createdAt: stamp, updatedAt: stamp })
// Profile absence is valid unassessed state, not a reason to exclude an existing Player.
export function setupPlayerEligible(player: PlayerResponse): boolean {
  return Array.isArray(player.sportProfiles)
}
export const previewPlayer = (p: PendingPlayer): PlayerResponse => ({
  id: p.id, playerCode: 'Nháp', displayName: p.request.displayName, phoneLast4: null, createdAt: stamp, updatedAt: stamp,
  sportProfiles: p.request.skillLevel == null ? [] : [{ id: p.id, sport: p.request.sport, skillLevel: p.request.skillLevel, createdAt: stamp, updatedAt: stamp,
    rating: { ratingValue: BADMINTON_INITIAL_RATING[p.request.skillLevel], uncertainty: 8.333333333, ratedMatches: 0, ratingBasis: 'INITIAL_PRIOR', ratingAlgorithmVersion: null } }],
})
