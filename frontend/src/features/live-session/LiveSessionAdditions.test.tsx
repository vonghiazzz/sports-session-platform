import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  CourtResponse,
  PlayerResponse,
  SessionCourtResponse,
  SessionParticipantResponse,
} from '../../api/contracts'
import { LiveAddCourt, LiveAddPlayer } from './LiveSessionAdditions'
import {
  useLiveAddCourt,
  useLiveAddPlayer,
} from './useLiveSessionAdditions'

vi.mock('./useLiveSessionAdditions')

const addExistingPlayer = vi.fn(async () => true)
const createAndAddPlayer = vi.fn(async () => true)
const retryCreatedPlayer = vi.fn(async () => true)
const reconcilePlayer = vi.fn(async () => true)
const addCourt = vi.fn(async () => true)
const createAndAddCourt = vi.fn(async () => true)
const retryCreatedCourt = vi.fn(async () => true)
const reconcileCourt = vi.fn(async () => true)
const reconcileCourtCreation = vi.fn(async () => true)

function courtActionState(
  overrides: Partial<ReturnType<typeof useLiveAddCourt>> = {},
): ReturnType<typeof useLiveAddCourt> {
  return {
    addCourt,
    createAndAddCourt,
    retryCreatedCourt,
    reconcileUnknown: reconcileCourt,
    reconcileUnknownCreation: reconcileCourtCreation,
    isPending: false,
    pendingStage: null,
    recoveryCourt: null,
    hasUnknownOutcome: false,
    hasUnknownCreateOutcome: false,
    message: null,
    ...overrides,
  }
}

function player(
  id: string,
  displayName: string,
  playerCode = id === 'existing' ? 'P000001' : 'P000002',
): PlayerResponse {
  return {
    id,
    playerCode,
    displayName,
    sportProfiles: [
      {
        id: `profile-${id}`,
        sport: 'BADMINTON',
        skillLevel: 'INTERMEDIATE_PLUS',
        rating: {
          ratingValue: 31,
          uncertainty: 8.333333333,
          ratedMatches: 0,
          ratingBasis: 'INITIAL_PRIOR',
          ratingAlgorithmVersion: null,
        },
        createdAt: '2026-09-01T00:00:00Z',
        updatedAt: '2026-09-01T00:00:00Z',
      },
    ],
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
  }
}

function participant(playerId: string): SessionParticipantResponse {
  return {
    id: `participant-${playerId}`,
    sessionId: 'session-1',
    playerId,
    participantCode: 1,
    buddyPairId: null,
    status: 'REGISTERED',
    joinedAt: '2026-09-01T00:00:00Z',
    checkedInAt: null,
    waitingSince: null,
    pausedAt: null,
    totalPausedSeconds: 0,
    leftAt: null,
    version: 0,
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
  }
}

function court(id: string, active = true): CourtResponse {
  return {
    id,
    venueId: 'venue-1',
    name: `Sân ${id}`,
    sport: 'BADMINTON',
    active,
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
  }
}

const players = [player('existing', 'Người đã tham gia'), player('new', 'Nguyễn Mới')]
const courts = [court('allocated'), court('eligible'), court('inactive', false)]
const sessionCourts: readonly SessionCourtResponse[] = [
  {
    id: 'session-court-1',
    sessionId: 'session-1',
    courtId: 'allocated',
    status: 'AVAILABLE',
    addedAt: '2026-09-01T00:00:00Z',
    version: 0,
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
  },
]

beforeEach(() => {
  vi.resetAllMocks()
  addExistingPlayer.mockResolvedValue(true)
  createAndAddPlayer.mockResolvedValue(true)
  retryCreatedPlayer.mockResolvedValue(true)
  reconcilePlayer.mockResolvedValue(true)
  addCourt.mockResolvedValue(true)
  createAndAddCourt.mockResolvedValue(true)
  retryCreatedCourt.mockResolvedValue(true)
  reconcileCourt.mockResolvedValue(true)
  reconcileCourtCreation.mockResolvedValue(true)
  vi.mocked(useLiveAddPlayer).mockReturnValue({
    addExistingPlayer,
    createAndAddPlayer,
    retryCreatedPlayer,
    reconcileUnknown: reconcilePlayer,
    isPending: false,
    recoveryPlayer: null,
    hasUnknownAddOutcome: false,
    createOutcomeUnknown: false,
    message: null,
  })
  vi.mocked(useLiveAddCourt).mockReturnValue(courtActionState())
})

