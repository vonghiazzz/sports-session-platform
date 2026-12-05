import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ParticipantView, TeamMemberView } from './liveSessionModel'
import { HostTurnCallPanel } from './HostTurnCallPanel'

const members: readonly TeamMemberView[] = [
  { sessionParticipantId: 'participant-a', teamSide: 'A', teamSlot: 1, slotLabel: 'A1', displayName: 'Player A', dataUnavailable: false },
  { sessionParticipantId: 'participant-b', teamSide: 'A', teamSlot: 2, slotLabel: 'A2', displayName: 'Player B', dataUnavailable: false },
]
const waiting: readonly ParticipantView[] = [{
  sessionParticipantId: 'participant-c', participantCode: 3, buddyPairId: null,
  displayName: 'Player C', status: 'WAITING', skillLevel: 'INTERMEDIATE', skillLabel: 'Trung bình',
  waitingSince: '2026-11-30T09:55:00Z', waitingDuration: '5 phút', dataUnavailable: false,
  completedMatchCount: 0, plannedMatchCount: 0, planningLabel: null,
}]
const response = () => new Response(JSON.stringify({ id: 'match-1', status: 'PLAYING' }), { status: 200 })
const clients: QueryClient[] = []
const dialogMethods = ['showModal', 'close'] as const
const descriptors = dialogMethods.map(method => Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, method))
beforeEach(() => {
  // jsdom does not implement the native top-layer/focus algorithm. Browser simulation tests it.
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value(this: HTMLDialogElement) { this.setAttribute('open', '') } })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute('open') } })
})
afterEach(() => {
  cleanup()
  clients.splice(0).forEach(client => client.clear())
  dialogMethods.forEach((method, i) => {
    const descriptor = descriptors[i]
    if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, method, descriptor)
    else Reflect.deleteProperty(HTMLDialogElement.prototype, method)
  })
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
function setup(candidates = waiting) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: 3 } } })
  clients.push(client)
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  const fetch = vi.fn().mockImplementation(async () => response())
  vi.stubGlobal('fetch', fetch)
  const view = (items: readonly ParticipantView[]) => <QueryClientProvider client={client}>
    <HostTurnCallPanel sessionId="session-1" matchId="match-1" courtName="Sân 1" matchMembers={members} replacementCandidates={items} />
  </QueryClientProvider>
  const rendered = render(view(candidates))
  const select = () => screen.getByRole('combobox', { name: 'Người thay cho Player A' })
  const choose = () => fireEvent.change(select(), { target: { value: 'participant-c' } })
  const confirm = () => screen.getByRole('button', { name: 'Xác nhận đổi' })
  return { client, fetch, invalidate, select, choose, confirm, rerender: (items: readonly ParticipantView[]) => rendered.rerender(view(items)) }
}
it('keeps playing status and opens confirmation without API; cancel resets selection', () => {
  const { fetch, select, choose } = setup()
  expect(screen.getAllByText('Đang thi đấu')).toHaveLength(1)
  expect(screen.queryByText('Đã thấy')).not.toBeInTheDocument()
  expect(screen.queryByText('Chưa thấy')).not.toBeInTheDocument()
  expect(within(select()).getByRole('option', { name: 'Đổi người' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Đổi người' })).not.toBeInTheDocument()
  choose()
  expect(screen.getByRole('dialog', { name: 'Xác nhận đổi người' })).toHaveTextContent('Bạn có muốn thay Player A bằng Player C không?')
  expect(screen.getByRole('dialog')).toHaveTextContent('Sân 1 · Vị trí A1')
  expect(fetch).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(select()).toHaveValue('')
  expect(fetch).not.toHaveBeenCalled()
})
it('replaces even after ACK, only on confirm, once, and reconciles both queries', async () => {
  const { fetch, invalidate, choose, confirm, select } = setup()
  let finish!: (result: Response) => void
  fetch.mockImplementation(() => new Promise<Response>(resolve => { finish = resolve }))
  choose()
  const button = confirm()
  act(() => { fireEvent.click(button); fireEvent.click(button) })
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  expect(confirm()).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Hủy' })).toBeDisabled()
  expect(select()).toBeDisabled()
  expect(fetch.mock.calls[0][0]).toBe('/api/matches/match-1/participants/participant-a/replace')
  expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'POST', body: JSON.stringify({ replacementSessionParticipantId: 'participant-c' }) })
  await act(async () => finish(response()))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(select()).toHaveValue('')
  expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([['sessionMatches', 'session-1'], ['sessionParticipants', 'session-1']])
})
it('does not submit a candidate that becomes stale while confirmation is open', () => {
  const { choose, confirm, fetch, rerender, select } = setup()
  choose()
  rerender([])
  expect(confirm()).toBeDisabled()
  expect(screen.getByRole('alert')).toHaveTextContent('Danh sách đã thay đổi')
  fireEvent.click(confirm())
  fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))
  expect(select()).toHaveValue('')
  expect(select()).toBeDisabled()
  expect(fetch).not.toHaveBeenCalled()
})
it('refetches after API failure without retrying mutation and resets selection', async () => {
  const { choose, confirm, fetch, invalidate, select } = setup()
  fetch.mockImplementation(async () => new Response(JSON.stringify({ message: 'stale candidate' }), { status: 409 }))
  choose(); fireEvent.click(confirm())
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Không thể đổi người'))
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(invalidate).toHaveBeenCalledTimes(2)
  expect(select()).toHaveValue('')
})
it('blocks further mutation after failed synchronization; refresh button only retries reads', async () => {
  const { choose, confirm, fetch, invalidate, select } = setup()
  invalidate.mockRejectedValueOnce(new Error('offline'))
  choose(); fireEvent.click(confirm())
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('chưa đồng bộ'))
  expect(select()).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Làm mới dữ liệu' }))
  await waitFor(() => expect(select()).toBeEnabled())
  expect(fetch).toHaveBeenCalledTimes(1)
})
it('shows no replacement candidate and preserves ordered team slots', () => {
  const { fetch, select } = setup([])
  expect(screen.getByText('Hiện không có người chơi đang chờ để thay.')).toBeVisible()
  expect(select()).toBeDisabled()
  expect(screen.getAllByRole('listitem').map(row => row.textContent)).toEqual(['A1 Player AĐổi người', 'A2 Player BĐổi người'])
  expect(fetch).not.toHaveBeenCalled()
})
it('sorts options by Vietnamese name, ties by ID, and preserves selected ID on rerender', () => {
  const candidate = (id: string, displayName: string) => ({ ...waiting[0], sessionParticipantId: id, displayName })
  const source = [candidate('z', 'Đức'), candidate('participant-c', 'an'), candidate('a', 'An'), candidate('d', 'Dung')]
  const { select, choose, rerender } = setup(source)
  const options = () => within(select()).getAllByRole('option').map(option => (option as HTMLOptionElement).value)
  expect(options()).toEqual(['', 'a', 'participant-c', 'd', 'z'])
  choose(); rerender([...source].reverse())
  expect(select()).toHaveValue('participant-c')
  expect(source.map(item => item.sessionParticipantId)).toEqual(['z','participant-c','a','d'])
})

