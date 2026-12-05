import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionFinancePanel } from './SessionFinancePanel'
import type { ParticipantView } from './liveSessionModel'

const emptyFinance = {
  sessionId: 'session-1',
  maleCount: 0,
  maleFeePerPerson: 0,
  maleRevenue: 0,
  femaleCount: 0,
  femaleFeePerPerson: 0,
  femaleRevenue: 0,
  participantRevenue: 0,
  courtCount: 0,
  courtHours: 0,
  courtHourlyRate: 0,
  courtCost: 0,
  shuttleItems: [],
  shuttleCost: 0,
  totalExpense: 0,
  netAmount: 0,
  participantPayments: [],
  totalOwed: 0,
  totalPaid: 0,
  outstandingAmount: 0,
  closed: false,
  closedAt: null,
  createdAt: null,
  updatedAt: null,
}

function participant(
  id: string,
  code: number,
  displayName: string,
): ParticipantView {
  return {
    sessionParticipantId: id,
    participantCode: code,
    buddyPairId: null,
    displayName,
    status: 'WAITING',
    skillLevel: 'INTERMEDIATE',
    skillLabel: 'Trung bình',
    waitingSince: '2026-12-02T08:00:00Z',
    waitingDuration: '10 phút',
    dataUnavailable: false,
    completedMatchCount: 0,
    plannedMatchCount: 0,
    planningLabel: null,
  }
}

function renderPanel(
  participants: readonly ParticipantView[] = [],
  completedMatchCount = 0,
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const onClose = vi.fn()
  const view = (roster: readonly ParticipantView[]) => (
    <QueryClientProvider client={client}>
      <SessionFinancePanel
        sessionId="session-1"
        participants={roster}
        completedMatchCount={completedMatchCount}
        onClose={onClose}
      />
    </QueryClientProvider>
  )
  const rendered = render(view(participants))
  return { client, onClose, rerenderRoster: (roster: readonly ParticipantView[]) => rendered.rerender(view(roster)), unmount: rendered.unmount }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

it('calculates partial shuttle tube cost and preserves legacy finance flow', async () => {
  const user = userEvent.setup()
  const fetch = vi.fn()
    .mockResolvedValueOnce(
      new Response(JSON.stringify(emptyFinance), { status: 200 }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify(emptyFinance), { status: 200 }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify({
        ...emptyFinance,
        maleCount: 20,
        maleFeePerPerson: 100000,
        maleRevenue: 2000000,
        femaleCount: 10,
        femaleFeePerPerson: 80000,
        femaleRevenue: 800000,
        participantRevenue: 2800000,
        courtCount: 4,
        courtHours: 3.5,
        courtHourlyRate: 150000,
        courtCost: 2100000,
        shuttleItems: [{
          id: 'item-1',
          name: 'Yonex AS-30',
          quantity: 0,
          unitPrice: 270000,
          usedPieces: 8,
          piecesPerTube: 12,
          totalCost: 180000,
        }],
        shuttleCost: 180000,
        totalExpense: 2280000,
        netAmount: 520000,
      }), { status: 200 }),
    )
  vi.stubGlobal('fetch', fetch)

  renderPanel()

  expect(
    await screen.findByRole('heading', { name: 'Tài chính buổi chơi' }),
  ).toBeVisible()
  const maleCountInput = await screen.findByLabelText('Số người nam')

  await user.clear(maleCountInput)
  await user.type(maleCountInput, '20')
  await user.clear(screen.getByLabelText('Giá / nam'))
  await user.type(screen.getByLabelText('Giá / nam'), '100000')
  await user.clear(screen.getByLabelText('Số người nữ'))
  await user.type(screen.getByLabelText('Số người nữ'), '10')
  await user.clear(screen.getByLabelText('Giá / nữ'))
  await user.type(screen.getByLabelText('Giá / nữ'), '80000')
  await user.clear(screen.getByLabelText('Số sân'))
  await user.type(screen.getByLabelText('Số sân'), '4')
  await user.clear(screen.getByLabelText('Số giờ / sân'))
  await user.type(screen.getByLabelText('Số giờ / sân'), '3.5')
  await user.clear(screen.getByLabelText('Giá / giờ / sân'))
  await user.type(screen.getByLabelText('Giá / giờ / sân'), '150000')

  await user.click(screen.getByRole('button', { name: '+ Thêm loại cầu' }))
  await user.type(screen.getByLabelText('Loại cầu'), 'Yonex AS-30')
  await user.clear(screen.getByLabelText('Đã dùng (trái)'))
  await user.type(screen.getByLabelText('Đã dùng (trái)'), '8')
  await user.clear(screen.getByLabelText('Trái / ống'))
  await user.type(screen.getByLabelText('Trái / ống'), '12')
  await user.clear(screen.getByLabelText('Giá / ống'))
  await user.type(screen.getByLabelText('Giá / ống'), '270000')

  expect(screen.getByText(/8\/12 ×/)).toBeVisible()

  const summary = screen.getByLabelText('Tổng kết tài chính')
  expect(within(summary).getByText(/2\.800\.000/)).toBeVisible()
  expect(within(summary).getByText(/180\.000/)).toBeVisible()
  expect(within(summary).getByText(/520\.000/)).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Lưu tài chính' }))

  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3))
  expect(fetch.mock.calls[2][0]).toBe('/api/sessions/session-1/finance')
  expect(fetch.mock.calls[2][1]).toMatchObject({
    method: 'PUT',
    body: JSON.stringify({
      maleCount: 20,
      maleFeePerPerson: 100000,
      femaleCount: 10,
      femaleFeePerPerson: 80000,
      courtCount: 4,
      courtHours: 3.5,
      courtHourlyRate: 150000,
      shuttleItems: [{
        name: 'Yonex AS-30',
        quantity: 0,
        unitPrice: 270000,
        usedPieces: 8,
        piecesPerTube: 12,
      }],
      participantPayments: [],
    }),
  })
})

