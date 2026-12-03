import { useRef, useState } from 'react'
import { emptyDraft, readDraft, saveDraft, type DraftWorkspace } from './draftWorkspace'

export function useDraftWorkspace(id: string) {
  const [initial] = useState(() => {
    try { return { draft: readDraft(id) ?? emptyDraft(id), error: '' } }
    catch { return { draft: emptyDraft(id), error: 'Không đọc được bản nháp. Kiểm tra bộ nhớ trình duyệt.' } }
  })
  const [draft, setDraft] = useState(initial.draft)
  const [storageError, setStorageError] = useState(initial.error)
  const [storageStatus, setStorageStatus] = useState<'new' | 'saving' | 'saved' | 'error'>(
    initial.error ? 'error' : initial.draft.revision > 0 ? 'saved' : 'new',
  )
  const current = useRef(initial.draft)
  function update(patch: Partial<DraftWorkspace> | ((draft: DraftWorkspace) => Partial<DraftWorkspace>)): boolean {
    setStorageStatus('saving')
    try {
      const previous = current.current
      const next = saveDraft(previous, typeof patch === 'function' ? patch(previous) : patch)
      current.current = next
      setDraft(next); setStorageError(''); setStorageStatus('saved')
      return true
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : 'Không thể lưu bản nháp.')
      setStorageStatus('error')
      return false
    }
  }
  return { draft, update, storageError, storageStatus }
}
