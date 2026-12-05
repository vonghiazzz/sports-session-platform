import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MatchPlanResponse } from '../../api/contracts'
import { createLiveSessionInput } from '../../test/liveSessionFixtures'
import type {
  LiveSessionData,
  LiveSessionDataState,
} from '../live-session/useLiveSessionData'
import { PlayerSessionScreen } from './PlayerSessionPage'

const refresh = vi.fn(async () => undefined)

function readyState(data: LiveSessionData): Extract<LiveSessionDataState, { status: 'ready' }> {
  return {
    status: 'ready',
    data,
    refresh,
    isRefreshing: false,
  }
}

function queuedPlan(): MatchPlanResponse {
  return {
    id: 'plan-1',
    sessionId: 'session-1',
    sessionCourtId: 'session-court-2',
    source: 'RECOMMENDATION',
    status: 'QUEUED',
    queuePosition: 1,
    startedMatchId: null,
    participants: [
      {
        id: 'plan-participant-1',
        sessionParticipantId: 'participant-1',
        teamSide: 'A',
        teamSlot: 1,
      },
      {
        id: 'plan-participant-2',
        sessionParticipantId: 'participant-2',
        teamSide: 'A',
        teamSlot: 2,
      },
      {
        id: 'plan-participant-3',
        sessionParticipantId: 'participant-3',
        teamSide: 'B',
        teamSlot: 1,
      },
      {
        id: 'plan-participant-4',
        sessionParticipantId: 'participant-4',
        teamSide: 'B',
        teamSlot: 2,
      },
    ],
    createdAt: '2026-09-02T09:55:00Z',
    startedAt: null,
    cancelledAt: null,
    updatedAt: '2026-09-02T09:55:00Z',
    version: 0,
  }
}