describe('LiveAddPlayer', () => {
  it.each(['PLANNED', 'IN_PROGRESS'] as const)(
    'is available while the Session is %s',
    (sessionStatus) => {
      render(
        <LiveAddPlayer
          sessionId="session-1"
          sessionStatus={sessionStatus}
          players={players}
          participants={[participant('existing')]}
        />,
      )
      expect(screen.getByRole('button', { name: '+ Thêm người chơi' })).toBeVisible()
    },
  )

  it.each(['COMPLETED', 'CANCELLED'] as const)(
    'is hidden after the Session is %s',
    (sessionStatus) => {
      render(
        <LiveAddPlayer
          sessionId="session-1"
          sessionStatus={sessionStatus}
          players={players}
          participants={[participant('existing')]}
        />,
      )
      expect(screen.queryByRole('button', { name: '+ Thêm người chơi' })).not.toBeInTheDocument()
    },
  )

  it('searches eligible Players and excludes a Player already in the Session', async () => {
    const user = userEvent.setup()
    render(
      <LiveAddPlayer
        sessionId="session-1"
        sessionStatus="IN_PROGRESS"
        players={players}
        participants={[participant('existing')]}
      />,
    )
    await user.click(screen.getByRole('button', { name: '+ Thêm người chơi' }))
    await user.type(screen.getByLabelText('Tìm người chơi'), 'mới')

    expect(screen.queryByText('Người đã tham gia')).not.toBeInTheDocument()
    expect(screen.getByText('P000002 · Nguyễn Mới')).toBeVisible()
    expect(screen.getByText('TB+')).toBeVisible()
  })

  it('selects an existing Player and forwards the selected backend identity', async () => {
    const user = userEvent.setup()
    render(
      <LiveAddPlayer
        sessionId="session-1"
        sessionStatus="IN_PROGRESS"
        players={players}
        participants={[participant('existing')]}
      />,
    )
    await user.click(screen.getByRole('button', { name: '+ Thêm người chơi' }))
    await user.click(screen.getByRole('radio', { name: /Nguyễn Mới/ }))
    await user.click(screen.getByRole('button', { name: 'Thêm vào phiên' }))

    expect(addExistingPlayer).toHaveBeenCalledWith(players[1])
  })

  it('distinguishes duplicate names, searches by code, and adds by Player UUID', async () => {
    const user = userEvent.setup()
    const duplicatePlayers = [
      player('first', 'Nguyễn An', 'P000123'),
      player('second', 'Nguyễn An', 'P000247'),
    ]
    render(
      <LiveAddPlayer
        sessionId="session-1"
        sessionStatus="IN_PROGRESS"
        players={duplicatePlayers}
        participants={[]}
      />,
    )
    await user.click(screen.getByRole('button', { name: '+ Thêm người chơi' }))
    await user.type(screen.getByLabelText('Tìm người chơi'), 'nguyễn an')

    expect(
      screen.getByRole('radio', { name: /P000123 · Nguyễn An/ }),
    ).toBeVisible()
    expect(
      screen.getByRole('radio', { name: /P000247 · Nguyễn An/ }),
    ).toBeVisible()

    await user.clear(screen.getByLabelText('Tìm người chơi'))
    await user.type(screen.getByLabelText('Tìm người chơi'), '000247')
    expect(
      screen.queryByRole('radio', { name: /P000123 · Nguyễn An/ }),
    ).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('radio', { name: /P000247 · Nguyễn An/ }),
    )
    await user.click(screen.getByRole('button', { name: 'Thêm vào phiên' }))

    expect(addExistingPlayer).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'second', playerCode: 'P000247' }),
    )
  })

  it('warns about names already in the session and gates intentional duplicate creation', async () => {
    const user = userEvent.setup()
    render(<LiveAddPlayer sessionId="session-1" sessionStatus="IN_PROGRESS" players={players} participants={[participant('existing')]} />)
    await user.click(screen.getByRole('button', { name: '+ Thêm người chơi' }))
    await user.type(screen.getByLabelText('Tìm người chơi'), 'Người đã tham gia')
    await user.click(screen.getByRole('button', { name: 'Tạo người chơi mới' }))
    expect(screen.getByRole('button', { name: 'Tạo và thêm vào phiên' })).toBeDisabled()
    expect(screen.getByText('Đã có trong phiên / đã chọn')).toBeVisible()
    expect(createAndAddPlayer).not.toHaveBeenCalled()
    await user.click(screen.getByLabelText('Đây là người khác, vẫn tạo hồ sơ mới'))
    expect(screen.getByRole('button', { name: 'Tạo và thêm vào phiên' })).toBeEnabled()
    expect(screen.getByLabelText('Trình độ')).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Tạo và thêm vào phiên' }))
    expect(createAndAddPlayer).toHaveBeenCalledExactlyOnceWith({ displayName: 'Người đã tham gia', sport: 'BADMINTON', skillLevel: null })
  })

  it('chooses an existing matching profile without creating a record', async () => {
    const user = userEvent.setup()
    render(<LiveAddPlayer sessionId="session-1" sessionStatus="IN_PROGRESS" players={players} participants={[]} />)
    await user.click(screen.getByRole('button', { name: '+ Thêm người chơi' }))
    await user.type(screen.getByLabelText('Tìm người chơi'), 'Nguyễn Mới')
    await user.click(screen.getByRole('button', { name: 'Tạo người chơi mới' }))
    await user.click(screen.getByRole('button', { name: 'Dùng P000002' }))
    await user.click(screen.getByRole('button', { name: 'Thêm vào phiên' }))
    expect(addExistingPlayer).toHaveBeenCalledWith(players[1])
    expect(createAndAddPlayer).not.toHaveBeenCalled()
  })

  it('creates a Player with BADMINTON and the selected backend Skill enum', async () => {
    const user = userEvent.setup()
    render(
      <LiveAddPlayer
        sessionId="session-1"
        sessionStatus="IN_PROGRESS"
        players={players}
        participants={[participant('existing')]}
      />,
    )
    await user.click(screen.getByRole('button', { name: '+ Thêm người chơi' }))
    await user.type(screen.getByLabelText('Tìm người chơi'), 'Lê An')
    await user.click(screen.getByRole('button', { name: 'Tạo người chơi mới' }))
    await user.selectOptions(screen.getByLabelText('Trình độ'), 'GOOD')
    await user.click(screen.getByRole('button', { name: 'Tạo và thêm vào phiên' }))

    expect(createAndAddPlayer).toHaveBeenCalledWith({
      displayName: 'Lê An',
      sport: 'BADMINTON',
      skillLevel: 'GOOD',
    })
  })
})

