import { useRef, useState } from 'react'
import { emptyDraft, readDraft, saveDraft, type DraftWorkspace } from './draftWorkspace'

export function useDraftWorkspace(id: string) {
  const [initial] = useState(() => {
    try { return { draft: readDraft(id) ?? emptyDraft(id), error: '' } }
    catch { return { draft: emptyDraft(id), error: 'Không đọc được bản nháp. Kiểm tra bộ nhớ trình duyệt.' } }
  })
  const [draft, setDraft] = useState(initial.draft)
  const [storageError, setStorageError] = useState(initial.error)
  const current = useRef(initial.draft)
  function update(patch: Partial<DraftWorkspace> | ((draft: DraftWorkspace) => Partial<DraftWorkspace>)): boolean {
    try {
      const previous = current.current
      const changes = typeof patch === 'function' ? patch(previous) : patch
      if (Object.keys(changes).length === 0 && storageError) return false
      const next = saveDraft(previous, changes)
      current.current = next
      setDraft(next); setStorageError('')
      return true
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : 'Không thể lưu bản nháp.')
      return false
    }
  }
  return { draft, update, storageError }
}
