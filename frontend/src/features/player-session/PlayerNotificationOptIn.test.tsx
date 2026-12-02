import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLiveSessionInput } from '../../test/liveSessionFixtures'
import { PlayerNotificationOptIn } from './PlayerNotificationOptIn'
import { PlayerSessionAccessPage } from './PlayerSessionAccessPage'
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
const enabledMessage = 'Đã bật thông báo tới lượt trên thiết bị này.'
const failureMessage = /Không thể bật thông báo lúc này/
const token = 'player-token'
const savePath = '/api/player-session-access/player-token/push-subscriptions'
const payload = {
  endpoint: 'https://push.example.test/device',
  keys: { p256dh: 'browser-p256dh', auth: 'browser-auth' },
}
const browserSubscription = {
  endpoint: payload.endpoint,
  toJSON: () => ({ ...payload, expirationTime: null }),
  expirationTime: null,
  options: { userVisibleOnly: true, applicationServerKey: keyBytes.buffer },
}

describe('Player notification opt-in', () => {
  const requestPermission = vi.fn()
  const getSubscription = vi.fn()
  const subscribe = vi.fn()
  const fetch = vi.fn()
  let notifications: {
    permission: NotificationPermission
    requestPermission: typeof requestPermission
  }

  function renderOptIn(primeAudio?: () => void) {
    const client = new QueryClient({
      defaultOptions: { mutations: { retry: 3, retryDelay: 0 } },
    })
    return render(<StrictMode><PlayerNotificationOptIn token={token} primeAudio={primeAudio} /></StrictMode>, {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    })
  }

  function enable() {
    fireEvent.click(screen.getByRole('button', { name: enableLabel }))
  }

  beforeEach(() => {
    vi.resetAllMocks()
    requestPermission.mockResolvedValue('granted')
    getSubscription.mockResolvedValue(null)
    subscribe.mockResolvedValue(browserSubscription)
    fetch.mockImplementation(async () => new Response(null, { status: 204 }))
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
    expect(fetch).not.toHaveBeenCalled()
  })

  it('waits for a click, requests permission directly, and subscribes with the decoded key', async () => {
    const primeAudio = vi.fn()
    renderOptIn(primeAudio)
    expect(screen.getByText(/Chưa bật thông báo tới lượt/)).toBeVisible()
    expect(requestPermission).not.toHaveBeenCalled()
    expect(getSubscription).not.toHaveBeenCalled()
    expect(subscribe).not.toHaveBeenCalled()
    expect(primeAudio).not.toHaveBeenCalled()

    enable()
    expect(requestPermission).toHaveBeenCalledOnce()
    expect(primeAudio).toHaveBeenCalledOnce()
    expect(primeAudio).toHaveBeenCalledBefore(requestPermission)
    expect(await screen.findByText(enabledMessage)).toBeVisible()
    expect(getSubscription).toHaveBeenCalledBefore(subscribe)
    expect(subscribe).toHaveBeenCalledExactlyOnceWith({
      userVisibleOnly: true,
      applicationServerKey: keyBytes,
    })
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(fetch).toHaveBeenCalledOnce()
    expect(fetch.mock.calls[0][0]).toBe(savePath)
    const request = fetch.mock.calls[0][1] as RequestInit
    expect(request.method).toBe('POST')
    expect(JSON.parse(String(request.body))).toEqual(payload)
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
      ...browserSubscription,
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
      ...browserSubscription,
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
    view.rerender(<StrictMode><PlayerNotificationOptIn token={token} /></StrictMode>)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(requestPermission).toHaveBeenCalledOnce()
    expect(getSubscription).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('starts in the denied state when the browser has already blocked permission', () => {
    notifications.permission = 'denied'
    renderOptIn()

    expect(screen.getByText(/Trình duyệt đã chặn thông báo/)).toBeVisible()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(requestPermission).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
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
    subscribe.mockReturnValue(new Promise<typeof browserSubscription>((resolve) => {
      finish = () => resolve(browserSubscription)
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
    expect(fetch).toHaveBeenCalledOnce()
  })

  it('shows enabled only after the backend confirms the subscription', async () => {
    let complete = () => {}
    fetch.mockReturnValue(new Promise<Response>((resolve) => {
      complete = () => resolve(new Response(null, { status: 204 }))
    }))
    renderOptIn()
    enable()

    await waitFor(() => expect(fetch).toHaveBeenCalledOnce())
    expect(screen.queryByText(enabledMessage)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: enableLabel })).toBeDisabled()
    await act(() => complete())
    expect(await screen.findByText(enabledMessage)).toBeVisible()
  })

  it('requires an explicit save retry and reuses the browser subscription', async () => {
    notifications.permission = 'granted'
    getSubscription.mockResolvedValueOnce(null).mockResolvedValueOnce(browserSubscription)
    fetch.mockResolvedValueOnce(new Response(null, { status: 503 }))
    renderOptIn()
    enable()

    expect(await screen.findByText(/Chưa lưu được đăng ký thông báo/)).toBeVisible()
    expect(fetch).toHaveBeenCalledOnce()
    expect(screen.queryByText(enabledMessage)).not.toBeInTheDocument()
    enable()

    expect(await screen.findByText(enabledMessage)).toBeVisible()
    expect(getSubscription).toHaveBeenCalledTimes(2)
    expect(subscribe).toHaveBeenCalledOnce()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch.mock.calls[1]).toEqual(fetch.mock.calls[0])
  })

  it('explains endpoint ownership conflict without marking opt-in as enabled', async () => {
    fetch.mockResolvedValueOnce(new Response(null, { status: 409 }))
    renderOptIn()
    enable()

    expect(await screen.findByText(/đã đăng ký thông báo cho người tham gia khác/)).toBeVisible()
    expect(screen.queryByText(enabledMessage)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: enableLabel })).toBeEnabled()
    expect(fetch).toHaveBeenCalledOnce()
  })

  it('keeps the internal UUID view read-only without exposing opt-in', () => {
    render(
      <PlayerSessionScreen
        state={{ status: 'ready', data: createLiveSessionInput(), refresh: vi.fn(), isRefreshing: false }}
        sessionParticipantId="participant-3"
      />,
    )

    expect(screen.queryByRole('button', { name: enableLabel })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '#3 Chi Le' })).toBeVisible()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('saves with the personal route token while keeping Sports data requests read-only', async () => {
    const data = createLiveSessionInput()
    const responses: Record<string, unknown> = {
      ['/api/player-session-access/' + token]: { sessionId: 'session-1', sessionParticipantId: 'participant-3' },
      ['/api/player-session-access/' + token + '/snapshot']: {
        schemaVersion: 2,
        snapshotAt: '2026-12-02T00:00:00Z',
        session: {
          id: data.session.id,
          title: data.session.title,
          status: data.session.status,
          version: data.session.version,
          updatedAt: data.session.updatedAt,
        },
        participant: {
          id: 'participant-3',
          participantCode: 3,
          status: 'REGISTERED',
          playerDisplayName: 'Chi Le',
          phoneLast4: null,
          version: 0,
          updatedAt: data.participants[2].updatedAt,
        },
        activeMatch: null,
        queuedMatchPlan: null,
        turnCall: null,
      },
      '/api/sessions/session-1': data.session,
      '/api/sessions/session-1/courts': data.sessionCourts,
      '/api/sessions/session-1/participants': data.participants,
      '/api/sessions/session-1/matches': data.matches,
      '/api/sessions/session-1/match-plans': data.matchPlans,
      '/api/venues/venue-1': data.venue,
      '/api/venues/venue-1/courts': data.venueCourts,
      '/api/players': data.players,
    }
    fetch.mockImplementation(async (url: string) => (
      url === savePath ? new Response(null, { status: 204 }) : Response.json(responses[url])
    ))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/player-session/' + token]}>
          <Routes><Route path="/player-session/:token" element={<PlayerSessionAccessPage />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('heading', { name: '#3 Chi Le' })).toBeVisible()
    enable()

    expect(await screen.findByText(enabledMessage)).toBeVisible()
    expect(screen.getByText(/Đây là màn hình chỉ xem/)).toBeVisible()
    const writes = fetch.mock.calls.filter(([, init]) => init.method !== 'GET')
    expect(writes).toHaveLength(1)
    expect(writes[0][0]).toBe(savePath)
    expect(JSON.parse(writes[0][1].body)).toEqual(payload)
  })
})