describe('LiveAddCourt', () => {
  it('is available before the shared Session starts', () => {
    render(
      <LiveAddCourt
        sessionId="session-1"
        sessionStatus="PLANNED"
        venueId="venue-1"
        sport="BADMINTON"
        venueCourts={courts}
        sessionCourts={sessionCourts}
      />,
    )
    expect(screen.getByRole('button', { name: '+ Thêm sân' })).toBeVisible()
  })

  it('offers only active, compatible, unallocated Courts and adds the selection', async () => {
    const user = userEvent.setup()
    render(
      <LiveAddCourt
        sessionId="session-1"
        sessionStatus="IN_PROGRESS"
        venueId="venue-1"
        sport="BADMINTON"
        venueCourts={courts}
        sessionCourts={sessionCourts}
      />,
    )
    await user.click(screen.getByRole('button', { name: '+ Thêm sân' }))

    expect(screen.queryByText('Sân allocated')).not.toBeInTheDocument()
    expect(screen.queryByText('Sân inactive')).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Sân eligible' }))
    await user.click(screen.getByRole('button', { name: 'Thêm sân vào phiên' }))

    expect(addCourt).toHaveBeenCalledWith(courts[1])
  })

  it('creates and allocates a Court under the authoritative Session Venue and sport', async () => {
    const user = userEvent.setup()
    render(
      <LiveAddCourt
        sessionId="session-uuid"
        sessionStatus="IN_PROGRESS"
        venueId="venue-uuid"
        sport="BADMINTON"
        venueCourts={[]}
        sessionCourts={[]}
      />,
    )

    await user.click(screen.getByRole('button', { name: '+ Thêm sân' }))
    expect(screen.getByText('Không còn sân phù hợp để thêm.')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Tạo sân mới' }))
    await user.type(screen.getByLabelText('Tên sân'), ' Sân mới ')
    await user.click(
      screen.getByRole('button', { name: 'Tạo và thêm vào phiên' }),
    )

    expect(createAndAddCourt).toHaveBeenCalledWith('venue-uuid', {
      name: 'Sân mới',
      sport: 'BADMINTON',
      active: true,
    })
    expect(
      screen.queryByLabelText('Thêm sân vào phiên'),
    ).not.toBeInTheDocument()
  })

  it('disables only the Runtime Add Court controls and shows the current pending stage', async () => {
    const user = userEvent.setup()
    const view = render(
      <LiveAddCourt
        sessionId="session-1"
        sessionStatus="IN_PROGRESS"
        venueId="venue-1"
        sport="BADMINTON"
        venueCourts={[]}
        sessionCourts={[]}
      />,
    )
    await user.click(screen.getByRole('button', { name: '+ Thêm sân' }))
    await user.click(screen.getByRole('button', { name: 'Tạo sân mới' }))

    vi.mocked(useLiveAddCourt).mockReturnValue(
      courtActionState({ isPending: true, pendingStage: 'CREATING' }),
    )
    view.rerender(
      <LiveAddCourt
        sessionId="session-1"
        sessionStatus="IN_PROGRESS"
        venueId="venue-1"
        sport="BADMINTON"
        venueCourts={[]}
        sessionCourts={[]}
      />,
    )

    expect(screen.getByRole('button', { name: '+ Thêm sân' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Đang tạo sân…' })).toBeDisabled()
    expect(screen.getByLabelText('Tên sân')).toBeDisabled()
  })

  it('reveals a created-but-unallocated Court for retry without offering another create', async () => {
    const user = userEvent.setup()
    const createdCourt = court('created')
    vi.mocked(useLiveAddCourt).mockReturnValue(
      courtActionState({
        recoveryCourt: createdCourt,
        message:
          'Sân đã được tạo nhưng chưa thể thêm vào phiên. Bạn có thể chọn sân này và thử thêm lại.',
      }),
    )
    render(
      <LiveAddCourt
        sessionId="session-1"
        sessionStatus="IN_PROGRESS"
        venueId="venue-1"
        sport="BADMINTON"
        venueCourts={[...courts, createdCourt]}
        sessionCourts={sessionCourts}
      />,
    )
    await user.click(screen.getByRole('button', { name: '+ Thêm sân' }))

    expect(screen.getByRole('radio', { name: 'Sân created' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Tạo sân mới' })).toBeDisabled()
    expect(
      screen.getByText(/đã được tạo nhưng chưa thể thêm vào phiên/i),
    ).toBeVisible()
    await user.click(
      screen.getByRole('button', {
        name: 'Thử thêm Sân created vào phiên',
      }),
    )
    expect(retryCreatedCourt).toHaveBeenCalledOnce()
  })

  it.each(['COMPLETED', 'CANCELLED'] as const)(
    'does not expose Court creation for a %s Session',
    (sessionStatus) => {
      render(
        <LiveAddCourt
          sessionId="session-1"
          sessionStatus={sessionStatus}
          venueId="venue-1"
          sport="BADMINTON"
          venueCourts={courts}
          sessionCourts={sessionCourts}
        />,
      )
      expect(
        screen.queryByRole('button', { name: '+ Thêm sân' }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Tạo sân mới' }),
      ).not.toBeInTheDocument()
    },
  )
})

it('adds existing unassessed player without creating a new one', async () => {
  const user = userEvent.setup()
  const unknown = { ...players[0], id: 'unassessed', displayName: 'Chưa có trình', sportProfiles: [] }
  render(<LiveAddPlayer sessionId="session-1" sessionStatus="IN_PROGRESS" players={[unknown]} participants={[]} />)
  await user.click(screen.getByRole('button', { name: '+ Thêm người chơi' }))
  await user.click(screen.getByRole('radio', { name: /Chưa có trình.*Chưa xác định/ }))
  await user.click(screen.getByRole('button', { name: 'Thêm vào phiên' }))
  expect(addExistingPlayer).toHaveBeenCalledWith(unknown)
  expect(createAndAddPlayer).not.toHaveBeenCalled()
})
