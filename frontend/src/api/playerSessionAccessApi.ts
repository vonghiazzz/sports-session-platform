import type { PlayerPushSubscriptionRequest, PlayerSessionAccessResponse, PlayerSessionSnapshotResponse, SetPlayerPhoneNumberRequest, TurnCallResponse } from './contracts'
import { getJson, postJson, postJsonWithoutResponse, putJsonWithBody } from './http'

function segment(value: string): string {
  return encodeURIComponent(value)
}

export function getPlayerTurnCalls(
  token: string,
  signal?: AbortSignal,
): Promise<readonly TurnCallResponse[]> {
  return getJson(
    `/api/player-session-access/${segment(token)}/turn-calls`,
    signal,
  )
}

export function acknowledgeTurnCall(
  token: string,
  turnCallId: string,
): Promise<TurnCallResponse> {
  return postJson(
    `/api/player-session-access/${segment(token)}/turn-calls/${segment(turnCallId)}/ack`,
  )
}

export function arriveTurnCall(
  token: string,
  turnCallId: string,
): Promise<TurnCallResponse> {
  return postJson(
    `/api/player-session-access/${segment(token)}/turn-calls/${segment(turnCallId)}/arrive`,
  )
}

export function resolvePlayerSessionAccess(
  token: string,
  signal?: AbortSignal,
): Promise<PlayerSessionAccessResponse> {
  return getJson(`/api/player-session-access/${segment(token)}`, signal)
}

export function getPlayerSessionSnapshot(
  token: string,
  signal?: AbortSignal,
): Promise<PlayerSessionSnapshotResponse> {
  return getJson(
    `/api/player-session-access/${segment(token)}/snapshot`,
    signal,
  )
}

export function setPlayerPhoneNumber(
  token: string,
  phoneNumber: string,
): Promise<PlayerSessionAccessResponse> {
  const request: SetPlayerPhoneNumberRequest = { phoneNumber }
  return putJsonWithBody(
    `/api/player-session-access/${segment(token)}/phone-number`,
    request,
  )
}

export function savePlayerPushSubscription(
  token: string,
  subscription: PlayerPushSubscriptionRequest,
): Promise<void> {
  return postJsonWithoutResponse(
    `/api/player-session-access/${segment(token)}/push-subscriptions`,
    subscription,
  )
}
