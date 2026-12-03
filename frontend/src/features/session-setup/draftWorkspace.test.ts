import { beforeEach, describe, expect, it, vi } from 'vitest'
import { discardDraft, emptyDraft, listDrafts, readDraft, readJournal, saveDraft, saveJournal } from './draftWorkspace'

describe('local draft workspace', () => {
  beforeEach(() => localStorage.clear())
  it('keeps independent drafts and rejects stale revisions without overwriting', () => {
    const first = emptyDraft('a')
    const saved = saveDraft(first, { title: 'Phiên 1', playerIds: ['p1'] })
    saveDraft(emptyDraft('b'), { title: 'Phiên 2', courtIds: ['c2'] })
    expect(readDraft('a')).toEqual(saved)
    expect(listDrafts()).toHaveLength(2)
    expect(() => saveDraft(first, { title: 'stale' })).toThrow(/tab khác/)
    discardDraft('b')
    expect(listDrafts().map(draft => draft.id)).toEqual(['a'])
  })
  it('preserves a publish checkpoint and disallows editing or deleting an unresolved draft', () => {
    const saved = saveDraft(emptyDraft('a'), { title: 'Phiên' })
    const journal = { revision: saved.revision, startImmediately: false, mapped: {}, pending: 'session', sessionId: null, completed: false }
    saveJournal('a', journal)
    expect(readJournal('a')).toEqual(journal)
    expect(() => saveDraft(saved, { title: 'new' })).toThrow()
    expect(() => discardDraft('a')).toThrow()
    expect(readDraft('a')).toEqual(saved)
  })
})

it('does not overwrite saved values when localStorage runs out of space', () => {
  const saved = saveDraft(emptyDraft('quota'), { title: 'Saved' })
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new DOMException('Storage full', 'QuotaExceededError') })
  try {
    expect(() => saveDraft(saved, { title: 'Unsaved' })).toThrow()
    expect(readDraft('quota')).toEqual(saved)
  } finally { write.mockRestore() }
})
it('requires current revision even for no-op selection and stale deletion', () => {
  const first = saveDraft(emptyDraft('stale'), { title: 'First' })
  const latest = saveDraft(first, { title: 'Latest' })
  expect(() => saveDraft(first, {})).toThrow(/tab khác/)
  expect(() => discardDraft('stale', first.revision)).toThrow(/tab khác/)
  expect(readDraft('stale')).toEqual(latest)
  expect(saveDraft(latest, {})).toEqual(latest)
})
it('fails closed on invalid stored request without changing the original data', () => {
  const draft = saveDraft(emptyDraft('invalid'), { title: 'Saved' })
  const key = 'sports.setup.draft.v1:invalid'
  const corrupt = JSON.stringify({ ...draft, courts: [{ id: 'draft:1', venueId: 'v', request: { name: 'Court', sport: 'UNKNOWN', active: true } }] })
  localStorage.setItem(key, corrupt)
  expect(() => readDraft('invalid')).toThrow(/không hợp lệ/)
  expect(localStorage.getItem(key)).toBe(corrupt)
})
