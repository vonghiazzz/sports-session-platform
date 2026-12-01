import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionFinancePanel } from './SessionFinancePanel'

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
  createdAt: null,
  updatedAt: null,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

it('calculates partial shuttle tube cost and saves host-entered finance data', async () => {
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

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  render(
    <QueryClientProvider client={client}>
      <SessionFinancePanel sessionId="session-1" onClose={vi.fn()} />
    </QueryClientProvider>,
  )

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
    }),
  })
})
