import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CollapsibleSection } from '../../components/CollapsibleSection'
import { discardDraft, listDrafts, readJournal } from './draftWorkspace'

const DRAFTS_PER_PAGE = 6

function load() {
  try {
    return {
      drafts: listDrafts().map(draft => ({ draft, journal: readJournal(draft.id) })),
      error: '',
    }
  } catch {
    return { drafts: [], error: 'Không đọc được bản nháp đã lưu trên thiết bị.' }
  }
}

function searchText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('vi').trim()
}

function savedTime(value: string) {
  if (!value) return 'Chưa có thời điểm lưu'
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(value))
  } catch {
    return 'Không xác định'
  }
}

export function SessionDraftList() {
  const [state, setState] = useState(load)
  const [confirmId, setConfirmId] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [actionError, setActionError] = useState('')
  const filtered = useMemo(() => {
    const query = searchText(search)
    if (!query) return state.drafts
    return state.drafts.filter(({ draft }) => searchText([
      draft.title,
      draft.date,
      ...draft.players.map(player => player.request.displayName),
    ].join(' ')).includes(query))
  }, [search, state.drafts])
  const pageCount = Math.max(1, Math.ceil(filtered.length / DRAFTS_PER_PAGE))
  const currentPage = Math.min(page, pageCount)
  const visibleDrafts = filtered.slice((currentPage - 1) * DRAFTS_PER_PAGE, currentPage * DRAFTS_PER_PAGE)

  if (!state.drafts.length && !state.error) return null

  function removeDraft(id: string) {
    try {
      discardDraft(id)
      setState(load())
      setConfirmId('')
      setActionError('')
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Không thể xóa bản nháp.')
    }
  }

  return (
    <CollapsibleSection
      className="session-discovery draft-list-section"
      label="Phiên nháp"
      heading={<h2>Phiên nháp trên thiết bị này</h2>}
      summary={`${state.drafts.length} bản nháp đã lưu`}
    >
      {(state.error || actionError) && <p className="session-discovery-state session-discovery-error" role="alert">{state.error || actionError}</p>}
      {(state.drafts.length > DRAFTS_PER_PAGE || search.length > 0) && (
        <label className="draft-search">
          <span>Tìm bản nháp</span>
          <input
            type="search"
            value={search}
            placeholder="Tên phiên, ngày hoặc người chơi"
            onChange={event => { setSearch(event.target.value); setPage(1) }}
          />
        </label>
      )}
      {filtered.length === 0 ? (
        <p className="session-discovery-state">Không tìm thấy bản nháp phù hợp.</p>
      ) : (
        <div className="session-discovery-list">
          {visibleDrafts.map(({ draft, journal }) => (
            <article className="session-discovery-card draft-card" key={draft.id}>
              <div>
                <h3>{draft.title || 'Phiên chưa đặt tên'}</h3>
                <p>{draft.date || 'Chưa chọn ngày'} · {draft.courtIds.length} sân · {draft.playerIds.length} người</p>
                <p className="draft-saved-time">Lưu gần nhất: <time dateTime={draft.updatedAt}>{savedTime(draft.updatedAt)}</time></p>
                {journal && <p className="draft-warning" role="status">{journal.pending ? 'Cần kiểm tra kết quả ghi dữ liệu' : 'Đang xác nhận tạo phiên'}</p>}
              </div>
              <div className="draft-card-actions">
                <Link className="secondary-action-button" to={'/sessions/drafts/' + draft.id}>Mở bản nháp</Link>
                {journal?.sessionId && <Link className="secondary-action-button" to={'/sessions/' + journal.sessionId}>Mở phiên đã tạo</Link>}
                {!journal && (confirmId === draft.id ? <>
                  <button className="danger-action-button" type="button" onClick={() => removeDraft(draft.id)}>Xác nhận xóa bản nháp</button>
                  <button className="ghost-action-button" type="button" onClick={() => setConfirmId('')}>Giữ bản nháp</button>
                </> : <button className="danger-action-button" type="button" onClick={() => setConfirmId(draft.id)}>Xóa bản nháp</button>)}
              </div>
            </article>
          ))}
        </div>
      )}
      {pageCount > 1 && (
        <nav className="draft-pagination" aria-label="Phân trang phiên nháp">
          <button className="secondary-action-button" type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Trước</button>
          <span aria-live="polite">Trang {currentPage} / {pageCount}</span>
          <button className="secondary-action-button" type="button" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Sau</button>
        </nav>
      )}
    </CollapsibleSection>
  )
}
