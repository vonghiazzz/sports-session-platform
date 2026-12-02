import type { SessionAuditEventResponse } from './contracts'
import { getJson } from './http'

function segment(value: string): string {
  return encodeURIComponent(value)
}

export function getSessionAuditEvents(
  sessionId: string,
  signal?: AbortSignal,
  limit = 100,
): Promise<readonly SessionAuditEventResponse[]> {
  return getJson(
    `/api/sessions/${segment(sessionId)}/audit-events?limit=${limit}`,
    signal,
  )
}
