export interface FinanceExportSummary {
  readonly sessionId: string
  readonly closed: boolean
  readonly completedMatchCount: number
  readonly participantCount: number
  readonly participantRevenue: number
  readonly courtCost: number
  readonly shuttleCost: number
  readonly totalExpense: number
  readonly netAmount: number
  readonly shuttleCostPerCompletedMatch: number | null
  readonly shuttleCostPerParticipant: number | null
  readonly totalOwed: number
  readonly totalPaid: number
  readonly outstandingAmount: number
}

export interface FinanceExportShuttle {
  readonly name: string
  readonly pricingMode: 'TUBE' | 'PIECE'
  readonly quantity: number
  readonly unitPrice: number
  readonly usedPieces: number
  readonly piecesPerTube: number
  readonly inventoryTracked: boolean
  readonly openingPieces: number
  readonly closingPieces: number
  readonly totalCost: number
}

export interface FinanceExportPayment {
  readonly participantCode: number
  readonly displayName: string
  readonly amountOwed: number
  readonly amountPaid: number
  readonly status: string
}

function csvCell(value: string | number | boolean | null): string {
  const raw = value === null ? '' : String(value)
  return /[",\n\r]/.test(raw) ? '"' + raw.replaceAll('"', '""') + '"' : raw
}

function row(...values: readonly (string | number | boolean | null)[]): string {
  return values.map(csvCell).join(',')
}

export function buildSessionFinanceCsv(
  summary: FinanceExportSummary,
  shuttles: readonly FinanceExportShuttle[],
  payments: readonly FinanceExportPayment[],
): string {
  const lines = [
    row('SPORTS SESSION FINANCE'),
    row('session_id', summary.sessionId),
    row('finance_status', summary.closed ? 'CLOSED' : 'OPEN'),
    row('completed_matches', summary.completedMatchCount),
    row('participants', summary.participantCount),
    row(),
    row('SUMMARY'),
    row('metric', 'value_vnd'),
    row('participant_revenue', summary.participantRevenue),
    row('court_cost', summary.courtCost),
    row('shuttle_cost', summary.shuttleCost),
    row('total_expense', summary.totalExpense),
    row('net_amount', summary.netAmount),
    row('shuttle_cost_per_completed_match', summary.shuttleCostPerCompletedMatch),
    row('shuttle_cost_per_participant', summary.shuttleCostPerParticipant),
    row('total_owed', summary.totalOwed),
    row('total_paid', summary.totalPaid),
    row('outstanding_amount', summary.outstandingAmount),
    row(),
    row('SHUTTLES'),
    row(
      'name',
      'pricing_mode',
      'quantity',
      'unit_price_vnd',
      'used_pieces',
      'pieces_per_tube',
      'inventory_tracked',
      'opening_pieces',
      'closing_pieces',
      'total_cost_vnd',
    ),
    ...shuttles.map((item) =>
      row(
        item.name,
        item.pricingMode,
        item.quantity,
        item.unitPrice,
        item.usedPieces,
        item.piecesPerTube,
        item.inventoryTracked,
        item.inventoryTracked ? item.openingPieces : null,
        item.inventoryTracked ? item.closingPieces : null,
        item.totalCost,
      ),
    ),
    row(),
    row('PAYMENTS'),
    row(
      'participant_code',
      'display_name',
      'amount_owed_vnd',
      'amount_paid_vnd',
      'status',
    ),
    ...payments.map((item) =>
      row(
        item.participantCode,
        item.displayName,
        item.amountOwed,
        item.amountPaid,
        item.status,
      ),
    ),
  ]

  return '\uFEFF' + lines.join('\r\n') + '\r\n'
}