it('shows live ACK state and sends one generation-scoped resend only for pending member', async () => {
  const { client, fetch } = setup()
  const call = { id: 'call-a', matchId: 'match-1', sessionParticipantId: 'participant-a',
    playerDisplayName: 'Player A', courtName: 'Sân 1', status: 'NOT_ACKNOWLEDGED',
    acknowledgedAt: null, arrivedAt: null, createdAt: '2026-12-05T00:00:00Z',
    expiresAt: '2026-12-05T00:00:30Z', reminderCount: 1 }
  act(() => client.setQueryData(['sessionTurnCalls', 'session-1'], [call,
    { ...call, id: 'call-b', sessionParticipantId: 'participant-b', status: 'ACKNOWLEDGED',
      acknowledgedAt: '2026-12-05T00:00:05Z' }]))
  const button = await screen.findByRole('button', { name: 'Gửi lại cho Player A' })
  expect(screen.getByText('Đã thấy')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Gửi lại cho Player B' })).not.toBeInTheDocument()
  fireEvent.click(button); fireEvent.click(button)
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  expect(fetch.mock.calls[0][0]).toBe('/api/sessions/session-1/turn-calls/call-a/resend')
  expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'POST', body: JSON.stringify({ expectedExpiresAt: call.expiresAt }) })
  act(() => client.setQueryData(['sessionTurnCalls', 'session-1'], [{ ...call, status: 'ACKNOWLEDGED',
    acknowledgedAt: '2026-12-05T00:00:07Z' }]))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Gửi lại cho Player A' })).not.toBeInTheDocument())
})
