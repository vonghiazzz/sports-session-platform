import type { SessionReport } from './sessionReportModel'

function csvCell(value: string | number | boolean | null): string {
  const raw = value === null ? '' : String(value)
  return /[",\n\r]/.test(raw)
    ? '"' + raw.replaceAll('"', '""') + '"'
    : raw
}

function row(...values: readonly (string | number | boolean | null)[]): string {
  return values.map(csvCell).join(',')
}

export function buildSessionReportCsv(report: SessionReport): string {
  const lines = [
    row('SPORTS SESSION REPORT'),
    row('session_id', report.sessionId),
    row('title', report.title),
    row('venue', report.venueName),
    row('status', report.status),
    row('planned_start_at', report.plannedStartAt),
    row('started_at', report.startedAt),
    row('completed_at', report.completedAt),
    row(),
    row('SUMMARY'),
    row('participants', report.participantCount),
    row('checked_in', report.checkedInCount),
    row('not_checked_in', report.notCheckedInCount),
    row('left', report.leftCount),
    row('completed_matches', report.completedMatchCount),
    row('cancelled_matches', report.cancelledMatchCount),
    row('playing_matches', report.playingMatchCount),
    row('fairness_score', report.fairness.fairnessScore),
    row('workload_balance_score', report.fairness.workloadBalanceScore),
    row('diversity_score', report.fairness.diversityScore),
    row(),
    row('ATTENDANCE'),
    row('participant_code', 'display_name', 'checked_in', 'status', 'completed_matches'),
    ...report.attendance.map((item) =>
      row(
        item.participantCode,
        item.displayName,
        item.checkedIn,
        item.status,
        item.completedMatches,
      ),
    ),
    row(),
    row('MATCH_RESULTS'),
    row(
      'match_id',
      'completed_at',
      'team_a',
      'team_b',
      'winner_team',
      'team_a_score',
      'team_b_score',
    ),
    ...report.matchResults.map((match) =>
      row(
        match.matchId,
        match.completedAt,
        match.teamA.join(' | '),
        match.teamB.join(' | '),
        match.winnerTeam,
        match.teamAScore,
        match.teamBScore,
      ),
    ),
    row(),
    row('RATING_CHANGES'),
    row(
      'participant_code',
      'display_name',
      'rated_matches',
      'before_rating',
      'after_rating',
      'delta',
    ),
    ...report.ratingChanges.map((item) =>
      row(
        item.participantCode,
        item.displayName,
        item.ratedMatchCount,
        item.beforeRating,
        item.afterRating,
        item.delta,
      ),
    ),
    row(),
    row('FAIR_PLAY'),
    row(
      'participant_code',
      'display_name',
      'matches_played',
      'estimated_minutes_played',
      'estimated_total_waiting_minutes',
      'unique_teammates',
      'unique_opponents',
      'repeated_teammates',
      'repeated_opponents',
    ),
    ...report.fairness.players.map((item) =>
      row(
        item.participantCode,
        item.displayName,
        item.matchesPlayed,
        item.estimatedMinutesPlayed,
        item.estimatedTotalWaitingMinutes,
        item.uniqueTeammates,
        item.uniqueOpponents,
        item.repeatedTeammateCount,
        item.repeatedOpponentCount,
      ),
    ),
  ]

  if (report.finance !== null) {
    lines.push(
      row(),
      row('FINANCE'),
      row('participant_revenue_vnd', report.finance.participantRevenue),
      row('court_cost_vnd', report.finance.courtCost),
      row('shuttle_cost_vnd', report.finance.shuttleCost),
      row('total_expense_vnd', report.finance.totalExpense),
      row('net_amount_vnd', report.finance.netAmount),
      row('total_owed_vnd', report.finance.totalOwed ?? null),
      row('total_paid_vnd', report.finance.totalPaid ?? null),
      row('outstanding_amount_vnd', report.finance.outstandingAmount ?? null),
      row('closed', report.finance.closed ?? false),
      row(),
      row('SHUTTLE_USAGE'),
      row(
        'name',
        'quantity',
        'unit_price_vnd',
        'used_pieces',
        'pieces_per_tube',
        'opening_pieces',
        'closing_pieces',
        'total_cost_vnd',
      ),
      ...report.finance.shuttleItems.map((item) =>
        row(
          item.name,
          item.quantity,
          item.unitPrice,
          item.usedPieces,
          item.piecesPerTube,
          item.openingPieces ?? null,
          item.closingPieces ?? null,
          item.totalCost,
        ),
      ),
    )
  } else {
    lines.push(row(), row('FINANCE'), row('status', 'UNAVAILABLE'))
  }

  return '\uFEFF' + lines.join('\r\n') + '\r\n'
}