it('saves participant settlement before closing the finance ledger', async () => {
  const user = userEvent.setup()
  const participants = [
    participant('participant-1', 1, 'An'),
    participant('participant-2', 2, 'Bình'),
  ]
  const settled = {
    ...emptyFinance,
    maleFeePerPerson: 100000,
    femaleFeePerPerson: 80000,
    participantPayments: [
      {
        sessionParticipantId: 'participant-1',
        participantCode: 1,
        displayName: 'An',
        amountOwed: 100000,
        amountPaid: 100000,
        status: 'PAID',
      },
      {
        sessionParticipantId: 'participant-2',
        participantCode: 2,
        displayName: 'Bình',
        amountOwed: 80000,
        amountPaid: 80000,
        status: 'PAID',
      },
    ],
    totalOwed: 180000,
    totalPaid: 180000,
    outstandingAmount: 0,
  }
  const fetch = vi.fn()
    .mockResolvedValueOnce(
      new Response(JSON.stringify(emptyFinance), { status: 200 }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify(emptyFinance), { status: 200 }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify(settled), { status: 200 }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify({
        ...settled,
        closed: true,
        closedAt: '2026-12-02T09:00:00Z',
      }), { status: 200 }),
    )
  vi.stubGlobal('fetch', fetch)

  renderPanel(participants)

  await screen.findByText('#1 An')
  await user.clear(screen.getByLabelText('Giá / nam'))
  await user.type(screen.getByLabelText('Giá / nam'), '100000')
  await user.selectOptions(screen.getByLabelText('Mức phí An'), 'male')
  await user.clear(screen.getByLabelText('Đã thu An'))
  await user.type(screen.getByLabelText('Đã thu An'), '100000')
  await user.clear(screen.getByLabelText('Giá / nữ'))
  await user.type(screen.getByLabelText('Giá / nữ'), '80000')
  await user.selectOptions(screen.getByLabelText('Mức phí Bình'), 'female')
  await user.clear(screen.getByLabelText('Đã thu Bình'))
  await user.type(screen.getByLabelText('Đã thu Bình'), '80000')

  const reconciliation = screen.getByLabelText('Tổng đối soát')
  expect(within(reconciliation).getAllByText(/180\.000/)).toHaveLength(2)
  expect(screen.getByRole('button', { name: 'Chốt sổ' })).toBeEnabled()

  await user.click(screen.getByRole('button', { name: 'Chốt sổ' }))

  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(4))
  expect(fetch.mock.calls[2][0]).toBe('/api/sessions/session-1/finance')
  expect(fetch.mock.calls[2][1]).toMatchObject({ method: 'PUT' })
  expect(JSON.parse(fetch.mock.calls[2][1].body)).toMatchObject({
    participantPayments: [
      {
        sessionParticipantId: 'participant-1',
        amountOwed: 100000,
        amountPaid: 100000,
      },
      {
        sessionParticipantId: 'participant-2',
        amountOwed: 80000,
        amountPaid: 80000,
      },
    ],
  })
  expect(fetch.mock.calls[3][0]).toBe('/api/sessions/session-1/finance/close')
  expect(fetch.mock.calls[3][1]).toMatchObject({ method: 'POST' })
  expect(
    await screen.findByText('Sổ tài chính đã chốt. Dữ liệu hiện ở chế độ chỉ đọc.'),
  ).toBeVisible()
})

it('blocks closeout while participant money is still outstanding', async () => {
  const user = userEvent.setup()
  const fetch = vi.fn().mockResolvedValueOnce(
    new Response(JSON.stringify(emptyFinance), { status: 200 }),
  )
  vi.stubGlobal('fetch', fetch)

  renderPanel([participant('participant-1', 1, 'An')])

  await screen.findByText('#1 An')
  await user.clear(screen.getByLabelText('Giá / nam'))
  await user.type(screen.getByLabelText('Giá / nam'), '100000')
  await user.selectOptions(screen.getByLabelText('Mức phí An'), 'male')

  expect(screen.getByRole('button', { name: 'Chốt sổ' })).toBeDisabled()
  expect(
    screen.getByText(/Cần thu đủ .*100\.000.* trước khi chốt sổ/),
  ).toBeVisible()
})


it('loads shuttle presets lazily and applies default price and pieces per tube', async () => {
  const user = userEvent.setup()
  const fetch = vi.fn()
    .mockResolvedValueOnce(
      new Response(JSON.stringify(emptyFinance), { status: 200 }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify([
        {
          id: 'preset-1',
          name: 'Yonex AS-30',
          defaultTubePrice: 270000,
          defaultPiecesPerTube: 12,
          active: true,
          createdAt: '2026-12-02T08:00:00Z',
          updatedAt: '2026-12-02T08:00:00Z',
        },
      ]), { status: 200 }),
    )
  vi.stubGlobal('fetch', fetch)

  renderPanel()

  const presetButton = await screen.findByRole('button', { name: 'Mẫu cầu' })
  expect(fetch).toHaveBeenCalledTimes(1)

  await user.click(presetButton)
  await screen.findByRole('option', { name: /Yonex AS-30/ })
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(fetch.mock.calls[1][0]).toBe('/api/shuttle-presets')

  await user.selectOptions(
    screen.getByLabelText('Thêm từ mẫu cầu'),
    'preset-1',
  )

  expect(screen.getByLabelText('Loại cầu')).toHaveValue('Yonex AS-30')
  expect(screen.getByLabelText('Giá / ống')).toHaveValue(270000)
  expect(screen.getByLabelText('Trái / ống')).toHaveValue(12)
})