describe('PlayerSessionScreen', () => {
  beforeEach(() => {
    refresh.mockClear()
  })

  it('renders Participant code, name, and REGISTERED state', () => {
    render(
      <PlayerSessionScreen
        state={readyState(createLiveSessionInput())}
        sessionParticipantId="participant-3"
      />,
    )

    expect(screen.getByRole('heading', { name: '#3 Chi Le' })).toBeVisible()
    expect(screen.getByText('Đã đăng ký')).toHaveAttribute(
      'data-player-state',
      'REGISTERED',
    )
  })

  it('renders WAITING without inventing match details', () => {
    render(
      <PlayerSessionScreen
        state={readyState(createLiveSessionInput())}
        sessionParticipantId="participant-1"
      />,
    )

    expect(screen.getByText('Đang chờ')).toHaveAttribute(
      'data-player-state',
      'WAITING',
    )
    expect(screen.queryByRole('heading', { name: /Trận/ })).not.toBeInTheDocument()
  })

  it('manually refreshes authoritative data without leaving the Player view', async () => {
    const user = userEvent.setup()
    const input = createLiveSessionInput()
    const rendered = render(
      <PlayerSessionScreen
        state={readyState(input)}
        sessionParticipantId="participant-1"
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Làm mới' }))
    expect(refresh).toHaveBeenCalledOnce()
    expect(screen.getByRole('heading', { name: '#1 An Nguyen' })).toBeVisible()

    rendered.rerender(
      <PlayerSessionScreen
        state={readyState({
          ...input,
          participants: input.participants.map((participant) =>
            participant.id === 'participant-1'
              ? {
                  ...participant,
                  status: 'PAUSED',
                  waitingSince: null,
                  pausedAt: '2026-09-02T10:01:00Z',
                }
              : participant,
          ),
        })}
        sessionParticipantId="participant-1"
      />,
    )
    expect(screen.getByText('Tạm nghỉ')).toHaveAttribute(
      'data-player-state',
      'PAUSED',
    )
  })

  it('shows an explicit disabled pending state for manual Refresh', () => {
    render(
      <PlayerSessionScreen
        state={{
          ...readyState(createLiveSessionInput()),
          isRefreshing: true,
        }}
        sessionParticipantId="participant-1"
      />,
    )

    expect(
      screen.getByRole('button', { name: 'Đang làm mới…' }),
    ).toBeDisabled()
  })

  it('keeps the last successful Player state after a refresh failure', () => {
    render(
      <PlayerSessionScreen
        state={{
          ...readyState(createLiveSessionInput()),
          hasBackgroundError: true,
        }}
        sessionParticipantId="participant-1"
      />,
    )

    expect(screen.getByRole('heading', { name: '#1 An Nguyen' })).toBeVisible()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Dữ liệu gần nhất vẫn được giữ lại',
    )
    expect(screen.getByRole('button', { name: 'Làm mới' })).toBeEnabled()
  })

  it('renders QUEUED Court, teammate, and two opponents with codes', () => {
    const input = createLiveSessionInput()
    render(
      <PlayerSessionScreen
        state={readyState({ ...input, matchPlans: [queuedPlan()] })}
        sessionParticipantId="participant-1"
      />,
    )

    expect(screen.getByText('Đang trong hàng đợi')).toHaveAttribute(
      'data-player-state',
      'QUEUED',
    )
    const activity = screen.getByRole('heading', {
      name: 'Trận trong hàng đợi',
    }).closest('section')
    expect(activity).not.toBeNull()
    const details = within(activity!)
    expect(details.getByText('Court Two')).toBeVisible()
    expect(details.getByText('#2 Bao Tran')).toBeVisible()
    expect(details.getByText('#3 Chi Le')).toBeVisible()
    expect(details.getByText('#4 Dung Pham')).toBeVisible()
  })

  it('renders PLAYING Court and UUID-resolved teams', () => {
    render(
      <PlayerSessionScreen
        state={readyState(createLiveSessionInput())}
        sessionParticipantId="participant-5"
      />,
    )

    expect(screen.getByText('Đang chơi')).toHaveAttribute(
      'data-player-state',
      'PLAYING',
    )
    expect(screen.getByText('Court One')).toBeVisible()
    expect(screen.getByText('#6 Hanh Bui')).toBeVisible()
    expect(screen.getByText('#7 Khanh Do')).toBeVisible()
    expect(screen.getByText('#8 Linh Ho')).toBeVisible()
  })

  it.each([
    ['PAUSED', 'Tạm nghỉ'],
    ['LEFT', 'Đã rời'],
  ] as const)('renders the authoritative %s state', (status, label) => {
    const input = createLiveSessionInput()
    const participants = input.participants.map((participant) =>
      participant.id === 'participant-1'
        ? { ...participant, status }
        : participant,
    )

    render(
      <PlayerSessionScreen
        state={readyState({ ...input, participants })}
        sessionParticipantId="participant-1"
      />,
    )

    expect(screen.getByText(label)).toHaveAttribute('data-player-state', status)
  })

  it('shows safe fallback messaging for incomplete related data', () => {
    const input = createLiveSessionInput()
    const plan = queuedPlan()
    render(
      <PlayerSessionScreen
        state={readyState({
          ...input,
          matchPlans: [
            {
              ...plan,
              participants: plan.participants.slice(0, 1),
            },
          ],
        })}
        sessionParticipantId="participant-1"
      />,
    )

    expect(screen.getAllByText('Chưa có dữ liệu')).toHaveLength(2)
    expect(
      screen.getByText(/Một phần thông tin trận chưa đầy đủ/),
    ).toBeVisible()
  })

  it('distinguishes an unknown Session from an unknown Participant', () => {
    const { rerender } = render(
      <PlayerSessionScreen
        state={{
          status: 'not-found',
          refresh,
          isRefreshing: false,
        }}
        sessionParticipantId="participant-1"
      />,
    )
    expect(screen.getByRole('heading', { name: 'Không tìm thấy phiên' })).toBeVisible()

    rerender(
      <PlayerSessionScreen
        state={readyState(createLiveSessionInput())}
        sessionParticipantId="missing-participant"
      />,
    )
    expect(
      screen.getByRole('heading', { name: 'Không tìm thấy người tham gia' }),
    ).toBeVisible()
  })

  it.each(['COMPLETED', 'CANCELLED'] as const)(
    'keeps a terminal %s Session view read-only',
    (status) => {
      const input = createLiveSessionInput()
      render(
        <PlayerSessionScreen
          state={readyState({
            ...input,
            session: { ...input.session, status },
          })}
          sessionParticipantId="participant-3"
        />,
      )

      expect(screen.getByRole('heading', { name: '#3 Chi Le' })).toBeVisible()
      expect(screen.getByText(status === 'COMPLETED' ? 'Đã kết thúc' : 'Đã hủy'))
        .toBeVisible()
      expect(screen.getByRole('button', { name: 'Làm mới' })).toBeEnabled()
    },
  )
})

