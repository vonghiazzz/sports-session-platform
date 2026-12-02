import type {
  SaveSessionFinanceRequest,
  SessionFinanceResponse,
} from './contracts'
import { getJson, postJson, putJsonWithBody } from './http'

function segment(value: string): string {
  return encodeURIComponent(value)
}

export function getSessionFinance(
  sessionId: string,
  signal?: AbortSignal,
): Promise<SessionFinanceResponse> {
  return getJson(`/api/sessions/${segment(sessionId)}/finance`, signal)
}

export function saveSessionFinance(
  sessionId: string,
  request: SaveSessionFinanceRequest,
): Promise<SessionFinanceResponse> {
  return putJsonWithBody(
    `/api/sessions/${segment(sessionId)}/finance`,
    request,
  )
}

export function closeSessionFinance(
  sessionId: string,
): Promise<SessionFinanceResponse> {
  return postJson(`/api/sessions/${segment(sessionId)}/finance/close`)
}
