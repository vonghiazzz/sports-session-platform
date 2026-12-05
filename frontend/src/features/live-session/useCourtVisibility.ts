import { useCallback, useEffect, useRef, useState } from 'react'

export const courtVisibilityKey = (sessionId: string) => `sports:host:court-visibility:v1:${sessionId}`

function load(key: string): { hiddenIds: string[]; storageFailed: boolean } {
  let raw: string | null
  try { raw = window.localStorage.getItem(key) }
  catch { return { hiddenIds: [], storageFailed: true } }
  try {
    const value = raw === null ? null : JSON.parse(raw)
    if (value?.version === 1 && Array.isArray(value.hiddenCourtIds) &&
      value.hiddenCourtIds.every((id: unknown) => typeof id === 'string' && id.length > 0)) {
      return { hiddenIds: [...new Set<string>(value.hiddenCourtIds)], storageFailed: false }
    }
  } catch { /* malformed preference: default visible */ }
  return { hiddenIds: [], storageFailed: false }
}

/** Caller mounts this hook in a component keyed by sessionId. */
export function useCourtVisibility(sessionId: string, courtIds: readonly string[], authoritative: boolean) {
  const key = courtVisibilityKey(sessionId)
  const [state, setState] = useState(() => load(key))
  const current = useRef(state.hiddenIds)
  const commit = useCallback((next: string[]) => {
    if (next.length === current.current.length && next.every((id, i) => id === current.current[i])) return
    current.current = next
    let storageFailed = false
    try { window.localStorage.setItem(key, JSON.stringify({ version: 1, hiddenCourtIds: next })) }
    catch { storageFailed = true }
    setState({ hiddenIds: next, storageFailed })
  }, [key])

  useEffect(() => {
    if (!authoritative) return
    const valid = new Set(courtIds)
    commit(current.current.filter(id => valid.has(id)))
  }, [authoritative, courtIds, commit])

  return {
    ...state,
    setShown(id: string, shown: boolean) {
      if (!courtIds.includes(id)) return
      const next = new Set(current.current)
      if (shown) next.delete(id)
      else next.add(id)
      commit([...next])
    },
    showAll() { commit([]) },
  }
}
