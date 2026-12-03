import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CollapsibleSection } from '../../components/CollapsibleSection'
import { normalizedIdentityName } from '../../lib/playerIdentity'
import { formatVietnamDateTime } from '../../lib/presentation'
import { discardDraft, isTemporaryId, listDrafts, readJournal } from './draftWorkspace'
import '../session-discovery/SessionDiscoveryList.css'
import './DraftActions.css'

const PAGE_SIZE = 10
function load() {
  try { return { drafts: listDrafts().map(draft => ({ draft, journal: readJournal(draft.id) })), error: '' } }
  catch { return { drafts: [], error: 'Không đọc được bản nháp đã lưu trên thiết bị.' } }
}
export function SessionDraftList() {
  const [state, setState] = useState(load)
  const [confirmId, setConfirmId] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [actionError, setActionError] = useState('')
  useEffect(() => {
    function refresh(event: StorageEvent) {
      if (event.key === null || event.key.startsWith('sports.setup.')) {
        setState(load())
        setConfirmId('')
      }
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [])
  if (!state.drafts.length && !state.error && !actionError) return null
  const query = normalizedIdentityName(search)
  const filtered = state.drafts.filter(({ draft }) => [
    draft.title || 'Phiên chưa đặt tên',
    draft.date,
    ...draft.players.map(player => player.request.displayName),
  ].some(value => normalizedIdentityName(value).includes(query)))
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const start = (currentPage - 1) * PAGE_SIZE
  return (
    <CollapsibleSection className="session-discovery draft-list" label="Phiên nháp" heading={<div>
      <h2>Phiên nháp trên thiết bị này</h2>
      <p className="draft-list-summary">{state.drafts.length} bản nháp · Chưa đồng bộ giữa các thiết bị</p>
    </div>}>
      {state.error && <p role="alert" className="draft-list-error">{state.error}</p>}
      {actionError && <p role="alert" className="draft-list-error">{actionError}</p>}
      <div className="draft-list-toolbar">
        <label>Tìm phiên nháp<input type="search" value={search} placeholder="Tên phiên, ngày hoặc tên người mới lưu tạm" onChange={event => { setSearch(event.target.value); setPage(1); setConfirmId('') }} /></label>
        <span role="status">{filtered.length ? `Hiển thị ${start + 1}–${Math.min(start + PAGE_SIZE, filtered.length)} / ${filtered.length} bản nháp` : 'Không có bản nháp phù hợp'}</span>
      </div>
      <div className="session-discovery-list">
        {filtered.slice(start, start + PAGE_SIZE).map(({ draft, journal }) => (
          <article className="session-discovery-card draft-list-card" key={draft.id}>
            <div className="draft-card-info">
              <span className="draft-card-status">{journal?.pending ? 'Cần kiểm tra' : journal ? 'Đang xác nhận' : 'Bản nháp'}</span>
              <h3>{draft.title || 'Phiên chưa đặt tên'}</h3>
              <p>{draft.date || 'Chưa chọn ngày'}{draft.startTime ? ' · ' + draft.startTime + (draft.endTime ? '–' + draft.endTime : '') : ''}</p>
              <p>{draft.courtIds.length} sân · {draft.playerIds.length} người · {draft.playerIds.filter(isTemporaryId).length} người mới lưu tạm</p>
              <small>Lưu gần nhất: <time dateTime={draft.updatedAt}>{formatVietnamDateTime(draft.updatedAt)}</time></small>
            </div>
            <div className="draft-card-actions">
              <Link className="draft-action draft-action-secondary" to={'/sessions/drafts/' + encodeURIComponent(draft.id)}>Mở bản nháp</Link>
              {journal?.sessionId && <Link className="draft-action draft-action-secondary" to={'/sessions/' + encodeURIComponent(journal.sessionId)}>Mở phiên đã tạo</Link>}
              {!journal && (confirmId === draft.id ? <>
                <p className="draft-delete-note">Chỉ xóa dữ liệu tạm trên thiết bị này.</p>
                <button className="draft-action draft-action-danger" type="button" onClick={() => {
                  try { discardDraft(draft.id, draft.revision); setActionError('') }
                  catch (error) { setActionError(error instanceof Error ? error.message : 'Không thể xóa bản nháp.') }
                  setState(load()); setConfirmId('')
                }}>Xác nhận xóa nháp</button>
                <button className="draft-action draft-action-secondary" type="button" onClick={() => setConfirmId('')}>Hủy</button>
              </> : <button className="draft-action draft-action-danger" type="button" onClick={() => { setActionError(''); setConfirmId(draft.id) }}>Xóa bản nháp</button>)}
            </div>
          </article>
        ))}
      </div>
      {pageCount > 1 && <nav className="draft-list-pagination" aria-label="Phân trang phiên nháp">
        <button type="button" className="draft-action draft-action-secondary" disabled={currentPage === 1} onClick={() => { setPage(currentPage - 1); setConfirmId('') }}>Trước</button>
        <span>Trang {currentPage} / {pageCount}</span>
        <button type="button" className="draft-action draft-action-secondary" disabled={currentPage === pageCount} onClick={() => { setPage(currentPage + 1); setConfirmId('') }}>Sau</button>
      </nav>}
    </CollapsibleSection>
  )
}
