import type { PlayerPushSubscriptionRequest, PlayerSessionAccessResponse } from './contracts'
import { getJson, postJsonWithoutResponse } from './http'

function segment(value: string): string {
  return encodeURIComponent(value)
}

export function resolvePlayerSessionAccess(
  token: string,
  signal?: AbortSignal,
): Promise<PlayerSessionAccessResponse> {
  return getJson(`/api/player-session-access/${segment(token)}`, signal)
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
