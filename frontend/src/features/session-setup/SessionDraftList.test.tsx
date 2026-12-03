import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { emptyDraft, listDrafts, saveDraft, saveJournal } from './draftWorkspace'
import { SessionDraftList } from './SessionDraftList'

describe('SessionDraftList', () => {
  beforeEach(() => localStorage.clear())
  it('searches all drafts, pages ten at a time and only deletes after confirmation', async () => {
    for (let i = 1; i <= 12; i++) saveDraft(emptyDraft('draft-' + i), { title: 'Phiên ' + i })
    const user = userEvent.setup()
    render(<SessionDraftList />, { wrapper: MemoryRouter })
    expect(screen.getAllByRole('link', { name: 'Mở bản nháp' })).toHaveLength(10)
    const nav = within(screen.getByRole('navigation', { name: 'Phân trang phiên nháp' }))
    await user.click(nav.getByRole('button', { name: 'Sau' }))
    expect(screen.getAllByRole('link', { name: 'Mở bản nháp' })).toHaveLength(2)
    await user.type(screen.getByLabelText('Tìm phiên nháp'), 'phien 12')
    expect(screen.getAllByRole('link', { name: 'Mở bản nháp' })).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Mở bản nháp' })).toHaveAttribute('href', '/sessions/drafts/draft-12')
    await user.click(screen.getByRole('button', { name: 'Xóa bản nháp' }))
    expect(listDrafts()).toHaveLength(12)
    await user.click(screen.getByRole('button', { name: 'Xác nhận xóa nháp' }))
    expect(listDrafts()).toHaveLength(11)
  })
  it('finds drafts across pages by date and accent-insensitive staged player name', async () => {
    saveDraft(emptyDraft('target'), {
      title: 'Buổi cuối tuần', date: '2026-12-05',
      players: [{ id: 'draft:player', request: { displayName: 'Đặng Văn An', sport: 'BADMINTON', skillLevel: 'WEAK' }, knownMatches: [] }],
      playerIds: ['draft:player'],
    })
    for (let i = 1; i <= 12; i++) saveDraft(emptyDraft('other-' + i), { title: 'Phiên ' + i, date: '2026-12-06' })
    const user = userEvent.setup()
    render(<SessionDraftList />, { wrapper: MemoryRouter })
    const input = screen.getByLabelText('Tìm phiên nháp')
    await user.type(input, 'dang van an')
    expect(screen.getAllByRole('link', { name: 'Mở bản nháp' })).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Mở bản nháp' })).toHaveAttribute('href', '/sessions/drafts/target')
    await user.clear(input)
    await user.type(input, '2026-12-05')
    expect(screen.getAllByRole('link', { name: 'Mở bản nháp' })).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Mở bản nháp' })).toHaveAttribute('href', '/sessions/drafts/target')
    await user.clear(input)
    await user.type(input, 'khong ton tai')
    expect(screen.getByText('Không có bản nháp phù hợp')).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Mở bản nháp' })).not.toBeInTheDocument()
    expect(listDrafts()).toHaveLength(13)
  })
  it('does not offer deletion for a draft with unresolved writes', () => {
    const draft = saveDraft(emptyDraft('locked'), { title: 'Locked' })
    saveJournal(draft.id, { revision: draft.revision, mapped: {}, pending: 'session', startImmediately: true, sessionId: null, completed: false })
    render(<SessionDraftList />, { wrapper: MemoryRouter })
    expect(screen.getByText('Cần kiểm tra')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Xóa bản nháp' })).not.toBeInTheDocument()
  })
})