it('derives used shuttle pieces from opening and closing inventory', async () => {
  const user = userEvent.setup()
  const inventoryFinance = {
    ...emptyFinance,
    inventoryTrackingSupported: true,
  }
  const fetch = vi.fn()
    .mockResolvedValueOnce(
      new Response(JSON.stringify(inventoryFinance), { status: 200 }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify(inventoryFinance), { status: 200 }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify({
        ...inventoryFinance,
        shuttleItems: [{
          id: 'inventory-item-1',
          name: 'Yonex AS-30',
          quantity: 0,
          unitPrice: 270000,
          usedPieces: 8,
          piecesPerTube: 12,
          openingPieces: 20,
          closingPieces: 12,
          totalCost: 180000,
        }],
        shuttleCost: 180000,
        totalExpense: 180000,
        netAmount: -180000,
      }), { status: 200 }),
    )
  vi.stubGlobal('fetch', fetch)

  renderPanel()

  await screen.findByRole('button', { name: '+ Thêm loại cầu' })
  await user.click(screen.getByRole('button', { name: '+ Thêm loại cầu' }))
  await user.type(screen.getByLabelText('Loại cầu'), 'Yonex AS-30')
  await user.clear(screen.getByLabelText('Giá / ống'))
  await user.type(screen.getByLabelText('Giá / ống'), '270000')
  await user.click(screen.getByLabelText('Tính từ tồn đầu/cuối'))
  await user.clear(screen.getByLabelText('Tồn đầu (trái)'))
  await user.type(screen.getByLabelText('Tồn đầu (trái)'), '20')
  await user.clear(screen.getByLabelText('Tồn cuối (trái)'))
  await user.type(screen.getByLabelText('Tồn cuối (trái)'), '12')

  expect(screen.getByText(/Đã dùng từ tồn:/)).toHaveTextContent('8 trái')
  expect(screen.getByText(/8\/12 ×/)).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Lưu tài chính' }))
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3))

  expect(JSON.parse(fetch.mock.calls[2][1].body)).toMatchObject({
    shuttleItems: [{
      name: 'Yonex AS-30',
      quantity: 0,
      unitPrice: 270000,
      usedPieces: 8,
      piecesPerTube: 12,
      openingPieces: 20,
      closingPieces: 12,
    }],
  })
})

it('blocks finance save when closing inventory exceeds opening inventory', async () => {
  const user = userEvent.setup()
  const fetch = vi.fn().mockResolvedValueOnce(
    new Response(JSON.stringify({
      ...emptyFinance,
      inventoryTrackingSupported: true,
    }), { status: 200 }),
  )
  vi.stubGlobal('fetch', fetch)

  renderPanel()

  await screen.findByRole('button', { name: '+ Thêm loại cầu' })
  await user.click(screen.getByRole('button', { name: '+ Thêm loại cầu' }))
  await user.type(screen.getByLabelText('Loại cầu'), 'Victor')
  await user.click(screen.getByLabelText('Tính từ tồn đầu/cuối'))
  await user.clear(screen.getByLabelText('Tồn đầu (trái)'))
  await user.type(screen.getByLabelText('Tồn đầu (trái)'), '5')
  await user.clear(screen.getByLabelText('Tồn cuối (trái)'))
  await user.type(screen.getByLabelText('Tồn cuối (trái)'), '6')

  expect(screen.getByRole('button', { name: 'Lưu tài chính' })).toBeDisabled()
  expect(screen.getByText('Tồn cuối không được lớn hơn tồn đầu.')).toBeVisible()
  expect(fetch).toHaveBeenCalledTimes(1)
})


it('derives shuttle cost per completed match and real session participant', async () => {
  const finance = {
    ...emptyFinance,
    shuttleItems: [
      {
        id: 'shuttle-1',
        name: 'Yonex AS-30',
        quantity: 0,
        unitPrice: 270000,
        usedPieces: 8,
        piecesPerTube: 12,
        openingPieces: null,
        closingPieces: null,
        totalCost: 180000,
      },
    ],
    shuttleCost: 180000,
    totalExpense: 180000,
    netAmount: -180000,
  }
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify(finance), { status: 200 }),
    ),
  )

  renderPanel(
    [
      participant('participant-1', 1, 'An'),
      participant('participant-2', 2, 'Bình'),
    ],
    3,
  )

  const analytics = await screen.findByLabelText('Phân tích chi phí cầu')
  expect(within(analytics).getByText('3')).toBeVisible()
  expect(within(analytics).getByText(/60\.000/)).toBeVisible()
  expect(within(analytics).getByText('2')).toBeVisible()
  expect(within(analytics).getByText(/90\.000/)).toBeVisible()
})

it('does not invent shuttle unit costs when denominator is zero', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify(emptyFinance), { status: 200 }),
    ),
  )

  renderPanel()

  const analytics = await screen.findByLabelText('Phân tích chi phí cầu')
  expect(within(analytics).getByText('Chưa có trận hoàn tất')).toBeVisible()
  expect(within(analytics).getByText('Chưa có người chơi')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Xuất CSV đối soát' })).toBeVisible()
})


it('collects the exact outstanding participant amount through the existing finance API', async () => {
  const user = userEvent.setup()
  const participants = [participant('participant-1', 1, 'An')]
  const partial = {
    ...emptyFinance,
    participantPayments: [{
      sessionParticipantId: 'participant-1',
      participantCode: 1,
      displayName: 'An',
      amountOwed: 80000,
      amountPaid: 20000,
      status: 'PARTIALLY_PAID',
    }],
    totalOwed: 80000,
    totalPaid: 20000,
    outstandingAmount: 60000,
  }
  const settled = {
    ...partial,
    participantPayments: [{
      ...partial.participantPayments[0],
      amountPaid: 80000,
      status: 'PAID',
    }],
    totalPaid: 80000,
    outstandingAmount: 0,
  }
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify(partial), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify(partial), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify(settled), { status: 200 }))
  vi.stubGlobal('fetch', fetch)

  renderPanel(participants)

  await screen.findByText('#1 An')
  expect(screen.getByText('Thu một phần')).toBeVisible()
  expect(screen.getByLabelText('Đã thu An')).toHaveValue(20000)

  await user.click(screen.getByRole('button', { name: 'Đã thu' }))

  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3))
  expect(fetch.mock.calls[2][0]).toBe('/api/sessions/session-1/finance')
  expect(JSON.parse(fetch.mock.calls[2][1].body)).toMatchObject({
    participantPayments: [{
      sessionParticipantId: 'participant-1',
      amountOwed: 80000,
      amountPaid: 80000,
    }],
  })
  expect(screen.getByLabelText('Đã thu An')).toHaveValue(80000)
  expect(screen.getByText('Đã thu đủ')).toBeVisible()
  expect(screen.getByRole('button', { name: '✓ Đã thu đủ' })).toBeDisabled()
  expect(within(screen.getByLabelText('Tổng đối soát')).getByText(/Còn thiếu:/))
    .toHaveTextContent('0')
})

