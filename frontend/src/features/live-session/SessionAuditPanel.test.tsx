import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { SessionAuditEventResponse } from '../../api/contracts'
import { SessionAuditPanel, safeAuditDiff } from './SessionAuditPanel'

const event: SessionAuditEventResponse = {
  id: 'audit-1',
  sessionId: 'session-1',
  action: 'PARTICIPANT_CHECKED_IN',
  entityType: 'SESSION_PARTICIPANTS',
  entityId: 'participant-1',
  actorType: 'HOST_RUNTIME',
  actorRef: null,
  beforeState: {
    status: 'REGISTERED',
    participant_code: 17,
    personal_access_token: 'never-render-this',
  },
  afterState: {
    status: 'WAITING',
    participant_code: 17,
    personal_access_token: 'still-never-render-this',
  },
  occurredAt: '2026-12-02T06:00:00Z',
}

afterEach(() => vi.unstubAllGlobals())

it('renders an allow-listed audit diff without exposing unknown sensitive fields', async () => {
  const fetchMock = vi.fn(async () =>
    new Response(JSON.stringify([event]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
  vi.stubGlobal('fetch', fetchMock)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  render(
    <QueryClientProvider client={client}>
      <SessionAuditPanel sessionId="session-1" onClose={vi.fn()} />
    </QueryClientProvider>,
  )

  await waitFor(() => expect(screen.getByText('Người chơi điểm danh')).toBeVisible())
  expect(screen.getByText('REGISTERED')).toBeVisible()
  expect(screen.getByText('WAITING')).toBeVisible()
  expect(screen.queryByText('never-render-this')).not.toBeInTheDocument()
  expect(screen.queryByText('still-never-render-this')).not.toBeInTheDocument()
  expect(screen.getByText('Người tổ chức / hệ thống phiên')).toBeVisible()
  client.clear()
})

it('safeAuditDiff ignores non-allow-listed keys', () => {
  const diffs = safeAuditDiff(event)
  expect(diffs).toEqual([
    {
      field: 'status',
      label: 'Trạng thái',
      before: 'REGISTERED',
      after: 'WAITING',
    },
  ])
})
