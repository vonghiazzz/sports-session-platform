import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '../../api/sessionSetupApi'
import { HttpError } from '../../api/http'
import { emptyDraft, previewPlayer, readDraft, readJournal, saveDraft } from './draftWorkspace'
import { publishDraft } from './publishDraft'
vi.mock('../../api/sessionSetupApi')
const realVenue = { id: 'v1', name: 'Địa điểm', active: true } as Awaited<ReturnType<typeof api.createVenue>>
const realCourt = { id: 'c1', venueId: 'v1', name: 'Sân', active: true, sport: 'BADMINTON' } as Awaited<ReturnType<typeof api.createCourt>>
const realPlayer = { ...previewPlayer({ id: 'p1', request: { displayName: 'An', sport: 'BADMINTON', skillLevel: 'WEAK' }, knownMatches: [] }), playerCode: 'P000001' }
const session = { id: 's1', status: 'PLANNED' } as Awaited<ReturnType<typeof api.createSession>>
function prepare() {
  return saveDraft(emptyDraft('d1'), {
    title: 'Phiên thử', date: '2026-12-05', startTime: '18:00', endTime: '20:00',
    venueId: 'draft:v', courtIds: ['draft:c'], playerIds: ['draft:p'],
    venues: [{ id: 'draft:v', request: { name: 'Địa điểm', locationText: null, active: true } }],
    courts: [{ id: 'draft:c', venueId: 'draft:v', request: { name: 'Sân', sport: 'BADMINTON', active: true } }],
    players: [
      { id: 'draft:p', request: { displayName: 'An', sport: 'BADMINTON', skillLevel: 'WEAK' }, knownMatches: [] },
      { id: 'draft:unused', request: { displayName: 'Bỏ chọn', sport: 'BADMINTON', skillLevel: 'WEAK' }, knownMatches: [] },
    ],
  })
}
describe('publish local draft', () => {
  beforeEach(() => {
    localStorage.clear(); vi.resetAllMocks()
    vi.mocked(api.getVenues).mockResolvedValue([])
    vi.mocked(api.getSetupPlayers).mockResolvedValue([])
    vi.mocked(api.getSetupVenueCourts).mockResolvedValue([])
    vi.mocked(api.createVenue).mockResolvedValue(realVenue)
    vi.mocked(api.createCourt).mockResolvedValue(realCourt)
    vi.mocked(api.createPlayer).mockResolvedValue(realPlayer)
    vi.mocked(api.createSession).mockResolvedValue(session)
    vi.mocked(api.getSetupSession).mockResolvedValue(session)
    vi.mocked(api.getSetupSessionCourts).mockResolvedValue([])
    vi.mocked(api.getSetupSessionParticipants).mockResolvedValue([])
    vi.mocked(api.addSessionCourt).mockResolvedValue({} as never)
    vi.mocked(api.addSessionParticipant).mockResolvedValue({} as never)
    vi.mocked(api.startSetupSession).mockResolvedValue({ ...session, status: 'IN_PROGRESS' })
  })
  it('resolves selected temporary IDs only, creates a planned session without starting, and removes completed draft', async () => {
    const draft = prepare()
    expect(await publishDraft(draft.id, draft.revision, false, vi.fn())).toBe('s1')
    expect(api.createPlayer).toHaveBeenCalledExactlyOnceWith({ displayName: 'An', sport: 'BADMINTON', skillLevel: 'WEAK' })
    expect(api.createCourt).toHaveBeenCalledWith('v1', expect.objectContaining({ name: 'Sân' }))
    expect(api.createSession).toHaveBeenCalledWith(expect.objectContaining({ venueId: 'v1' }))
    expect(api.addSessionCourt).toHaveBeenCalledWith('s1', { courtId: 'c1' })
    expect(api.addSessionParticipant).toHaveBeenCalledWith('s1', { playerId: 'p1' })
    expect(api.startSetupSession).not.toHaveBeenCalled()
    expect(readDraft(draft.id)).toBeNull()
  })
  it('starts immediately with existing resources without recreating or changing the existing Player profile', async () => {
    const existingRating = realPlayer.sportProfiles[0].rating
    const draft = saveDraft(emptyDraft('existing-player'), {
      title: 'Phiên dùng hồ sơ cũ', date: '2026-12-05', startTime: '18:00', endTime: '20:00',
      venueId: 'v1', courtIds: ['c1'], playerIds: ['p1'],
    })
    vi.mocked(api.getVenues).mockResolvedValue([realVenue])
    vi.mocked(api.getSetupPlayers).mockResolvedValue([realPlayer])
    vi.mocked(api.getSetupVenueCourts).mockResolvedValue([realCourt])
    expect(await publishDraft(draft.id, draft.revision, true, vi.fn())).toBe('s1')
    expect(api.createVenue).not.toHaveBeenCalled()
    expect(api.createCourt).not.toHaveBeenCalled()
    expect(api.createPlayer).not.toHaveBeenCalled()
    expect(api.addSessionParticipant).toHaveBeenCalledWith('s1', { playerId: 'p1' })
    expect(api.startSetupSession).toHaveBeenCalledWith('s1')
    expect(realPlayer.sportProfiles[0].rating).toBe(existingRating)
  })
  it('rejects newly discovered matching player before any database mutation', async () => {
    const draft = prepare()
    vi.mocked(api.getSetupPlayers).mockResolvedValue([realPlayer])
    await expect(publishDraft(draft.id, draft.revision, false, vi.fn())).rejects.toThrow(/trùng tên/)
    expect(api.createVenue).not.toHaveBeenCalled()
    expect(api.createPlayer).not.toHaveBeenCalled()
    expect(readJournal(draft.id)).toBeNull()
  })
  it.each([null, undefined])('publishes an unassessed draft (%s) with explicit null and stable returned Player ID', async (skillLevel) => {
    const draft = prepare()
    const saved = saveDraft(draft, { players: draft.players.map(p => ({ ...p, request: { ...p.request, skillLevel } })) })
    vi.mocked(api.createPlayer).mockResolvedValue({ ...realPlayer, sportProfiles: [] })
    expect(await publishDraft(saved.id, saved.revision, true, vi.fn())).toBe('s1')
    expect(api.createPlayer).toHaveBeenCalledExactlyOnceWith({ displayName: 'An', sport: 'BADMINTON', skillLevel: null })
    expect(api.addSessionParticipant).toHaveBeenCalledExactlyOnceWith('s1', { playerId: 'p1' })
    expect(api.startSetupSession).toHaveBeenCalledWith('s1')
    expect(readDraft(saved.id)).toBeNull()
  })
  it('selects an existing unassessed Player by ID without creating another record', async () => {
    const draft = saveDraft(emptyDraft('existing-unassessed'), {
      title: 'Phiên thử', date: '2026-12-05', startTime: '18:00', endTime: '20:00',
      venueId: 'v1', courtIds: ['c1'], playerIds: ['p1'],
    })
    vi.mocked(api.getVenues).mockResolvedValue([realVenue])
    vi.mocked(api.getSetupVenueCourts).mockResolvedValue([realCourt])
    vi.mocked(api.getSetupPlayers).mockResolvedValue([{ ...realPlayer, sportProfiles: [] }])
    expect(await publishDraft(draft.id, draft.revision, true, vi.fn())).toBe('s1')
    expect(api.createPlayer).not.toHaveBeenCalled()
    expect(api.addSessionParticipant).toHaveBeenCalledExactlyOnceWith('s1', { playerId: 'p1' })
  })
  it('retains a known session and skips all previously confirmed resources on resume', async () => {
    const draft = prepare()
    vi.mocked(api.addSessionParticipant).mockRejectedValueOnce(new Error('offline'))
    await expect(publishDraft(draft.id, draft.revision, true, vi.fn())).rejects.toThrow('offline')
    expect(readJournal(draft.id)).toMatchObject({ sessionId: 's1', pending: null, mapped: { 'draft:v': 'v1', 'draft:c': 'c1', 'draft:p': 'p1' } })
    vi.mocked(api.getVenues).mockResolvedValue([realVenue])
    vi.mocked(api.getSetupPlayers).mockResolvedValue([realPlayer])
    vi.mocked(api.getSetupVenueCourts).mockResolvedValue([realCourt])
    vi.mocked(api.getSetupSessionCourts).mockResolvedValue([{ courtId: 'c1' }] as never)
    expect(await publishDraft(draft.id, draft.revision, true, vi.fn())).toBe('s1')
    expect(api.createVenue).toHaveBeenCalledOnce()
    expect(api.createCourt).toHaveBeenCalledOnce()
    expect(api.createPlayer).toHaveBeenCalledOnce()
    expect(api.createSession).toHaveBeenCalledOnce()
    expect(api.addSessionCourt).toHaveBeenCalledOnce()
    expect(api.startSetupSession).toHaveBeenCalledOnce()
  })
  it('unlocks editing after a definitive rejection before any confirmed writes', async () => {
    const draft = prepare()
    vi.mocked(api.createVenue).mockRejectedValueOnce(new HttpError(400, 'Invalid venue'))
    await expect(publishDraft(draft.id, draft.revision, false, vi.fn())).rejects.toThrow('Invalid venue')
    expect(readJournal(draft.id)).toBeNull()
    expect(saveDraft(draft, { title: 'Corrected' }).title).toBe('Corrected')
    expect(api.createSession).not.toHaveBeenCalled()
  })

  it('does not send a mutation if the durable checkpoint cannot be written', async () => {
    const draft = prepare()
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Storage full', 'QuotaExceededError') })
    try {
      await expect(publishDraft(draft.id, draft.revision, false, vi.fn())).rejects.toThrow()
      expect(api.createVenue).not.toHaveBeenCalled()
      expect(readDraft(draft.id)).toEqual(draft)
    } finally { write.mockRestore() }
  })

  it('preserves already confirmed resources on later definitive rejection', async () => {
    const draft = prepare()
    vi.mocked(api.createCourt).mockRejectedValueOnce(new HttpError(400, 'Invalid court'))
    await expect(publishDraft(draft.id, draft.revision, false, vi.fn())).rejects.toThrow('Invalid court')
    expect(readJournal(draft.id)).toMatchObject({ pending: null, mapped: { 'draft:v': 'v1' } })
    expect(() => saveDraft(draft, { title: 'Do not overwrite' })).toThrow()
    expect(api.createPlayer).not.toHaveBeenCalled()
  })

  it('blocks replay of ambiguous create even after reopening the persisted draft', async () => {
    const draft = prepare()
    vi.mocked(api.createPlayer).mockRejectedValueOnce(new TypeError('offline'))
    await expect(publishDraft(draft.id, draft.revision, false, vi.fn())).rejects.toThrow('offline')
    expect(readJournal(draft.id)?.pending).toBe('draft:p')
    await expect(publishDraft(draft.id, draft.revision, false, vi.fn())).rejects.toThrow(/chưa xác định/)
    expect(api.createPlayer).toHaveBeenCalledOnce()
    expect(api.createSession).not.toHaveBeenCalled()
  })
  it('allows only one publish for the same draft when Web Locks is available', async () => {
    const draft = prepare()
    const originalLocks = navigator.locks
    let active = false
    const request = vi.fn(async (_name: string, _options: LockOptions, callback: (lock: Lock | null) => Promise<string>) => {
      if (active) return callback(null)
      active = true
      try { return await callback({} as Lock) }
      finally { active = false }
    })
    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request } })
    try {
      const first = publishDraft(draft.id, draft.revision, false, vi.fn())
      await expect(publishDraft(draft.id, draft.revision, false, vi.fn())).rejects.toThrow(/tab khác/)
      await expect(first).resolves.toBe('s1')
      expect(api.createSession).toHaveBeenCalledOnce()
    } finally {
      Object.defineProperty(navigator, 'locks', { configurable: true, value: originalLocks })
    }
  })
})