it('does not show collect-full success when the finance API save fails', async () => {
  const user = userEvent.setup()
  const participants = [participant('participant-1', 1, 'An')]
  const partial = {
    ...emptyFinance,
    participantPayments: [{
      sessionParticipantId: 'participant-1',
      participantCode: 1,
      displayName: 'An',
      amountOwed: 80000,
      amountPaid: 20000,
      status: 'PARTIALLY_PAID',
    }],
    totalOwed: 80000,
    totalPaid: 20000,
    outstandingAmount: 60000,
  }
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify(partial), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify(partial), { status: 200 }))
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'Finance save failed' }), { status: 500 }),
    )
  vi.stubGlobal('fetch', fetch)

  renderPanel(participants)

  await screen.findByText('#1 An')
  await user.click(screen.getByRole('button', { name: 'Đã thu' }))

  expect(await screen.findByRole('button', { name: 'Đối chiếu với máy chủ' })).toBeVisible()
  expect(screen.getByLabelText('Đã thu An')).toHaveValue(20000)
  expect(screen.getByText('Thu một phần')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Đã thu' })).toBeDisabled()
})

it('soft-deactivates a shuttle preset and removes it from default choices', async () => {
  const user = userEvent.setup()
  const preset = {
    id: 'preset-1',
    name: 'Yonex AS-30',
    defaultTubePrice: 270000,
    defaultPiecesPerTube: 12,
    active: true,
    createdAt: '2026-12-02T08:00:00Z',
    updatedAt: '2026-12-02T08:00:00Z',
  }
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify(emptyFinance), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify([preset]), { status: 200 }))
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ ...preset, active: false }), { status: 200 }),
    )
  vi.stubGlobal('fetch', fetch)
  vi.spyOn(window, 'confirm').mockReturnValue(true)

  renderPanel()
  await user.click(await screen.findByRole('button', { name: 'Mẫu cầu' }))
  await screen.findByRole('option', { name: /Yonex AS-30/ })

  await user.click(screen.getByRole('button', { name: 'Xóa mẫu Yonex AS-30' }))

  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3))
  expect(fetch.mock.calls[2][0]).toBe('/api/shuttle-presets/preset-1')
  expect(fetch.mock.calls[2][1]).toMatchObject({
    method: 'PUT',
    body: JSON.stringify({
      name: 'Yonex AS-30',
      defaultTubePrice: 270000,
      defaultPiecesPerTube: 12,
      active: false,
    }),
  })
  expect(screen.queryByRole('option', { name: /Yonex AS-30/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Xóa mẫu Yonex AS-30' }))
    .not.toBeInTheDocument()
})

it('paginates settlement in groups of ten and preserves all drafts and totals when collapsed', async () => {
  const user = userEvent.setup()
  const roster = Array.from({ length: 23 }, (_, i) => participant('p-' + (i + 1), i + 1, 'Test ' + (i + 1)))
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify(emptyFinance), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify(emptyFinance), { status: 200 }))
    .mockImplementationOnce((_url, init) => {
      const request = JSON.parse(init.body)
      return Promise.resolve(new Response(JSON.stringify({
        ...emptyFinance, ...request,
        participantPayments: request.participantPayments.map((row: { sessionParticipantId: string; amountOwed: number; amountPaid: number }) => {
          const person = roster.find(p => p.sessionParticipantId === row.sessionParticipantId)!
          return { ...row, participantCode: person.participantCode, displayName: person.displayName,
            status: row.amountOwed === 0 ? 'NOT_DUE' : 'UNPAID' }
        }),
      }), { status: 200 }))
    })
  vi.stubGlobal('fetch', fetch)
  renderPanel(roster)
  await screen.findByLabelText('Phải thu Test 1')
  const nav = within(screen.getByRole('navigation', { name: 'Phân trang đối soát' }))
  expect(screen.getAllByLabelText(/^Phải thu Test /)).toHaveLength(10)
  expect(nav.getByRole('button', { name: 'Trước' })).toBeDisabled()
  await user.clear(screen.getByLabelText('Giá / nam'))
  await user.type(screen.getByLabelText('Giá / nam'), '80000')
  await user.clear(screen.getByLabelText('Giá / nữ'))
  await user.type(screen.getByLabelText('Giá / nữ'), '60000')
  await user.selectOptions(screen.getByLabelText('Mức phí Test 1'), 'male')
  await user.click(nav.getByRole('button', { name: 'Sau' }))
  expect(nav.getByText('Trang 2 / 3')).toBeVisible()
  expect(screen.queryByRole('navigation', { name: 'Phân trang mức phí' })).not.toBeInTheDocument()
  expect(screen.getAllByRole('navigation', { name: 'Phân trang đối soát' })).toHaveLength(1)
  await user.selectOptions(screen.getByLabelText('Mức phí Test 11'), 'female')
  await user.click(nav.getByRole('button', { name: 'Sau' }))
  expect(screen.getAllByLabelText(/^Phải thu Test /)).toHaveLength(3)
  expect(nav.getByRole('button', { name: 'Sau' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Thu gọn Thu tiền người chơi' }))
  expect(screen.getByRole('button', { name: 'Mở rộng Thu tiền người chơi' })).toHaveAttribute('aria-expanded', 'false')
  expect(screen.getByRole('button', { name: 'Lưu tài chính' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Chốt sổ' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Mở rộng Thu tiền người chơi' }))
  expect(screen.getByRole('button', { name: 'Thu gọn Thu tiền người chơi' })).toHaveAttribute('aria-expanded', 'true')
  expect(nav.getByText('Trang 3 / 3')).toBeVisible()
  await user.click(nav.getByRole('button', { name: 'Trước' }))
  expect(screen.getByLabelText('Phải thu Test 11')).toHaveValue(60000)
  await user.click(nav.getByRole('button', { name: 'Trước' }))
  expect(screen.getByLabelText('Phải thu Test 1')).toHaveValue(80000)
  await user.click(screen.getByRole('button', { name: 'Lưu tài chính' }))
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3))
  const request = JSON.parse(fetch.mock.calls[2][1].body)
  expect(request.participantPayments).toHaveLength(23)
  expect(request.participantPayments[0]).toMatchObject({ sessionParticipantId: 'p-1', amountOwed: 80000 })
  expect(request.participantPayments[10]).toMatchObject({ sessionParticipantId: 'p-11', amountOwed: 60000 })
})

