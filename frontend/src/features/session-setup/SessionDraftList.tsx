import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CollapsibleSection } from '../../components/CollapsibleSection'
import { discardDraft, listDrafts, readJournal } from './draftWorkspace'

function load() {
  try { return { drafts: listDrafts().map(draft => ({ draft, journal: readJournal(draft.id) })), error: '' } }
  catch { return { drafts: [], error: 'Không đọc được bản nháp đã lưu trên thiết bị.' } }
}
export function SessionDraftList() {
  const [state, setState] = useState(load)
  const [confirmId, setConfirmId] = useState('')
  if (!state.drafts.length && !state.error) return null
  return (
    <CollapsibleSection className="session-discovery" label="Phiên nháp" heading={<h2>Phiên nháp trên thiết bị này</h2>}>
      {state.error && <p role="alert">{state.error}</p>}
      <div className="session-discovery-list">
        {state.drafts.map(({ draft, journal }) => (
          <article className="session-discovery-card" key={draft.id}>
            <div><h3>{draft.title || 'Phiên chưa đặt tên'}</h3>
              <p>{draft.date || 'Chưa chọn ngày'} · {draft.courtIds.length} sân · {draft.playerIds.length} người</p>
              {journal && <p>{journal.pending ? 'Cần kiểm tra kết quả ghi dữ liệu' : 'Đang xác nhận phiên'}</p>}
            </div>
            <div><Link to={'/sessions/drafts/' + draft.id}>Mở bản nháp</Link>
              {journal?.sessionId && <Link to={'/sessions/' + journal.sessionId}>Mở phiên đã tạo</Link>}
              {!journal && (confirmId === draft.id ? <>
                <button type="button" onClick={() => { try { discardDraft(draft.id); setState(load()); setConfirmId('') } catch { setState(load()) } }}>Xác nhận xóa nháp</button>
                <button type="button" onClick={() => setConfirmId('')}>Hủy</button>
              </> : <button type="button" onClick={() => setConfirmId(draft.id)}>Xóa nháp</button>)}
            </div>
          </article>
        ))}
      </div>
    </CollapsibleSection>
  )
}