describe('foreground player turn', () => {
  const input = createLiveSessionInput()
  const readyMatch = input.matches.find((match) => match.status === 'CREATED')!
  const waiting = readyState(input)
  const matchA = { ...readyMatch, status: 'PLAYING' as const }
  const playing = (match = matchA) => readyState({
    ...input,
    matches: [...input.matches.filter(({ id }) => id !== readyMatch.id), match],
  })
  const visualAlert = 'Đang thi đấu'
  const vibrate = vi.fn()
  const start = vi.fn()
  const stop = vi.fn()
  const resume = vi.fn()
  const close = vi.fn()
  const createOscillator = vi.fn()
  const context = {
    state: 'running',
    currentTime: 2,
    createOscillator,
    createGain: () => ({
      connect: vi.fn(),
      gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    }),
    resume,
    close,
  }
  const AudioContext = vi.fn(function () { return context })
  const fetch = vi.fn()
  let visibility: DocumentVisibilityState

  beforeEach(() => {
    vi.resetAllMocks()
    context.state = 'running'
    resume.mockResolvedValue(undefined)
    close.mockResolvedValue(undefined)
    createOscillator.mockImplementation(() => ({
      frequency: {
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(), start, stop,
    }))
    AudioContext.mockImplementation(function () { return context })
    vi.stubGlobal('AudioContext', AudioContext)
    visibility = 'visible'
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
    vi.stubGlobal('navigator', {
      vibrate,
      serviceWorker: {
        ready: Promise.resolve({
          pushManager: {
            getSubscription: async () => null,
            subscribe: async () => ({
              endpoint: 'https://push.example.test/device',
              toJSON: () => ({ keys: { p256dh: 'key', auth: 'auth' } }),
            }),
          },
        }),
      },
    })
    vi.stubGlobal('isSecureContext', true)
    vi.stubGlobal('PushManager', class {})
    vi.stubGlobal('Notification', { permission: 'granted', requestPermission: vi.fn() })
    vi.stubEnv('VITE_WEB_PUSH_PUBLIC_KEY', btoa('\u0004' + '\u0000'.repeat(64)).replace(/=+$/, ''))
    fetch.mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetch)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  function renderPlayer(initial: LiveSessionDataState, personalAccessToken: string | undefined = 'token') {
    const client = new QueryClient()
    const view = (state: LiveSessionDataState) => (
      <StrictMode>
        <QueryClientProvider client={client}>
          <PlayerSessionScreen state={state} sessionParticipantId="participant-1"
            personalAccessToken={personalAccessToken} />
        </QueryClientProvider>
      </StrictMode>
    )
    const result = render(view(initial))
    return { ...result, update: (state: LiveSessionDataState) => result.rerender(view(state)) }
  }

  async function enable() {
    fireEvent.click(screen.getByRole('button', { name: 'Bật thông báo tới lượt' }))
    await screen.findByText('Đã bật thông báo tới lượt trên thiết bị này.')
  }

  function subscriptionCalls() {
    return fetch.mock.calls.filter(([, init]) => init?.method === 'POST')
  }

  it('primes silently and keeps match-only transitions visual under StrictMode', async () => {
    const player = renderPlayer(waiting)
    player.update(waiting)
    expect(AudioContext).not.toHaveBeenCalled()
    expect(vibrate).not.toHaveBeenCalled()
    await enable()
    expect(AudioContext).toHaveBeenCalledOnce()
    expect(start).not.toHaveBeenCalled()
    expect(screen.queryByText(visualAlert)).not.toBeInTheDocument()

    player.update(playing())
    expect(start).not.toHaveBeenCalled()
    expect(stop).not.toHaveBeenCalled()
    expect(vibrate).not.toHaveBeenCalled()
    expect(screen.getByText(visualAlert).parentElement).toHaveTextContent('Court Two')

    player.update(playing())
    player.update(playing({ ...matchA, version: 2 }))
    expect(start).not.toHaveBeenCalled()
    expect(screen.getAllByText(visualAlert)).toHaveLength(1)

    player.update(waiting)
    expect(screen.queryByText(visualAlert)).not.toBeInTheDocument()
    player.update(playing())
    expect(start).not.toHaveBeenCalled()
    expect(screen.queryByText(visualAlert)).not.toBeInTheDocument()
    player.update(waiting)
    player.update(playing({ ...matchA, id: 'next-match-id' }))
    expect(start).not.toHaveBeenCalled()
    expect(vibrate).not.toHaveBeenCalled()
    expect(screen.getByText(visualAlert)).toBeVisible()
    expect(subscriptionCalls()).toHaveLength(1)
    expect(subscriptionCalls()[0][0]).toBe('/api/player-session-access/token/push-subscriptions')
    expect(screen.getByText(/Đây là màn hình chỉ xem/)).toBeVisible()
    player.unmount()
    expect(close).toHaveBeenCalledOnce()
  })

  it('unlocks audio independently when notification permission is denied', () => {
    vi.stubGlobal('Notification', { permission: 'denied', requestPermission: vi.fn() })
    renderPlayer(waiting)
    fireEvent.click(screen.getByRole('button', { name: 'Bật âm thanh trong ứng dụng' }))
    expect(screen.getByText('Bộ âm thanh đang hoạt động. Hãy nghe chuông thử để kiểm tra loa.')).toBeVisible()
    expect(screen.getByText('Đã yêu cầu phát chuông thử.')).toBeVisible()
    expect(start).toHaveBeenCalledExactlyOnceWith(2)
    expect(stop).toHaveBeenCalledExactlyOnceWith(2.45)
    expect(AudioContext).toHaveBeenCalledOnce()
    expect(window.Notification.requestPermission).not.toHaveBeenCalled()
    expect(subscriptionCalls()).toHaveLength(0)
  })

  it('treats the first fresh PLAYING snapshot and a remount while PLAYING as silent', async () => {
    const player = renderPlayer({ ...waiting, isRuntimeHydrating: true })
    await enable()
    player.update(playing())
    expect(start).not.toHaveBeenCalled()
    expect(vibrate).not.toHaveBeenCalled()
    expect(screen.queryByText(visualAlert)).not.toBeInTheDocument()

    player.unmount()
    renderPlayer(playing())
    await enable()
    expect(screen.getByText('Đang chơi')).toBeVisible()
    expect(start).not.toHaveBeenCalled()
    expect(vibrate).not.toHaveBeenCalled()
    expect(screen.queryByText(visualAlert)).not.toBeInTheDocument()
  })

  it('waits for a Match identity when participant polling arrives first', async () => {
    const player = renderPlayer(waiting)
    await enable()
    player.update(readyState({
      ...input,
      participants: input.participants.map((participant) => participant.id === 'participant-1'
        ? { ...participant, status: 'PLAYING' }
        : participant),
    }))
    expect(start).not.toHaveBeenCalled()
    player.update(playing())
    expect(start).not.toHaveBeenCalled()
    expect(screen.getByText(visualAlert)).toBeVisible()
  })

  it('consumes a hidden transition without sound, vibration, or delayed replay', async () => {
    const player = renderPlayer(waiting)
    await enable()
    visibility = 'hidden'
    player.update(playing())
    visibility = 'visible'
    player.update(playing({ ...matchA, version: 3 }))
    expect(start).not.toHaveBeenCalled()
    expect(vibrate).not.toHaveBeenCalled()
    expect(screen.queryByText(visualAlert)).not.toBeInTheDocument()
  })

  it('keeps the alert visual with unsupported APIs on the internal UUID view', () => {
    vi.stubGlobal('navigator', {})
    vi.stubGlobal('AudioContext', undefined)
    const player = renderPlayer(waiting, '')
    player.update(playing())
    expect(screen.getByText(visualAlert)).toBeVisible()
    expect(screen.queryByRole('button', { name: /Bật thông báo/ })).not.toBeInTheDocument()
    expect(subscriptionCalls()).toHaveLength(0)
  })

  it('keeps the visible alert visual before the user requests sound and vibration', () => {
    const player = renderPlayer(waiting)
    player.update(playing())
    expect(screen.getByText(visualAlert)).toBeVisible()
    expect(AudioContext).not.toHaveBeenCalled()
    expect(vibrate).not.toHaveBeenCalled()
    expect(subscriptionCalls()).toHaveLength(0)
  })

  it('keeps subscription and the alert working after audio resume rejects', async () => {
    context.state = 'suspended'
    resume.mockRejectedValueOnce(new Error('Autoplay blocked'))
    const player = renderPlayer(waiting)
    await enable()
    expect(resume).toHaveBeenCalledOnce()
    expect(subscriptionCalls()).toHaveLength(1)
    player.update(playing())
    expect(start).not.toHaveBeenCalled()
    expect(screen.getByText(visualAlert)).toBeVisible()
    expect(vibrate).not.toHaveBeenCalled()
  })

  it('contains audio playback and vibration failures', async () => {
    const player = renderPlayer(waiting)
    await enable()
    createOscillator.mockImplementationOnce(() => { throw new Error('Audio unavailable') })
    vibrate.mockImplementationOnce(() => { throw new Error('Vibration unavailable') })
    player.update(playing())
    expect(screen.getByText(visualAlert)).toBeVisible()
    expect(screen.getByText(/Đây là màn hình chỉ xem/)).toBeVisible()
  })

  it('replaces NEXT_MATCH with visual PLAYER_TURN without a second sound source', async () => {
    const plan = queuedPlan()
    const player = renderPlayer(readyState({ ...input, matchPlans: [{ ...plan, queuePosition: 2 }] }))
    await enable()
    player.update(readyState({ ...input, matchPlans: [plan] }))
    expect(screen.getByText('Sắp tới lượt')).toBeVisible()
    expect(start).not.toHaveBeenCalled()
    expect(vibrate).not.toHaveBeenCalled()

    player.update(readyState({ ...playing().data, matchPlans: [plan] }))
    expect(screen.queryByText('Sắp tới lượt')).not.toBeInTheDocument()
    expect(screen.getByText(visualAlert)).toBeVisible()
    expect(start).not.toHaveBeenCalled()
    expect(vibrate).not.toHaveBeenCalled()
  })
})

describe('next MatchPlan alert', () => {
  const input = createLiveSessionInput()
  const first = queuedPlan()
  const second = { ...first, queuePosition: 2 }
  const title = 'Sắp tới lượt'
  let visibility: DocumentVisibilityState

  function renderQueue(plans: readonly MatchPlanResponse[], updatedAt?: number) {
    const view = (plans: readonly MatchPlanResponse[], unavailable = false, updatedAt?: number) => (
      <StrictMode>
        <PlayerSessionScreen
          state={{
            ...readyState({ ...input, matchPlans: plans }),
            isQueueSnapshotUnavailable: unavailable,
            queueSnapshotUpdatedAt: updatedAt,
          }}
          sessionParticipantId="participant-1"
        />
      </StrictMode>
    )
    const result = render(view(plans, false, updatedAt))
    return { ...result, update: (plans: readonly MatchPlanResponse[], unavailable?: boolean, updatedAt?: number) =>
      result.rerender(view(plans, unavailable, updatedAt)) }
  }

  beforeEach(() => {
    window.localStorage.clear()
    visibility = 'visible'
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
    vi.stubGlobal('Notification', { permission: 'denied', requestPermission: vi.fn() })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    window.localStorage.clear()
  })

  it('announces 2 to 1 once with the authoritative court, independent of OS permission', () => {
    const queue = renderQueue([second])
    expect(screen.getByText('Vị trí hàng chờ: 2')).toBeVisible()
    expect(screen.queryByText(title)).not.toBeInTheDocument()
    queue.update([first])
    expect(screen.getByText('Vị trí hàng chờ: 1')).toBeVisible()
    const alert = screen.getByText(title).closest('[aria-live]')
    expect(alert).toHaveTextContent('Bạn là trận kế tiếp ở Court Two.')
    queue.update([{ ...first, version: 3 }])
    expect(screen.getAllByText(title)).toHaveLength(1)
    expect(screen.getByText(title).closest('[aria-live]')).toBe(alert)
    queue.update([second])
    queue.update([first])
    expect(screen.queryByText(title)).not.toBeInTheDocument()
    expect(window.Notification.requestPermission).not.toHaveBeenCalled()
    expect(screen.getByText(/Đây là màn hình chỉ xem/)).toBeVisible()
  })

  it('treats initial position 1 and the first reliable snapshot after reconnect as baselines', () => {
    const queue = renderQueue([first])
    expect(screen.queryByText(title)).not.toBeInTheDocument()
    queue.update([second])
    queue.update([second], true)
    queue.update([first])
    expect(screen.queryByText(title)).not.toBeInTheDocument()
  })

  it('waits for a fresh queue read after going offline instead of reusing cached position 2', () => {
    let online = true
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
    const queue = renderQueue([second], 1)
    online = false
    act(() => window.dispatchEvent(new Event('offline')))
    online = true
    act(() => window.dispatchEvent(new Event('online')))
    queue.update([first], false, 2)
    expect(screen.queryByText(title)).not.toBeInTheDocument()
    queue.update([second], false, 3)
    queue.update([first], false, 4)
    expect(screen.getByText(title)).toBeVisible()
  })

  it('removes the old message without announcing again if the plan moves courts while first', () => {
    const queue = renderQueue([second])
    queue.update([first])
    expect(screen.getByText(title)).toBeVisible()
    queue.update([{ ...first, sessionCourtId: 'session-court-1', version: 2 }])
    expect(screen.getByText('Court One')).toBeVisible()
    expect(screen.queryByText(title)).not.toBeInTheDocument()
  })

  it.each([
    ['position', { queuePosition: null }],
    ['valid position', { queuePosition: 0 }],
    ['plan ID', { id: '' }],
    ['court identity', { sessionCourtId: 'unknown' }],
    ['current session', { sessionId: 'some-other-session' }],
    ['queued status', { status: 'CANCELLED' as const }],
    ['player assignment', { participants: first.participants.slice(1) }],
  ])('does not infer a transition through missing or invalid %s', (_, overrides) => {
    const queue = renderQueue([second])
    queue.update([{ ...first, ...overrides }])
    expect(screen.queryByText(title)).not.toBeInTheDocument()
    expect(screen.queryByText(/Vị trí hàng chờ/)).not.toBeInTheDocument()
    queue.update([first])
    expect(screen.queryByText(title)).not.toBeInTheDocument()
  })

  it('rejects ambiguous assignment and keeps different plans separate', () => {
    const otherPlan = { ...first, id: 'other-plan' }
    const queue = renderQueue([second, otherPlan])
    queue.update([first])
    expect(screen.queryByText(title)).not.toBeInTheDocument()
    queue.update([second])
    queue.update([otherPlan])
    expect(screen.queryByText(title)).not.toBeInTheDocument()
    queue.update([{ ...otherPlan, queuePosition: 3 }])
    queue.update([otherPlan])
    expect(screen.getByText(title)).toBeVisible()
  })

  it('remembers a previously announced plan after reload without suppressing a replacement', () => {
    const queue = renderQueue([second])
    queue.update([first])
    expect(screen.getByText(title)).toBeVisible()
    queue.unmount()

    const reloaded = renderQueue([second])
    reloaded.update([first])
    expect(screen.queryByText(title)).not.toBeInTheDocument()
    reloaded.update([{ ...second, id: 'replacement' }])
    reloaded.update([{ ...first, id: 'replacement' }])
    expect(screen.getByText(title)).toBeVisible()
  })

  it('does not announce a transition in a hidden tab or replay it on return', () => {
    const queue = renderQueue([second])
    visibility = 'hidden'
    queue.update([first])
    expect(screen.queryByText(title)).not.toBeInTheDocument()
    visibility = 'visible'
    queue.update([{ ...first, version: 2 }])
    expect(screen.queryByText(title)).not.toBeInTheDocument()
  })

  it('deduplicates within the view if storage fails', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage unavailable') })
    const queue = renderQueue([second])
    queue.update([first])
    expect(screen.getByText(title)).toBeVisible()
    queue.update([second])
    queue.update([first])
    expect(screen.queryByText(title)).not.toBeInTheDocument()
  })
})
