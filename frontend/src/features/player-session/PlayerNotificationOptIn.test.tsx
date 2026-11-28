import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLiveSessionInput } from '../../test/liveSessionFixtures'
import { PlayerNotificationOptIn } from './PlayerNotificationOptIn'
import { PlayerSessionScreen } from './PlayerSessionPage'

// The uncompressed NIST P-256 generator point, used only as a test fixture.
const keyBytes = Uint8Array.from(
  ('046b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296' +
    '4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')
    .match(/../g)!.map((byte) => Number.parseInt(byte, 16)),
)
const base64url = btoa(String.fromCharCode(...keyBytes))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const enableLabel = 'Bật thông báo tới lượt'
const enabledMessage = /Đã bật thông báo trên trình duyệt này/
const failureMessage = /Không thể bật thông báo lúc này/

describe('Player notification opt-in', () => {
  const requestPermission = vi.fn()
  const getSubscription = vi.fn()
  const subscribe = vi.fn()
  const fetch = vi.fn()
  let notifications: {
    permission: NotificationPermission
    requestPermission: typeof requestPermission
  }

  function renderOptIn() {
    return render(<StrictMode><PlayerNotificationOptIn /></StrictMode>)
  }

  function enable() {
    fireEvent.click(screen.getByRole('button', { name: enableLabel }))
  }

  beforeEach(() => {
    vi.resetAllMocks()
    requestPermission.mockResolvedValue('granted')
    getSubscription.mockResolvedValue(null)
    subscribe.mockResolvedValue({})
    notifications = { permission: 'default', requestPermission }
    vi.stubEnv('VITE_WEB_PUSH_PUBLIC_KEY', base64url)
    vi.stubGlobal('isSecureContext', true)
    vi.stubGlobal('Notification', notifications)
    vi.stubGlobal('PushManager', class {})
    vi.stubGlobal('navigator', {
      serviceWorker: { ready: Promise.resolve({ pushManager: { getSubscription, subscribe } }) },
    })
    vi.stubGlobal('fetch', fetch)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.useRealTimers()
  })

  it.each([
    ['Notification API', 'Notification', undefined],
    ['PushManager', 'PushManager', undefined],
    ['Service Worker API', 'navigator', {}],
    ['secure context', 'isSecureContext', false],
  ])('explains the missing %s without offering opt-in', (_, global, value) => {
    vi.stubGlobal(global, value)
    renderOptIn()

    expect(screen.getByText(/chưa hỗ trợ thông báo tới lượt/)).toBeVisible()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(requestPermission).not.toHaveBeenCalled()
    expect(subscribe).not.toHaveBeenCalled()
  })

  it('waits for a click, requests permission directly, and subscribes with the decoded key', async () => {
    renderOptIn()
    expect(screen.getByText(/Chưa bật thông báo tới lượt/)).toBeVisible()
    expect(requestPermission).not.toHaveBeenCalled()
    expect(getSubscription).not.toHaveBeenCalled()
    expect(subscribe).not.toHaveBeenCalled()

    enable()
    expect(requestPermission).toHaveBeenCalledOnce()
    expect(await screen.findByText(enabledMessage)).toBeVisible()
    expect(getSubscription).toHaveBeenCalledBefore(subscribe)
    expect(subscribe).toHaveBeenCalledExactlyOnceWith({
      userVisibleOnly: true,
      applicationServerKey: keyBytes,
    })
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('returns to the opt-in state if the permission prompt is dismissed', async () => {
    requestPermission.mockResolvedValue('default')
    renderOptIn()
    enable()

    await waitFor(() => expect(screen.getByRole('button', { name: enableLabel })).toBeEnabled())
    expect(requestPermission).toHaveBeenCalledOnce()
    expect(getSubscription).not.toHaveBeenCalled()
  })

  it('skips the prompt for granted permission and reuses the existing matching subscription', async () => {
    notifications.permission = 'granted'
    const unsubscribe = vi.fn()
    getSubscription.mockResolvedValue({
      expirationTime: null,
      options: { userVisibleOnly: true, applicationServerKey: keyBytes.buffer },
      unsubscribe,
    })
    renderOptIn()
    enable()

    expect(await screen.findByText(enabledMessage)).toBeVisible()
    expect(requestPermission).not.toHaveBeenCalled()
    expect(getSubscription).toHaveBeenCalledOnce()
    expect(subscribe).not.toHaveBeenCalled()
    expect(unsubscribe).not.toHaveBeenCalled()
  })

  it.each([
    ['expired', Date.now() - 60_000, keyBytes.buffer],
    ['key-mismatched', null, Uint8Array.of(4, 1, 2).buffer],
  ])('replaces an %s browser subscription only on click', async (_, expirationTime, applicationServerKey) => {
    notifications.permission = 'granted'
    const unsubscribe = vi.fn().mockResolvedValue(true)
    getSubscription.mockResolvedValue({
      expirationTime,
      options: { userVisibleOnly: true, applicationServerKey },
      unsubscribe,
    })
    renderOptIn()
    expect(unsubscribe).not.toHaveBeenCalled()
    enable()

    expect(await screen.findByText(enabledMessage)).toBeVisible()
    expect(unsubscribe).toHaveBeenCalledBefore(subscribe)
    expect(subscribe).toHaveBeenCalledOnce()
  })

  it('shows a stable denial after one prompt', async () => {
    requestPermission.mockResolvedValue('denied')
    const view = renderOptIn()
    enable()

    expect(await screen.findByText(/Trình duyệt đã chặn thông báo/)).toBeVisible()
    view.rerender(<StrictMode><PlayerNotificationOptIn /></StrictMode>)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(requestPermission).toHaveBeenCalledOnce()
    expect(getSubscription).not.toHaveBeenCalled()
  })

  it('starts in the denied state when the browser has already blocked permission', () => {
    notifications.permission = 'denied'
    renderOptIn()

    expect(screen.getByText(/Trình duyệt đã chặn thông báo/)).toBeVisible()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(requestPermission).not.toHaveBeenCalled()
  })

  it('leaves the page usable and offers a retry if subscribe rejects', async () => {
    subscribe.mockRejectedValue(new Error('private browser error'))
    renderOptIn()
    enable()

    expect(await screen.findByText(failureMessage)).toBeVisible()
    expect(screen.queryByText('private browser error')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: enableLabel })).toBeEnabled()
  })

  it.each([undefined, '', 'not-a-key', 'A'.repeat(87)])(
    'disables opt-in for absent or invalid public configuration (%s)',
    (value) => {
      vi.stubEnv('VITE_WEB_PUSH_PUBLIC_KEY', value)
      renderOptIn()

      expect(screen.getByText(/chưa được cấu hình/)).toBeVisible()
      expect(screen.queryByRole('button')).not.toBeInTheDocument()
      expect(requestPermission).not.toHaveBeenCalled()
      expect(subscribe).not.toHaveBeenCalled()
    },
  )

  it('clears the pending state when the worker never becomes active', async () => {
    vi.useFakeTimers()
    notifications.permission = 'granted'
    vi.stubGlobal('navigator', { serviceWorker: { ready: new Promise(() => {}) } })
    renderOptIn()
    enable()

    expect(screen.getByRole('button', { name: enableLabel })).toBeDisabled()
    await act(() => vi.advanceTimersByTimeAsync(5_000))
    expect(screen.getByText(failureMessage)).toBeVisible()
    expect(getSubscription).not.toHaveBeenCalled()
    expect(subscribe).not.toHaveBeenCalled()
  })

  it('shares one in-flight attempt across repeated clicks and a StrictMode remount', async () => {
    let finish = () => {}
    subscribe.mockReturnValue(new Promise<void>((resolve) => {
      finish = resolve
    }))
    const first = renderOptIn()
    enable()
    enable()
    await waitFor(() => expect(subscribe).toHaveBeenCalledOnce())
    first.unmount()
    renderOptIn()
    enable()
    expect(screen.getByRole('button', { name: enableLabel })).toBeDisabled()

    await act(() => finish())
    expect(await screen.findByText(enabledMessage)).toBeVisible()
    expect(requestPermission).toHaveBeenCalledOnce()
    expect(subscribe).toHaveBeenCalledOnce()
  })

  it('keeps the valid Player Session View read-only during browser opt-in', async () => {
    const refresh = vi.fn().mockResolvedValue(undefined)
    render(
      <PlayerSessionScreen
        state={{ status: 'ready', data: createLiveSessionInput(), refresh, isRefreshing: false }}
        sessionParticipantId="participant-3"
      />,
    )
    enable()

    expect(await screen.findByText(enabledMessage)).toBeVisible()
    expect(screen.getByRole('heading', { name: '#3 Chi Le' })).toBeVisible()
    expect(screen.getByText(/Đây là màn hình chỉ xem/)).toBeVisible()
    expect(refresh).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })
})
