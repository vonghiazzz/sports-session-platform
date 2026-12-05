import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TurnCallResponse } from '../../api/contracts'
import { usePlayerTurnAlert } from './usePlayerTurnAlert'

const T = Date.parse('2026-12-05T00:00:00Z')
const call = (slot: number, offset = 0): TurnCallResponse => ({
  id: 'call-a', matchId: 'match-a', sessionParticipantId: 'participant-a',
  playerDisplayName: 'Synthetic', courtName: 'Sân 1', status: 'NOT_ACKNOWLEDGED',
  acknowledgedAt: null, arrivedAt: null, createdAt: new Date(T + offset).toISOString(),
  expiresAt: new Date(T + offset + 30_000).toISOString(), reminderCount: slot,
})

describe('authoritative foreground slots', () => {
  let now: number
  let visible: DocumentVisibilityState
  const start = vi.fn()
  const vibrate = vi.fn()
  const resume = vi.fn()
  const audio = {
    state: 'running', currentTime: 0, resume, close: vi.fn().mockResolvedValue(undefined),
    createOscillator: () => ({
      frequency: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
      connect: vi.fn(), start, stop: vi.fn(), disconnect: vi.fn(),
    }),
    createGain: () => ({
      gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
      connect: vi.fn(), disconnect: vi.fn(),
    }),
  }
  beforeEach(() => {
    vi.clearAllMocks()
    now = T; visible = 'visible'; audio.state = 'running'
    sessionStorage.removeItem('sports:turn-alert:v1:participant-a')
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visible)
    vi.stubGlobal('AudioContext', vi.fn(function () { return audio }))
    vi.stubGlobal('navigator', { vibrate })
    vi.stubGlobal('Notification', { permission: 'denied', requestPermission: vi.fn() })
  })
  afterEach(() => {
    sessionStorage.removeItem('sports:turn-alert:v1:participant-a')
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('plays at most one per authoritative T0/T10/T20 slot, none at T30, dedups reload', () => {
    let hook = renderHook(() => usePlayerTurnAlert('PLAYING', 'match-a', false))
    act(() => hook.result.current.primeAudio())
    expect(hook.result.current.audioStatus).toBe('ready')
    for (let slot = 1; slot <= 3; slot++) {
      now = T + (slot - 1) * 10_000
      act(() => { hook.result.current.notifyCall(call(slot)); hook.result.current.notifyCall(call(slot)) })
      expect(start).toHaveBeenCalledTimes(slot)
    }
    hook.unmount()
    hook = renderHook(() => usePlayerTurnAlert('PLAYING', 'match-a', false))
    act(() => { hook.result.current.primeAudio(); hook.result.current.notifyCall(call(3)) })
    expect(start).toHaveBeenCalledTimes(3)
    now = T + 30_000
    act(() => hook.result.current.notifyCall({ ...call(3), status: 'OVERDUE' }))
    expect(start).toHaveBeenCalledTimes(3)
    expect(window.Notification.requestPermission).not.toHaveBeenCalled()
  })

  it('skips stale/hidden/locked slots and accepts only a fresh new generation', () => {
    const { result } = renderHook(() => usePlayerTurnAlert('PLAYING', 'match-a', false))
    act(() => result.current.notifyCall(call(1)))
    act(() => result.current.primeAudio())
    act(() => result.current.notifyCall(call(1)))
    now = T + 10_000; visible = 'hidden'
    act(() => result.current.notifyCall(call(2)))
    visible = 'visible'
    act(() => result.current.notifyCall(call(2)))
    now = T + 30_000
    act(() => result.current.notifyCall(call(3)))
    expect(start).not.toHaveBeenCalled()
    now = T + 40_000
    act(() => result.current.notifyCall(call(1, 40_000)))
    expect(start).toHaveBeenCalledTimes(1)
    now = T + 50_000
    act(() => result.current.notifyCall({ ...call(2, 40_000), status: 'ACKNOWLEDGED', acknowledgedAt: new Date(now).toISOString() }))
    act(() => result.current.notifyCall({ ...call(2, 40_000), status: 'CANCELLED' }))
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('does not reopen a resolved generation or replay an old generation after resend', () => {
    const { result } = renderHook(() => usePlayerTurnAlert('PLAYING', 'match-a', false))
    act(() => result.current.primeAudio())
    act(() => result.current.notifyCall(call(1)))
    now = T + 5_000
    act(() => result.current.notifyCall({ ...call(1), status: 'ACKNOWLEDGED', acknowledgedAt: new Date(now).toISOString() }))
    now = T + 10_000
    act(() => result.current.notifyCall(call(2)))
    expect(start).toHaveBeenCalledTimes(1)
    act(() => result.current.notifyCall(call(1, 10_000)))
    expect(start).toHaveBeenCalledTimes(2)
    now = T + 20_000
    act(() => result.current.notifyCall(call(3)))
    expect(start).toHaveBeenCalledTimes(2)
    act(() => result.current.notifyCall(call(2, 10_000)))
    expect(start).toHaveBeenCalledTimes(3)
  })

  it('test tone is distinct from three automatic slots and recovery cannot replay them', () => {
    const { result } = renderHook(() => usePlayerTurnAlert('PLAYING', 'match-a', false))
    act(() => result.current.testAudio())
    expect(result.current.testStatus).toBe('scheduled')
    expect(start).toHaveBeenCalledTimes(1)
    for (let slot = 1; slot <= 3; slot++) {
      now = T + (slot - 1) * 10_000
      act(() => {
        result.current.notifyCall(call(slot))
        result.current.notifyCall(call(slot))
      })
      expect(start).toHaveBeenCalledTimes(slot + 1)
    }
    act(() => window.dispatchEvent(new Event('pageshow')))
    now = T + 30_000
    act(() => result.current.notifyCall({ ...call(3), status: 'OVERDUE' }))
    expect(start).toHaveBeenCalledTimes(4)
  })

  it('reports unsupported and rejected resume without asking for push permission', async () => {
    vi.stubGlobal('AudioContext', undefined)
    const first = renderHook(() => usePlayerTurnAlert('PLAYING', 'match-a', false))
    act(() => first.result.current.primeAudio())
    expect(first.result.current.audioStatus).toBe('unsupported')
    first.unmount()
    audio.state = 'suspended'
    resume.mockRejectedValueOnce(new Error('autoplay blocked'))
    vi.stubGlobal('AudioContext', vi.fn(function () { return audio }))
    const second = renderHook(() => usePlayerTurnAlert('PLAYING', 'match-a', false))
    await act(async () => second.result.current.primeAudio())
    expect(second.result.current.audioStatus).toBe('blocked')
    act(() => second.result.current.notifyCall(call(1)))
    expect(start).not.toHaveBeenCalled()
    expect(window.Notification.requestPermission).not.toHaveBeenCalled()
  })
})