it('keeps closed ledger pagination and collapsible sections accessible without enabling edits', async () => {
  const user = userEvent.setup()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ ...emptyFinance, closed: true }), { status: 200 })))
  renderPanel(Array.from({ length: 11 }, (_, i) => participant('p-' + i, i + 1, 'Read ' + (i + 1))))
  expect(await screen.findByLabelText('Đã thu Read 1')).toBeDisabled()
  const nav = within(screen.getByRole('navigation', { name: 'Phân trang đối soát' }))
  await user.click(nav.getByRole('button', { name: 'Sau' }))
  expect(screen.getByLabelText('Đã thu Read 11')).toBeDisabled()
  expect(screen.getByLabelText('Phải thu Read 11')).toBeDisabled()
  expect(screen.getByLabelText('Mức phí Read 11')).toBeDisabled()
  expect(nav.getByText('Trang 2 / 2')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Thu gọn Nam / Nữ' }))
  expect(screen.getByRole('button', { name: 'Mở rộng Nam / Nữ' })).toHaveAttribute('aria-expanded', 'false')
  await user.click(screen.getByRole('button', { name: 'Mở rộng Nam / Nữ' }))
  expect(screen.getByLabelText('Số người nam')).toBeDisabled()
})

it('uses selected fee rates, preserves paid amounts, and blocks invalid closeout with editable owed inputs', async () => {
  const user = userEvent.setup()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(emptyFinance), { status: 200 })))
  renderPanel([participant('p-1', 1, 'An'), participant('p-2', 2, 'Bình')])
  await screen.findByLabelText('Đã thu An')
  await user.clear(screen.getByLabelText('Giá / nam'))
  await user.type(screen.getByLabelText('Giá / nam'), '80000')
  await user.clear(screen.getByLabelText('Giá / nữ'))
  await user.type(screen.getByLabelText('Giá / nữ'), '60000')
  expect(screen.getByRole('button', { name: 'Chốt sổ' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Áp giá nam cho người chưa có mức phí' }))
  await user.selectOptions(screen.getByLabelText('Mức phí Bình'), 'female')
  expect(screen.getByLabelText('Phải thu An')).toHaveValue(80000)
  expect(screen.getByLabelText('Phải thu Bình')).toHaveValue(60000)
  expect(screen.getByLabelText('Phải thu An').tagName).toBe('INPUT')
  await user.clear(screen.getByLabelText('Đã thu An'))
  await user.type(screen.getByLabelText('Đã thu An'), '80000')
  await user.clear(screen.getByLabelText('Giá / nam'))
  await user.type(screen.getByLabelText('Giá / nam'), '70000')
  expect(screen.getByLabelText('Phải thu An')).toHaveValue(70000)
  expect(screen.getByLabelText('Đã thu An')).toHaveValue(80000)
  expect(screen.getByRole('button', { name: 'Lưu tài chính' })).toBeDisabled()
  expect(screen.getByText(/đã thu nhiều hơn mức phải thu/)).toBeVisible()
})

const safetyRoster = [participant('a', 1, 'An'), participant('b', 2, 'Bình')]
function safetyLedger(aPaid = 0, bPaid = 0, rate = 100000, closed = false) {
  return {
    ...emptyFinance, maleCount: 2, maleFeePerPerson: 60000, courtHourlyRate: rate, closed,
    participantPayments: safetyRoster.map((person, index) => ({
      sessionParticipantId: person.sessionParticipantId, participantCode: person.participantCode,
      displayName: person.displayName, amountOwed: 60000, amountPaid: index === 0 ? aPaid : bPaid,
      status: (index === 0 ? aPaid : bPaid) === 60000 ? 'PAID' : 'UNPAID',
    })),
    totalOwed: 120000, totalPaid: aPaid + bPaid, outstandingAmount: 120000 - aPaid - bPaid,
  }
}
function financeResponse(value: unknown) { return new Response(JSON.stringify(value), { status: 200 }) }

it('E01 guards dirty close, preserves local edits on continue, and only discards explicitly', async () => {
  const user = userEvent.setup()
  const fetch = vi.fn().mockImplementation(() => Promise.resolve(financeResponse(safetyLedger())))
  vi.stubGlobal('fetch', fetch)
  const panel = renderPanel(safetyRoster)
  await screen.findByLabelText('Đã thu Bình')
  await user.clear(screen.getByLabelText('Đã thu Bình'))
  await user.type(screen.getByLabelText('Đã thu Bình'), '30000')
  await user.click(screen.getByRole('button', { name: 'Đóng' }))
  expect(panel.onClose).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Tiếp tục chỉnh sửa' }))
  expect(screen.getByLabelText('Đã thu Bình')).toHaveValue(30000)
  await user.click(screen.getByRole('button', { name: 'Đóng' }))
  await user.click(screen.getByRole('button', { name: 'Bỏ thay đổi và đóng' }))
  expect(panel.onClose).toHaveBeenCalledTimes(1)
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('E01 saves before closing, and does not close on a failed write', async () => {
  const user = userEvent.setup()
  const fetch = vi.fn()
    .mockResolvedValueOnce(financeResponse(safetyLedger()))
    .mockResolvedValueOnce(financeResponse(safetyLedger()))
    .mockRejectedValueOnce(new TypeError('lost response'))
    .mockResolvedValueOnce(financeResponse(safetyLedger()))
    .mockResolvedValueOnce(financeResponse(safetyLedger()))
    .mockResolvedValueOnce(financeResponse(safetyLedger(0, 30000)))
  vi.stubGlobal('fetch', fetch)
  const panel = renderPanel(safetyRoster)
  await screen.findByLabelText('Đã thu Bình')
  await user.clear(screen.getByLabelText('Đã thu Bình'))
  await user.type(screen.getByLabelText('Đã thu Bình'), '30000')
  await user.click(screen.getByRole('button', { name: 'Đóng' }))
  await user.click(screen.getByRole('button', { name: 'Lưu rồi đóng' }))
  await screen.findByRole('button', { name: 'Đối chiếu với máy chủ' })
  expect(panel.onClose).not.toHaveBeenCalled()
  expect(screen.getByLabelText('Đã thu Bình')).toHaveValue(30000)
  expect(screen.getByRole('button', { name: 'Lưu rồi đóng' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Đối chiếu với máy chủ' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Lưu rồi đóng' })).toBeEnabled())
  await user.click(screen.getByRole('button', { name: 'Lưu rồi đóng' }))
  await waitFor(() => expect(panel.onClose).toHaveBeenCalledTimes(1))
  expect(fetch.mock.calls.map(call => call[1].method)).toEqual(['GET', 'GET', 'PUT', 'GET', 'GET', 'PUT'])
})

it('E02 merges new UUID and remote receipt while preserving an independent local payment draft', async () => {
  const user = userEvent.setup()
  const changed = safetyLedger(0, 60000)
  const fetch = vi.fn().mockResolvedValueOnce(financeResponse(safetyLedger()))
    .mockResolvedValueOnce(financeResponse(changed))
    .mockImplementationOnce(() => Promise.resolve(financeResponse({ ...changed, participantPayments: [
      { ...changed.participantPayments[0], amountPaid: 20000 }, changed.participantPayments[1],
      { sessionParticipantId: 'c', participantCode: 3, displayName: 'An', amountOwed: 0, amountPaid: 0, status: 'NOT_DUE' },
    ] })))
  vi.stubGlobal('fetch', fetch)
  const panel = renderPanel(safetyRoster)
  await screen.findByLabelText('Đã thu An')
  await user.clear(screen.getByLabelText('Đã thu An'))
  await user.type(screen.getByLabelText('Đã thu An'), '20000')
  panel.rerenderRoster([safetyRoster[0], { ...safetyRoster[1], status: 'LEFT' }, participant('c', 3, 'An')])
  await act(async () => { panel.client.setQueryData(['sessionFinance', 'session-1'], changed) })
  await screen.findByText('#3 An')
  expect(screen.getAllByLabelText('Đã thu An').map(input => (input as HTMLInputElement).value)).toEqual(['20000', '0'])
  await waitFor(() => expect(screen.getByLabelText('Đã thu Bình')).toHaveValue(60000))
  await user.click(screen.getByRole('button', { name: 'Lưu tài chính' }))
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3))
  expect(JSON.parse(fetch.mock.calls[2][1].body).participantPayments).toEqual([
    { sessionParticipantId: 'a', amountOwed: 60000, amountPaid: 20000 },
    { sessionParticipantId: 'b', amountOwed: 60000, amountPaid: 60000 },
    { sessionParticipantId: 'c', amountOwed: 0, amountPaid: 0 },
  ])
})

