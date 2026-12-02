import { expect, it } from 'vitest'
import { buildSessionFinanceCsv } from './sessionFinanceExport'

it('exports settlement summary, shuttle detail and payment detail as Excel-friendly CSV', () => {
  const csv = buildSessionFinanceCsv(
    {
      sessionId: 'session-1',
      closed: true,
      completedMatchCount: 3,
      participantCount: 2,
      participantRevenue: 200000,
      courtCost: 50000,
      shuttleCost: 180000,
      totalExpense: 230000,
      netAmount: -30000,
      shuttleCostPerCompletedMatch: 60000,
      shuttleCostPerParticipant: 90000,
      totalOwed: 200000,
      totalPaid: 180000,
      outstandingAmount: 20000,
    },
    [
      {
        name: 'Yonex, "AS-30"',
        pricingMode: 'PIECE',
        quantity: 0,
        unitPrice: 270000,
        usedPieces: 8,
        piecesPerTube: 12,
        inventoryTracked: true,
        openingPieces: 20,
        closingPieces: 12,
        totalCost: 180000,
      },
    ],
    [
      {
        participantCode: 1,
        displayName: 'An',
        amountOwed: 100000,
        amountPaid: 80000,
        status: 'Còn thiếu',
      },
    ],
  )

  expect(csv.startsWith('\uFEFFSPORTS SESSION FINANCE\r\n')).toBe(true)
  expect(csv).toContain('completed_matches,3')
  expect(csv).toContain('shuttle_cost_per_completed_match,60000')
  expect(csv).toContain('shuttle_cost_per_participant,90000')
  expect(csv).toContain('""AS-30""')
  expect(csv).toContain('1,An,100000,80000,Còn thiếu')
})

it('leaves per-unit analytics blank when no denominator exists', () => {
  const csv = buildSessionFinanceCsv(
    {
      sessionId: 'session-2',
      closed: false,
      completedMatchCount: 0,
      participantCount: 0,
      participantRevenue: 0,
      courtCost: 0,
      shuttleCost: 0,
      totalExpense: 0,
      netAmount: 0,
      shuttleCostPerCompletedMatch: null,
      shuttleCostPerParticipant: null,
      totalOwed: 0,
      totalPaid: 0,
      outstandingAmount: 0,
    },
    [],
    [],
  )

  expect(csv).toContain('shuttle_cost_per_completed_match,\r\n')
  expect(csv).toContain('shuttle_cost_per_participant,\r\n')
})
