import { beforeEach, describe, expect, it } from 'vitest'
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