it('E02 same-field remote conflict preserves draft and prevents any finance write', async () => {
  const user = userEvent.setup()
  const fetch = vi.fn().mockResolvedValueOnce(financeResponse(safetyLedger()))
  vi.stubGlobal('fetch', fetch)
  const panel = renderPanel(safetyRoster)
  await screen.findByLabelText('Đã thu Bình')
  await user.clear(screen.getByLabelText('Đã thu Bình'))
  await user.type(screen.getByLabelText('Đã thu Bình'), '30000')
  await act(async () => { panel.client.setQueryData(['sessionFinance', 'session-1'], safetyLedger(0, 60000)) })
  await screen.findByText(/Dữ liệu tài chính có xung đột/)
  expect(screen.getByLabelText('Đã thu Bình')).toHaveValue(30000)
  expect(screen.getByRole('button', { name: 'Lưu tài chính' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Chốt sổ' })).toBeDisabled()
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('E03 Thu đủ never sends unrelated dirty court or payment edits', async () => {
  const user = userEvent.setup()
  const fetch = vi.fn().mockResolvedValueOnce(financeResponse(safetyLedger()))
  vi.stubGlobal('fetch', fetch)
  renderPanel(safetyRoster)
  await screen.findByLabelText('Đã thu Bình')
  await user.clear(screen.getByLabelText('Giá / giờ / sân'))
  await user.type(screen.getByLabelText('Giá / giờ / sân'), '150000')
  await user.clear(screen.getByLabelText('Đã thu Bình'))
  await user.type(screen.getByLabelText('Đã thu Bình'), '30000')
  const a = screen.getByText('#1 An').closest('.finance-payment-row') as HTMLElement
  const collect = within(a).getByRole('button', { name: 'Đã thu' })
  expect(collect).toBeDisabled()
  await user.click(collect)
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('E03 preflight observes unseen server receipt and stops stale PUT', async () => {
  const user = userEvent.setup()
  const fetch = vi.fn().mockResolvedValueOnce(financeResponse(safetyLedger()))
    .mockResolvedValueOnce(financeResponse(safetyLedger(0, 60000)))
  vi.stubGlobal('fetch', fetch)
  renderPanel(safetyRoster)
  await screen.findByLabelText('Đã thu An')
  await user.clear(screen.getByLabelText('Đã thu An'))
  await user.type(screen.getByLabelText('Đã thu An'), '20000')
  await user.click(screen.getByRole('button', { name: 'Lưu tài chính' }))
  await waitFor(() => expect(screen.getByLabelText('Đã thu Bình')).toHaveValue(60000))
  expect(screen.getByLabelText('Đã thu An')).toHaveValue(20000)
  expect(fetch.mock.calls.map(call => call[1].method)).toEqual(['GET', 'GET'])
})

it('E03 lost PUT response blocks replay until authoritative GET and adopts recorded receipt', async () => {
  const user = userEvent.setup()
  const fetch = vi.fn().mockResolvedValueOnce(financeResponse(safetyLedger()))
    .mockResolvedValueOnce(financeResponse(safetyLedger()))
    .mockRejectedValueOnce(new TypeError('lost PUT response'))
    .mockRejectedValueOnce(new TypeError('GET offline'))
    .mockResolvedValueOnce(financeResponse(safetyLedger(60000)))
  vi.stubGlobal('fetch', fetch)
  renderPanel(safetyRoster)
  await screen.findByLabelText('Đã thu An')
  const a = screen.getByText('#1 An').closest('.finance-payment-row') as HTMLElement
  await user.dblClick(within(a).getByRole('button', { name: 'Đã thu' }))
  const reconcile = await screen.findByRole('button', { name: 'Đối chiếu với máy chủ' })
  expect(screen.getByRole('button', { name: 'Lưu tài chính' })).toBeDisabled()
  await user.click(reconcile)
  await waitFor(() => expect(reconcile).toBeEnabled())
  expect(screen.getByRole('button', { name: 'Lưu tài chính' })).toBeDisabled()
  await user.click(reconcile)
  await waitFor(() => expect(screen.getByLabelText('Đã thu An')).toHaveValue(60000))
  expect(fetch.mock.calls.map(call => call[1].method)).toEqual(['GET', 'GET', 'PUT', 'GET', 'GET'])
})

it('E03 lost close response reconciles already closed ledger without duplicate PUT or POST', async () => {
  const user = userEvent.setup()
  const before = safetyLedger(60000, 60000)
  const saved = safetyLedger(60000, 60000, 150000)
  const fetch = vi.fn().mockResolvedValueOnce(financeResponse(before))
    .mockResolvedValueOnce(financeResponse(before))
    .mockResolvedValueOnce(financeResponse(saved))
    .mockRejectedValueOnce(new TypeError('lost POST response'))
    .mockResolvedValueOnce(financeResponse({ ...saved, closed: true }))
  vi.stubGlobal('fetch', fetch)
  renderPanel(safetyRoster)
  await screen.findByLabelText('Đã thu An')
  await user.clear(screen.getByLabelText('Giá / giờ / sân'))
  await user.type(screen.getByLabelText('Giá / giờ / sân'), '150000')
  await user.click(screen.getByRole('button', { name: 'Chốt sổ' }))
  const reconcile = await screen.findByRole('button', { name: 'Đối chiếu với máy chủ' })
  expect(screen.getByRole('button', { name: 'Chốt sổ' })).toBeDisabled()
  await user.click(reconcile)
  await screen.findByText('Sổ tài chính đã chốt. Dữ liệu hiện ở chế độ chỉ đọc.')
  expect(fetch.mock.calls.map(call => call[1].method)).toEqual(['GET', 'GET', 'PUT', 'POST', 'GET'])
  expect(screen.getByRole('button', { name: 'Chốt sổ' })).toBeDisabled()
})

it('E03 after confirmed save and failed close, reconciled open ledger retries POST only', async () => {
  const user = userEvent.setup()
  const before = safetyLedger(60000, 60000)
  const saved = safetyLedger(60000, 60000, 150000)
  const fetch = vi.fn().mockResolvedValueOnce(financeResponse(before))
    .mockResolvedValueOnce(financeResponse(before))
    .mockResolvedValueOnce(financeResponse(saved))
    .mockRejectedValueOnce(new TypeError('close failed'))
    .mockResolvedValueOnce(financeResponse(saved))
    .mockResolvedValueOnce(financeResponse(saved))
    .mockResolvedValueOnce(financeResponse({ ...saved, closed: true }))
  vi.stubGlobal('fetch', fetch)
  renderPanel(safetyRoster)
  await screen.findByLabelText('Đã thu An')
  await user.clear(screen.getByLabelText('Giá / giờ / sân'))
  await user.type(screen.getByLabelText('Giá / giờ / sân'), '150000')
  await user.click(screen.getByRole('button', { name: 'Chốt sổ' }))
  await user.click(await screen.findByRole('button', { name: 'Đối chiếu với máy chủ' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Chốt sổ' })).toBeEnabled())
  await user.click(screen.getByRole('button', { name: 'Chốt sổ' }))
  await screen.findByText('Sổ tài chính đã chốt. Dữ liệu hiện ở chế độ chỉ đọc.')
  expect(fetch.mock.calls.map(call => call[1].method)).toEqual(['GET', 'GET', 'PUT', 'POST', 'GET', 'GET', 'POST'])
})

it('E02 never silently drops a formerly recorded receipt when remote ledger loses a UUID', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(financeResponse(safetyLedger(0, 60000)))
  vi.stubGlobal('fetch', fetch)
  const panel = renderPanel(safetyRoster)
  await screen.findByLabelText('Đã thu Bình')
  panel.rerenderRoster([safetyRoster[0]])
  await act(async () => {
    const latest = safetyLedger()
    panel.client.setQueryData(['sessionFinance', 'session-1'], {
      ...latest, participantPayments: [latest.participantPayments[0]],
    })
  })
  await screen.findByText(/Dữ liệu tài chính có xung đột/)
  expect(screen.getByLabelText('Đã thu Bình')).toHaveValue(60000)
  expect(screen.getByRole('button', { name: 'Lưu tài chính' })).toBeDisabled()
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('E02 external reduction of a saved receipt blocks writes even when the draft was clean', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(financeResponse(safetyLedger(0, 60000)))
  vi.stubGlobal('fetch', fetch)
  const panel = renderPanel(safetyRoster)
  await screen.findByLabelText('Đã thu Bình')
  await act(async () => { panel.client.setQueryData(['sessionFinance', 'session-1'], safetyLedger(0, 30000)) })
  await screen.findByText(/Khoản đã thu trên máy chủ giảm/)
  expect(screen.getByLabelText('Đã thu Bình')).toHaveValue(60000)
  expect(screen.getByRole('button', { name: 'Lưu tài chính' })).toBeDisabled()
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('E03 a lost Save response reconciled as committed does not replay PUT on Save and close', async () => {
  const user = userEvent.setup()
  const saved = safetyLedger(0, 30000)
  const fetch = vi.fn().mockResolvedValueOnce(financeResponse(safetyLedger()))
    .mockResolvedValueOnce(financeResponse(safetyLedger()))
    .mockRejectedValueOnce(new TypeError('lost PUT response'))
    .mockResolvedValueOnce(financeResponse(saved))
    .mockResolvedValueOnce(financeResponse(saved))
  vi.stubGlobal('fetch', fetch)
  const panel = renderPanel(safetyRoster)
  await screen.findByLabelText('Đã thu Bình')
  await user.clear(screen.getByLabelText('Đã thu Bình'))
  await user.type(screen.getByLabelText('Đã thu Bình'), '30000')
  await user.click(screen.getByRole('button', { name: 'Đóng' }))
  await user.click(screen.getByRole('button', { name: 'Lưu rồi đóng' }))
  await user.click(await screen.findByRole('button', { name: 'Đối chiếu với máy chủ' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Lưu rồi đóng' })).toBeEnabled())
  await user.click(screen.getByRole('button', { name: 'Lưu rồi đóng' }))
  await waitFor(() => expect(panel.onClose).toHaveBeenCalledTimes(1))
  expect(fetch.mock.calls.map(call => call[1].method)).toEqual(['GET', 'GET', 'PUT', 'GET', 'GET'])
})

it('UX01 one row holds fee, receipt and explicit collection; fee change alone never collects', async () => {
  const user = userEvent.setup()
  const fetch = vi.fn().mockResolvedValueOnce(financeResponse(safetyLedger()))
  vi.stubGlobal('fetch', fetch)
  renderPanel(safetyRoster)
  await screen.findByLabelText('Đã thu Bình')
  const list = screen.getByRole('region', { name: 'Danh sách đối soát người chơi' })
  const row = within(list).getByText('#1 An').closest('.finance-payment-row') as HTMLElement
  expect(within(row).getByLabelText('Mức phí An')).toBeEnabled()
  const fee = within(row).getByLabelText('Phải thu An')
  const paid = within(row).getByLabelText('Đã thu An')
  const collect = within(row).getByRole('button', { name: 'Đã thu' })
  expect(collect).toBeEnabled()
  expect(fee).toHaveAttribute('inputmode', 'numeric')
  expect(paid).toHaveAttribute('inputmode', 'numeric')
  await user.clear(fee)
  await user.type(fee, '70000')
  expect(fee).toHaveValue(70000)
  expect(paid).toHaveValue(0)
  expect(collect).toBeDisabled()
  await user.click(collect)
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(screen.getByLabelText('Tổng đối soát')).toHaveTextContent(/Phải thu:.*130\.000/)
  expect(screen.getByLabelText('Tổng đối soát')).toHaveTextContent(/Đã thu:.*0/)
})

it('UX01 manual fee and partial receipt preserve duplicate-name UUIDs in explicit PUT', async () => {
  const user = userEvent.setup()
  const duplicate = [safetyRoster[0], participant('b', 2, 'An')]
  const ledger = safetyLedger(20000, 0)
  const initial = { ...ledger, participantPayments: ledger.participantPayments.map(p => ({ ...p, displayName: 'An' })) }
  const committed = { ...initial, totalOwed: 135000, totalPaid: 45000, outstandingAmount: 90000,
    participantPayments: initial.participantPayments.map(p => p.sessionParticipantId === 'a'
      ? { ...p, amountOwed: 75000, amountPaid: 20000, status: 'PARTIAL' }
      : { ...p, amountPaid: 25000, status: 'PARTIAL' }) }
  const fetch = vi.fn().mockResolvedValueOnce(financeResponse(initial))
    .mockResolvedValueOnce(financeResponse(initial)).mockResolvedValueOnce(financeResponse(committed))
  vi.stubGlobal('fetch', fetch)
  renderPanel(duplicate)
  const list = await screen.findByRole('region', { name: 'Danh sách đối soát người chơi' })
  await within(list).findByText('#2 An')
  const a = within(list).getByText('#1 An').closest('.finance-payment-row') as HTMLElement
  const b = within(list).getByText('#2 An').closest('.finance-payment-row') as HTMLElement
  const fee = within(a).getByLabelText('Phải thu An')
  await user.clear(fee)
  await user.type(fee, '75000')
  expect(within(a).getByLabelText('Đã thu An')).toHaveValue(20000)
  expect(within(b).getByLabelText('Phải thu An')).toHaveValue(60000)
  const paid = within(b).getByLabelText('Đã thu An')
  await user.clear(paid)
  await user.type(paid, '25000')
  expect(within(b).getByText('Thu một phần')).toBeVisible()
  expect(within(a).getByRole('button', { name: 'Đã thu' })).toBeDisabled()
  expect(fetch).toHaveBeenCalledTimes(1)
  await user.click(screen.getByRole('button', { name: 'Lưu tài chính' }))
  await screen.findByText('Đã lưu tài chính buổi chơi.')
  expect(fetch.mock.calls.map(call => call[1].method)).toEqual(['GET', 'GET', 'PUT'])
  expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({
    maleCount: 2, maleFeePerPerson: 60000, femaleCount: 0, femaleFeePerPerson: 0,
    courtCount: 0, courtHours: 0, courtHourlyRate: 100000, shuttleItems: [],
    participantPayments: [
      { sessionParticipantId: 'a', amountOwed: 75000, amountPaid: 20000 },
      { sessionParticipantId: 'b', amountOwed: 60000, amountPaid: 25000 },
    ],
  })
  expect(within(a).getByLabelText('Đã thu An')).toHaveValue(20000)
  expect(within(b).getByLabelText('Đã thu An')).toHaveValue(25000)
})

it('UX01 reducing individual fee below recorded receipt blocks writes without erasing receipt', async () => {
  const user = userEvent.setup()
  const fetch = vi.fn().mockResolvedValueOnce(financeResponse(safetyLedger(30000, 0)))
  vi.stubGlobal('fetch', fetch)
  renderPanel(safetyRoster)
  const fee = await screen.findByLabelText('Phải thu An')
  await user.clear(fee)
  await user.type(fee, '20000')
  expect(screen.getByLabelText('Đã thu An')).toHaveValue(30000)
  expect(screen.getByText('Đã thu vượt mức phí')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Lưu tài chính' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Chốt sổ' })).toBeDisabled()
  const b = screen.getByText('#2 Bình').closest('.finance-payment-row') as HTMLElement
  expect(within(b).getByRole('button', { name: 'Đã thu' })).toBeDisabled()
  expect(fetch).toHaveBeenCalledTimes(1)
})
