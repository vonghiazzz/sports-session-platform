import { HttpError } from '../../api/http'
import { createVenue, createCourt, createPlayer, createSession, getVenues, getSetupPlayers, getSetupVenueCourts, getSetupSession, getSetupSessionCourts, getSetupSessionParticipants, addSessionCourt, addSessionParticipant, startSetupSession } from '../../api/sessionSetupApi'
import { normalizedIdentityName, possibleDuplicatePlayers } from '../../lib/playerIdentity'
import { finishDraft, isTemporaryId, readDraft, readJournal, releaseEmptyJournal, saveJournal, type PublishJournal } from './draftWorkspace'
import { validateSessionSetupDraft } from './sessionSetupModel'

const sameIds = (a: readonly string[], b: readonly string[]) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())
export type PublishProgress = (message: string, sessionId: string | null) => void
export async function publishDraft(id: string, revision: number, startImmediately: boolean, progress: PublishProgress): Promise<string> {
  const run = () => publishLocked(id, revision, startImmediately, progress)
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request('sports-publish-workspace', { ifAvailable: true }, lock => {
      if (!lock) throw new Error('Bản nháp đang được tạo ở tab khác.')
      return run()
    })
  }
  return run()
}
async function publishLocked(id: string, revision: number, startImmediately: boolean, progress: PublishProgress): Promise<string> {
  const draft = readDraft(id)
  if (!draft || draft.revision !== revision) throw new Error('Bản nháp đã đổi hoặc không còn tồn tại. Mở lại để kiểm tra.')
  const validation = validateSessionSetupDraft(draft)
  if (!validation.request) throw new Error(validation.errors.join(' '))
  const previous = readJournal(id)
  if (previous?.pending) throw new Error('Có yêu cầu chưa xác định kết quả. Không tự gửi lại.')
  if (previous?.completed && previous.sessionId) { finishDraft(id); return previous.sessionId }
  if (previous && (previous.revision !== revision || previous.startImmediately !== startImmediately)) throw new Error('Hãy tiếp tục đúng chế độ tạo phiên ban đầu.')
  let journal: PublishJournal = previous ?? { revision, startImmediately, mapped: {}, pending: null, sessionId: null, completed: false }
  function checkpoint(patch: Partial<PublishJournal>) {
    const next = { ...journal, ...patch }
    saveJournal(id, next)
    journal = next
  }
  const resolve = (value: string) => journal.mapped[value] ?? value
  const pendingVenue = draft.venues.find(item => item.id === draft.venueId)
  const pendingCourts = draft.courts.filter(item => draft.courtIds.includes(item.id))
  const pendingPlayers = draft.players.filter(item => draft.playerIds.includes(item.id))
  const checkTemp = (ids: readonly string[], rows: readonly { id: string }[]) => {
    if (ids.some(value => isTemporaryId(value) && !rows.some(row => row.id === value))) throw new Error('Bản nháp thiếu hồ sơ tạm.')
  }
  checkTemp([draft.venueId], draft.venues); checkTemp(draft.courtIds, pendingCourts); checkTemp(draft.playerIds, pendingPlayers)
  if (pendingCourts.some(c => c.venueId !== draft.venueId)) throw new Error('Sân không thuộc địa điểm đã chọn.')
  progress('Đang kiểm tra địa điểm, sân và người chơi…', journal.sessionId)
  const [venues, players] = await Promise.all([getVenues(), getSetupPlayers()])
  const targetVenue = resolve(draft.venueId)
  if (!isTemporaryId(targetVenue) && !venues.some(v => v.id === targetVenue && v.active)) throw new Error('Địa điểm không còn hoạt động.')
  if (pendingVenue && isTemporaryId(targetVenue) && venues.some(v => normalizedIdentityName(v.name) === normalizedIdentityName(pendingVenue.request.name))) throw new Error('Địa điểm cùng tên đã tồn tại. Chọn địa điểm có sẵn.')
  for (const playerId of draft.playerIds.map(resolve).filter(value => !isTemporaryId(value))) {
    if (!players.some(p => p.id === playerId && Array.isArray(p.sportProfiles))) throw new Error('Một người chơi đã chọn không còn khả dụng.')
  }
  const createdIds = new Set(Object.values(journal.mapped))
  for (const player of pendingPlayers.filter(item => isTemporaryId(resolve(item.id)))) {
    const matches = possibleDuplicatePlayers(players, player.request.displayName).filter(p => !createdIds.has(p.id)).map(p => p.id)
    if (!sameIds(matches, player.knownMatches)) throw new Error('Hồ sơ trùng tên đã thay đổi: ' + player.request.displayName + '. Bỏ chọn hồ sơ nháp và chọn lại trước khi tạo.')
  }
  const existingCourts = isTemporaryId(targetVenue) ? [] : await getSetupVenueCourts(targetVenue)
  for (const courtId of draft.courtIds.map(resolve).filter(value => !isTemporaryId(value))) {
    if (!existingCourts.some(c => c.id === courtId && c.active && c.sport === 'BADMINTON')) throw new Error('Một sân đã chọn không còn khả dụng.')
  }
  for (const court of pendingCourts.filter(item => isTemporaryId(resolve(item.id)))) {
    if (existingCourts.some(c => normalizedIdentityName(c.name) === normalizedIdentityName(court.request.name))) throw new Error('Sân cùng tên đã tồn tại: ' + court.request.name + '. Kiểm tra lại.')
  }
  if (readDraft(id)?.revision !== revision || JSON.stringify(readJournal(id)) !== JSON.stringify(previous)) throw new Error('Bản nháp đã thay đổi ở tab khác.')
  checkpoint({})
  async function createOnce(key: string, task: () => Promise<{ id: string }>, session = false) {
    if (session ? journal.sessionId !== null : journal.mapped[key]) return
    checkpoint({ pending: key })
    try {
      const result = await task()
      if (!result.id || isTemporaryId(result.id)) throw new Error('Phản hồi không có mã thật.')
      checkpoint(session ? { sessionId: result.id, pending: null } : { mapped: { ...journal.mapped, [key]: result.id }, pending: null })
    } catch (error) {
      if (error instanceof HttpError && [400, 401, 403, 404, 409, 422].includes(error.status)) {
        checkpoint({ pending: null })
        releaseEmptyJournal(id)
      }
      throw error
    }
  }
  if (pendingVenue) { progress('Đang lưu địa điểm mới…', journal.sessionId); await createOnce(pendingVenue.id, () => createVenue(pendingVenue.request)) }
  const venueId = resolve(draft.venueId)
  for (const court of pendingCourts) { progress('Đang lưu sân mới…', journal.sessionId); await createOnce(court.id, () => createCourt(venueId, court.request)) }
  for (const player of pendingPlayers) {
    progress('Đang lưu người chơi mới…', journal.sessionId)
    await createOnce(player.id, () => createPlayer({ ...player.request, skillLevel: player.request.skillLevel ?? null }))
  }
  progress('Đang tạo phiên…', journal.sessionId)
  const request = validation.request
  await createOnce('session', () => createSession({ ...request, venueId }), true)
  const sessionId = journal.sessionId
  if (!sessionId) throw new Error('Chưa xác định mã phiên.')
  progress('Đang đối chiếu phiên đã tạo…', sessionId)
  const current = await getSetupSession(sessionId)
  if (current.status !== 'PLANNED' && current.status !== 'IN_PROGRESS') throw new Error('Phiên đã thay đổi trạng thái. Mở phiên để kiểm tra.')
  const [courts, participants] = await Promise.all([getSetupSessionCourts(sessionId), getSetupSessionParticipants(sessionId)])
  const allocated = new Set(courts.map(c => c.courtId)), registered = new Set(participants.map(p => p.playerId))
  if (current.status === 'IN_PROGRESS' && (draft.courtIds.map(resolve).some(value => !allocated.has(value)) || draft.playerIds.map(resolve).some(value => !registered.has(value)))) {
    throw new Error('Phiên đã bắt đầu nhưng còn thiếu sân/người chơi. Mở phiên để kiểm tra; không tự tạo lại.')
  }
  if (current.status === 'PLANNED') {
    for (const courtId of new Set(draft.courtIds.map(resolve))) {
      if (!allocated.has(courtId)) { progress('Đang thêm sân vào phiên…', sessionId); await addSessionCourt(sessionId, { courtId }) }
    }
    for (const playerId of new Set(draft.playerIds.map(resolve))) {
      if (!registered.has(playerId)) { progress('Đang thêm người chơi vào phiên…', sessionId); await addSessionParticipant(sessionId, { playerId }) }
    }
    if (startImmediately) {
      progress('Đang bắt đầu phiên…', sessionId)
      try { await startSetupSession(sessionId) }
      catch (error) { if ((await getSetupSession(sessionId)).status !== 'IN_PROGRESS') throw error }
    }
  }
  finishDraft(id)
  return sessionId
}
