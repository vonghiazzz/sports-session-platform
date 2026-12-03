import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { emptyDraft, listDrafts, saveDraft, saveJournal } from './draftWorkspace'
import { SessionDraftList } from './SessionDraftList'

function renderList() {
  return {
    user: userEvent.setup(),
    ...render(<MemoryRouter><SessionDraftList /></MemoryRouter>),
  }
}

describe('SessionDraftList', () => {
  beforeEach(() => localStorage.clear())

  it('searches and paginates many independent drafts without losing them', async () => {
    for (let index = 1; index <= 7; index++) {
      saveDraft(emptyDraft(`draft-${index}`), {
        title: index === 7 ? 'Giải cuối tuần' : `Phiên ${index}`,
        date: `2026-12-${String(index).padStart(2, '0')}`,
      })
    }
    const { user } = renderList()
    expect(screen.getAllByRole('link', { name: 'Mở bản nháp' })).toHaveLength(6)
    expect(screen.getByText('Trang 1 / 2')).toBeVisible()
    await user.type(screen.getByLabelText('Tìm bản nháp'), 'giai cuoi tuan')
    expect(screen.getByRole('heading', { name: 'Giải cuối tuần' })).toBeVisible()
    expect(screen.getAllByRole('link', { name: 'Mở bản nháp' })).toHaveLength(1)
    expect(listDrafts()).toHaveLength(7)
  })

  it('requires confirmation before deleting and prevents deletion during publish recovery', async () => {
    const removable = saveDraft(emptyDraft('remove'), { title: 'Nháp có thể xóa' })
    const locked = saveDraft(emptyDraft('locked'), { title: 'Nháp đang xác nhận' })
    saveJournal('locked', {
      revision: locked.revision,
      startImmediately: true,
      mapped: {},
      pending: 'session',
      sessionId: null,
      completed: false,
    })
    const { user } = renderList()
    expect(removable.revision).toBe(1)
    expect(screen.getByText('Cần kiểm tra kết quả ghi dữ liệu')).toBeVisible()
    expect(screen.getAllByRole('button', { name: 'Xóa bản nháp' })).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Xóa bản nháp' }))
    expect(listDrafts()).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Xác nhận xóa bản nháp' }))
    expect(listDrafts().map(draft => draft.id)).toEqual(['locked'])
  })

  it('keeps the active search visible after deleting down to one page', async () => {
    for (let index = 1; index <= 7; index++) {
      saveDraft(emptyDraft(`delete-${index}`), { title: `Nháp ${index}` })
    }
    const { user } = renderList()
    await user.type(screen.getByLabelText('Tìm bản nháp'), 'Nháp 7')
    await user.click(screen.getByRole('button', { name: 'Xóa bản nháp' }))
    await user.click(screen.getByRole('button', { name: 'Xác nhận xóa bản nháp' }))
    expect(screen.getByLabelText('Tìm bản nháp')).toHaveValue('Nháp 7')
    expect(screen.getByText('Không tìm thấy bản nháp phù hợp.')).toBeVisible()
  })
})
