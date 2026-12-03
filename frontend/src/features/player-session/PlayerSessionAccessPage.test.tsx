import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MatchPlanResponse } from '../../api/contracts'
import { HttpError } from '../../api/http'
import {
  resolvePlayerSessionAccess,
  setPlayerPhoneNumber,
} from '../../api/playerSessionAccessApi'
import { createLiveSessionInput } from '../../test/liveSessionFixtures'
import { useLiveSessionData } from '../live-session/useLiveSessionData'
import { PlayerSessionAccessPage } from './PlayerSessionAccessPage'
import { usePlayerSessionSnapshot } from './usePlayerSessionSnapshot'

vi.mock('../../api/playerSessionAccessApi', () => ({
  resolvePlayerSessionAccess: vi.fn(),
  setPlayerPhoneNumber: vi.fn(),
}))

vi.mock('../live-session/useLiveSessionData', () => ({
  useLiveSessionData: vi.fn(),
}))

vi.mock('./usePlayerSessionSnapshot', () => ({
  usePlayerSessionSnapshot: vi.fn(),
}))

const TOKEN = '550e8400-e29b-41d4-a716-446655440000'
const SESSION_ID = 'session-1'
const resolveAccessMock = vi.mocked(resolvePlayerSessionAccess)
const setPhoneMock = vi.mocked(setPlayerPhoneNumber)
const liveSessionDataMock = vi.mocked(useLiveSessionData)
const snapshotMock = vi.mocked(usePlayerSessionSnapshot)
const refreshMock = vi.fn(async () => undefined)

function LocationProbe() {
  return <output data-testid="current-location">{useLocation().pathname}</output>
}

function queuedPlan(): MatchPlanResponse {
  return {
    id: 'plan-1',
    sessionId: SESSION_ID,
    sessionCourtId: 'session-court-2',
    source: 'RECOMMENDATION',
    status: 'QUEUED',
    queuePosition: 1,
    startedMatchId: null,
    participants: [
      ['participant-1', 'A', 1],
      ['participant-2', 'A', 2],
      ['participant-3', 'B', 1],
      ['participant-4', 'B', 2],
    ].map(([sessionParticipantId, teamSide, teamSlot], index) => ({
      id: `plan-participant-${index + 1}`,
      sessionParticipantId: String(sessionParticipantId),
      teamSide: teamSide as 'A' | 'B',
      teamSlot: Number(teamSlot),
    })),
    createdAt: '2026-09-02T09:55:00Z',
    startedAt: null,
    cancelledAt: null,
    updatedAt: '2026-09-02T09:55:00Z',
    version: 0,
  }
}

