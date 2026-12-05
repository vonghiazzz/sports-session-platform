import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { courtVisibilityKey, useCourtVisibility } from './useCourtVisibility'

const keyA = courtVisibilityKey('cv-a')
const keyB = courtVisibilityKey('cv-b')
const ids = ['1', '2', '3', '4']
afterEach(() => {
  vi.restoreAllMocks()
  localStorage.removeItem(keyA)
  localStorage.removeItem(keyB)
})

describe('court visibility preferences', () => {
  it('defaults visible, preserves choices on remount, and separates sessions', () => {
    const first = renderHook(() => useCourtVisibility('cv-a', ids, true))
    expect(first.result.current.hiddenIds).toEqual([])
    act(() => { first.result.current.setShown('3', false); first.result.current.setShown('4', false) })
    expect(first.result.current.hiddenIds).toEqual(['3', '4'])
    first.unmount()
    const second = renderHook(() => useCourtVisibility('cv-b', ids, true))
    expect(second.result.current.hiddenIds).toEqual([])
    act(() => second.result.current.setShown('1', false))
    second.unmount()
    const restored = renderHook(() => useCourtVisibility('cv-a', ids, true))
    expect(restored.result.current.hiddenIds).toEqual(['3', '4'])
    act(() => restored.result.current.showAll())
    expect(restored.result.current.hiddenIds).toEqual([])
    expect(JSON.parse(localStorage.getItem(keyB)!).hiddenCourtIds).toEqual(['1'])
  })

  it('deduplicates IDs, keeps new IDs visible and only prunes confirmed removals', () => {
    localStorage.setItem(keyA, JSON.stringify({ version: 1, hiddenCourtIds: ['2', '2', '3'] }))
    const hook = renderHook(({ courts, confirmed }) => useCourtVisibility('cv-a', courts, confirmed),
      { initialProps: { courts: ids, confirmed: true } })
    expect(hook.result.current.hiddenIds).toEqual(['2', '3'])
    hook.rerender({ courts: [], confirmed: false })
    expect(hook.result.current.hiddenIds).toEqual(['2', '3'])
    hook.rerender({ courts: ['1', '3', '5'], confirmed: true })
    expect(hook.result.current.hiddenIds).toEqual(['3'])
    expect(JSON.parse(localStorage.getItem(keyA)!).hiddenCourtIds).toEqual(['3'])
  })

  it.each(['not-json', '{"version":2,"hiddenCourtIds":["1"]}', '{"version":1,"hiddenCourtIds":[null]}'])(
    'defaults visible for malformed or unsupported storage %s', raw => {
      localStorage.setItem(keyA, raw)
      const hook = renderHook(() => useCourtVisibility('cv-a', ids, true))
      expect(hook.result.current.hiddenIds).toEqual([])
    },
  )

  it('falls back to current in-memory preferences if storage access fails', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    const hook = renderHook(() => useCourtVisibility('cv-a', ids, true))
    expect(hook.result.current.storageFailed).toBe(true)
    act(() => hook.result.current.setShown('1', false))
    expect(hook.result.current.hiddenIds).toEqual(['1'])
    act(() => hook.result.current.showAll())
    expect(hook.result.current.hiddenIds).toEqual([])
  })
})
