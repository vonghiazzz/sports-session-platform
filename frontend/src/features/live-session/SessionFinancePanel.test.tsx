import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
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
  render(
    <QueryClientProvider client={client}>
      <SessionFinancePanel
        sessionId="session-1"
        participants={participants}
        completedMatchCount={completedMatchCount}
        onClose={vi.fn()}
      />
    </QueryClientProvider>,
  )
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

  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  expect(fetch.mock.calls[1][0]).toBe('/api/sessions/session-1/finance')
  expect(fetch.mock.calls[1][1]).toMatchObject({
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

  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3))
  expect(fetch.mock.calls[1][0]).toBe('/api/sessions/session-1/finance')
  expect(fetch.mock.calls[1][1]).toMatchObject({ method: 'PUT' })
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({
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
  expect(fetch.mock.calls[2][0]).toBe('/api/sessions/session-1/finance/close')
  expect(fetch.mock.calls[2][1]).toMatchObject({ method: 'POST' })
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
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))

  expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({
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
    .mockResolvedValueOnce(new Response(JSON.stringify(settled), { status: 200 }))
  vi.stubGlobal('fetch', fetch)

  renderPanel(participants)

  await screen.findByText('#1 An')
  expect(screen.getByText('Thu một phần')).toBeVisible()
  expect(screen.getByLabelText('Đã thu An')).toHaveValue(20000)

  await user.click(screen.getByRole('button', { name: 'Thu đủ' }))

  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  expect(fetch.mock.calls[1][0]).toBe('/api/sessions/session-1/finance')
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({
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
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'Finance save failed' }), { status: 500 }),
    )
  vi.stubGlobal('fetch', fetch)

  renderPanel(participants)

  await screen.findByText('#1 An')
  await user.click(screen.getByRole('button', { name: 'Thu đủ' }))

  expect(await screen.findByRole('alert')).toBeVisible()
  expect(screen.getByLabelText('Đã thu An')).toHaveValue(20000)
  expect(screen.getByText('Thu một phần')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Thu đủ' })).toBeEnabled()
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
  const feeNav = within(screen.getByRole('navigation', { name: 'Phân trang mức phí' }))
  await user.click(feeNav.getByRole('button', { name: 'Sau' }))
  await user.selectOptions(screen.getByLabelText('Mức phí Test 11'), 'female')
  await user.click(nav.getByRole('button', { name: 'Sau' }))
  expect(screen.getAllByLabelText(/^Phải thu Test /)).toHaveLength(3)
  expect(nav.getByRole('button', { name: 'Sau' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Thu gọn Phải thu / đã thu' }))
  expect(screen.getByRole('button', { name: 'Mở rộng Phải thu / đã thu' })).toHaveAttribute('aria-expanded', 'false')
  expect(screen.getByRole('button', { name: 'Lưu tài chính' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Chốt sổ' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Mở rộng Phải thu / đã thu' }))
  expect(screen.getByRole('button', { name: 'Thu gọn Phải thu / đã thu' })).toHaveAttribute('aria-expanded', 'true')
  expect(nav.getByText('Trang 3 / 3')).toBeVisible()
  await user.click(nav.getByRole('button', { name: 'Trước' }))
  expect(screen.getByLabelText('Phải thu Test 11')).toHaveTextContent('60.000')
  await user.click(nav.getByRole('button', { name: 'Trước' }))
  expect(screen.getByLabelText('Phải thu Test 1')).toHaveTextContent('80.000')
  await user.click(screen.getByRole('button', { name: 'Lưu tài chính' }))
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  const request = JSON.parse(fetch.mock.calls[1][1].body)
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
  expect(nav.getByText('Trang 2 / 2')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Thu gọn Nam / Nữ' }))
  expect(screen.getByRole('button', { name: 'Mở rộng Nam / Nữ' })).toHaveAttribute('aria-expanded', 'false')
  await user.click(screen.getByRole('button', { name: 'Mở rộng Nam / Nữ' }))
  expect(screen.getByLabelText('Số người nam')).toBeDisabled()
})

it('uses selected fee rates, preserves paid amounts, and blocks invalid closeout without editable owed inputs', async () => {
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
  expect(screen.getByLabelText('Phải thu An')).toHaveTextContent('80.000')
  expect(screen.getByLabelText('Phải thu Bình')).toHaveTextContent('60.000')
  expect(screen.getByLabelText('Phải thu An').tagName).not.toBe('INPUT')
  await user.clear(screen.getByLabelText('Đã thu An'))
  await user.type(screen.getByLabelText('Đã thu An'), '80000')
  await user.clear(screen.getByLabelText('Giá / nam'))
  await user.type(screen.getByLabelText('Giá / nam'), '70000')
  expect(screen.getByLabelText('Phải thu An')).toHaveTextContent('70.000')
  expect(screen.getByLabelText('Đã thu An')).toHaveValue(80000)
  expect(screen.getByRole('button', { name: 'Lưu tài chính' })).toBeDisabled()
  expect(screen.getByText(/đã thu nhiều hơn mức phải thu/)).toBeVisible()
})