function renderRoute(token = TOKEN) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/player-session/${token}`]}>
        <Routes>
          <Route
            path="/player-session/:token"
            element={
              <>
                <PlayerSessionAccessPage />
                <LocationProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('PlayerSessionAccessPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    snapshotMock.mockReturnValue({
      status: 'fallback',
      refresh: refreshMock,
      isRefreshing: false,
    })
    localStorage.clear()
  })

  it.each([
    ['WAITING', 'participant-1', 'Đang chờ', false],
    ['QUEUED', 'participant-1', 'Đang trong hàng đợi', true],
    ['PLAYING', 'participant-5', 'Đang chơi', false],
  ] as const)(
    'resolves the token and reuses the UUID-based %s Player view',
    async (_state, participantId, stateLabel, queued) => {
      resolveAccessMock.mockResolvedValue({
        sessionId: SESSION_ID,
        sessionParticipantId: participantId,
      })
      const input = createLiveSessionInput()
      liveSessionDataMock.mockReturnValue({
        status: 'ready',
        data: queued ? { ...input, matchPlans: [queuedPlan()] } : input,
        refresh: refreshMock,
        isRefreshing: false,
      })

      renderRoute()

      expect(await screen.findByText(stateLabel)).toBeVisible()
      expect(resolveAccessMock).toHaveBeenCalledWith(TOKEN, expect.any(AbortSignal))
      expect(liveSessionDataMock).toHaveBeenCalledWith(SESSION_ID, true)
      expect(screen.queryByText(TOKEN)).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Làm mới' })).toBeEnabled()
      expect(
        screen.queryByRole('button', { name: /Điểm danh/ }),
      ).not.toBeInTheDocument()
    },
  )

  it('does not require a phone number after QR scan and still allows adding one', async () => {
    const user = userEvent.setup()
    resolveAccessMock.mockResolvedValue({
      sessionId: SESSION_ID,
      sessionParticipantId: 'participant-1',
      playerDisplayName: 'Nguyễn An',
      phoneLast4: null,
    })
    setPhoneMock.mockResolvedValue({
      sessionId: SESSION_ID,
      sessionParticipantId: 'participant-1',
      playerDisplayName: 'Nguyễn An',
      phoneLast4: '5678',
    })
    liveSessionDataMock.mockReturnValue({
      status: 'ready',
      data: createLiveSessionInput(),
      refresh: refreshMock,
      isRefreshing: false,
    })

    renderRoute()

    expect(await screen.findByText('Đang chờ')).toBeVisible()
    expect(
      screen.getByRole('heading', {
        name: 'Thêm số điện thoại (không bắt buộc)',
      }),
    ).toBeVisible()
    expect(setPhoneMock).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Số điện thoại'), '0912345678')
    await user.click(
      screen.getByRole('button', { name: 'Lưu số điện thoại' }),
    )

    expect(await screen.findByText('SĐT •••• 5678')).toBeVisible()
    expect(
      screen.queryByRole('heading', {
        name: 'Thêm số điện thoại (không bắt buộc)',
      }),
    ).not.toBeInTheDocument()
    expect(setPhoneMock).toHaveBeenCalledWith(TOKEN, '0912345678')
  })

  it('stores the verified session/player binding for Home Screen relaunch', async () => {
    resolveAccessMock.mockResolvedValue({
      sessionId: SESSION_ID,
      sessionParticipantId: 'participant-1',
      playerDisplayName: 'Nguyễn An',
      phoneLast4: null,
    })
    liveSessionDataMock.mockReturnValue({
      status: 'ready',
      data: createLiveSessionInput(),
      refresh: refreshMock,
      isRefreshing: false,
    })

    renderRoute()

    expect(await screen.findByText('Đang chờ')).toBeVisible()
    expect(
      JSON.parse(
        localStorage.getItem('sports.player-pwa.binding.v1') ?? '{}',
      ),
    ).toMatchObject({
      token: TOKEN,
      sessionId: SESSION_ID,
      sessionParticipantId: 'participant-1',
    })
  })

  it('shows a finished-session message and directs the player to a new QR', async () => {
    resolveAccessMock.mockResolvedValue({
      sessionId: SESSION_ID,
      sessionParticipantId: 'participant-1',
      playerDisplayName: 'Nguyễn An',
      phoneLast4: '5678',
    })
    const input = createLiveSessionInput()
    liveSessionDataMock.mockReturnValue({
      status: 'ready',
      data: {
        ...input,
        session: {
          ...input.session,
          status: 'COMPLETED',
          completedAt: '2026-09-02T12:00:00Z',
        },
      },
      refresh: refreshMock,
      isRefreshing: false,
    })

    renderRoute()

    expect(
      await screen.findByText('Phiên này đã kết thúc.'),
    ).toBeVisible()
    expect(screen.getByText(/quét QR mới do người tổ chức cung cấp/i)).toBeVisible()
  })

  it('shows the safe not-found state for an unknown token', async () => {
    resolveAccessMock.mockRejectedValue(new HttpError(404, 'not found'))

    renderRoute()

    expect(
      await screen.findByRole('heading', { name: 'Không tìm thấy liên kết' }),
    ).toBeVisible()
    expect(liveSessionDataMock).not.toHaveBeenCalled()
    expect(screen.queryByText(TOKEN)).not.toBeInTheDocument()
  })

  it('keeps the token route while manually refreshing read-only data', async () => {
    const user = userEvent.setup()
    resolveAccessMock.mockResolvedValue({
      sessionId: SESSION_ID,
      sessionParticipantId: 'participant-1',
    })
    liveSessionDataMock.mockReturnValue({
      status: 'ready',
      data: createLiveSessionInput(),
      refresh: refreshMock,
      isRefreshing: false,
    })

    renderRoute()
    await screen.findByText('Đang chờ')
    await user.click(screen.getByRole('button', { name: 'Làm mới' }))

    expect(refreshMock).toHaveBeenCalledOnce()
    expect(resolveAccessMock).toHaveBeenCalledOnce()
    expect(screen.getByTestId('current-location')).toHaveTextContent(
      `/player-session/${TOKEN}`,
    )
    expect(
      screen.queryByRole('button', { name: /Điểm danh/ }),
    ).not.toBeInTheDocument()
  })

  it('uses the existing generic error behavior for a malformed token', async () => {
    resolveAccessMock.mockRejectedValue(new HttpError(400, 'invalid token'))

    renderRoute('not-a-uuid')

    expect(
      await screen.findByRole('heading', { name: 'Không thể mở liên kết' }),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeVisible()
    expect(liveSessionDataMock).not.toHaveBeenCalled()
  })
})
