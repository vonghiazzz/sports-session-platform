import type { PlayerPushSubscriptionRequest } from '../../api/contracts'

type Unavailable = 'unsupported' | 'denied' | 'unconfigured'
type BrowserStatus = Unavailable | 'idle' | 'error'
type PushResult = BrowserStatus | PushSubscription

const WORKER_READY_TIMEOUT_MS = 5_000
let enableInFlight: Promise<PushResult> | undefined

function decodePublicKey(value: string | undefined): Uint8Array<ArrayBuffer> | null {
  const encoded = value?.trim() ?? ''
  // An uncompressed P-256 point is 65 bytes and starts with 0x04.
  if (!/^[A-Za-z0-9_-]{87}=?$/.test(encoded)) return null

  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/').padEnd(88, '=')
  const key = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))
  return key.length === 65 && key[0] === 4 ? key : null
}

function getAvailability():
  | { status: Unavailable }
  | { status: 'idle'; key: Uint8Array<ArrayBuffer> } {
  if (
    !window.isSecureContext ||
    !navigator.serviceWorker ||
    typeof window.PushManager !== 'function' ||
    typeof window.Notification?.requestPermission !== 'function'
  ) {
    return { status: 'unsupported' }
  }

  if (window.Notification.permission === 'denied') return { status: 'denied' }

  const key = decodePublicKey(import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY)
  return key === null ? { status: 'unconfigured' } : { status: 'idle', key }
}

export function getPlayerPushStatus(): BrowserStatus {
  return getAvailability().status
}

async function waitForActiveWorker(): Promise<ServiceWorkerRegistration> {
  let timeoutId: number | undefined
  try {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) => {
        timeoutId = window.setTimeout(
          () => reject(new Error('Service worker not ready')),
          WORKER_READY_TIMEOUT_MS,
        )
      }),
    ])
  } finally {
    window.clearTimeout(timeoutId)
  }
}

function canReuse(subscription: PushSubscription, key: Uint8Array): boolean {
  if (subscription.expirationTime !== null && subscription.expirationTime <= Date.now()) {
    return false
  }

  const { applicationServerKey, userVisibleOnly } = subscription.options
  if (!userVisibleOnly || applicationServerKey === null) return false
  const existingKey = new Uint8Array(applicationServerKey)
  return existingKey.length === key.length && existingKey.every((byte, index) => byte === key[index])
}

async function enable(): Promise<PushResult> {
  try {
    const availability = getAvailability()
    if (availability.status !== 'idle') return availability.status

    const notifications = window.Notification
    // Invoke before awaiting anything so the browser sees the click's user activation.
    const permission = notifications.permission === 'default'
      ? await notifications.requestPermission()
      : notifications.permission
    if (permission === 'denied') return 'denied'
    if (permission !== 'granted') return 'idle'

    const { pushManager } = await waitForActiveWorker()
    const existing = await pushManager.getSubscription()
    if (existing !== null) {
      if (canReuse(existing, availability.key)) return existing
      await existing.unsubscribe()
    }

    return await pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: availability.key,
    })
  } catch {
    return 'error'
  }
}

export function enablePlayerPush(): Promise<PushResult> {
  enableInFlight ??= enable().finally(() => {
    enableInFlight = undefined
  })
  return enableInFlight
}

export function serializePlayerPushSubscription(
  subscription: PushSubscription,
): PlayerPushSubscriptionRequest {
  const { keys } = subscription.toJSON()
  if (!subscription.endpoint || !keys?.p256dh || !keys.auth) {
    throw new Error('Browser subscription data is incomplete')
  }
  return {
    endpoint: subscription.endpoint,
    keys: { p256dh: keys.p256dh, auth: keys.auth },
  }
}
