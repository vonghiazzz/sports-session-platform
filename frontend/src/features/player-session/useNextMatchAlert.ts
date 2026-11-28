import { startTransition, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { PlayerQueuedMatch } from './playerSessionModel'

function recordFirstAlert(key: string): boolean {
  try {
    const storage = window.localStorage
    if (storage.getItem(key) !== null) return false
    storage.setItem(key, '1')
  } catch {
    // The view still deduplicates when storage is unavailable.
  }
  return true
}

function subscribeToNetwork(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

function isOnline() {
  return navigator.onLine !== false
}

export function useNextMatchAlert(
  sessionId: string | undefined,
  participantId: string,
  queuedMatch: PlayerQueuedMatch | null,
  updatedAt: number | undefined,
): boolean {
  const planId = queuedMatch?.planId
  const position = queuedMatch?.position
  const courtName = queuedMatch?.courtName
  const key = sessionId && planId
    ? JSON.stringify(['sports', 'NEXT_MATCH', sessionId, participantId, planId])
    : null
  const online = useSyncExternalStore(subscribeToNetwork, isOnline)
  const previous = useRef<{ key: string; position: number } | null>(null)
  const lastSnapshotAt = useRef<number | undefined>(undefined)
  const announced = useRef(new Set<string>())
  const [alerted, setAlerted] = useState<{ key: string; courtName: string } | null>(null)
  const showAlert = online && alerted !== null
    && alerted.key === key && alerted.courtName === courtName && position === 1
  if (alerted !== null && !showAlert) {
    setAlerted(null)
  }

  useEffect(() => {
    if (!online || key === null || position === undefined) {
      previous.current = null
      return
    }
    // A reconnect can render cached rows before the queue request succeeds.
    if (updatedAt !== undefined && lastSnapshotAt.current === updatedAt) return
    lastSnapshotAt.current = updatedAt
    const before = previous.current
    previous.current = { key, position }
    if (
      courtName === undefined || position !== 1 || before?.key !== key || before.position === 1
      || document.visibilityState !== 'visible' || announced.current.has(key)
    ) return

    announced.current.add(key)
    if (recordFirstAlert(key)) {
      startTransition(() => setAlerted({ key, courtName }))
    }
  }, [key, position, courtName, online, updatedAt])

  return showAlert
}
