import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { rememberPlayerPwaBinding } from '../../lib/playerPwaIdentity'
import { PlayerPwaLaunchPage } from './PlayerPwaLaunchPage'

vi.mock('./PlayerSessionAccessPage', () => ({
  PlayerSessionAccessPage: ({
    tokenOverride,
  }: {
    tokenOverride?: string
  }) => <h1>Player access for {tokenOverride}</h1>,
}))

const TOKEN_1 = '550e8400-e29b-41d4-a716-446655440000'
const TOKEN_2 = '24efb732-449b-46d9-a3bc-be9ac9038f04'

describe('PlayerPwaLaunchPage', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('restores the last verified Player binding', () => {
    rememberPlayerPwaBinding(TOKEN_1, {
      sessionId: 'session-1',
      sessionParticipantId: 'participant-1',
      playerDisplayName: 'A',
      phoneLast4: null,
    })
    rememberPlayerPwaBinding(TOKEN_2, {
      sessionId: 'session-2',
      sessionParticipantId: 'participant-9',
      playerDisplayName: 'B',
      phoneLast4: null,
    })

    render(<PlayerPwaLaunchPage />)
    expect(
      screen.getByRole('heading', {
        name: 'Player access for ' + TOKEN_2,
      }),
    ).toBeVisible()
    expect(screen.queryByText('Vận hành phiên chơi')).not.toBeInTheDocument()
  })

  it('shows safe QR re-verification when storage cannot restore identity', () => {
    render(<PlayerPwaLaunchPage />)
    expect(
      screen.getByRole('heading', { name: 'Cần quét lại QR' }),
    ).toBeVisible()
    expect(screen.getByText(/quét lại mã cá nhân do host cung cấp/i)).toBeVisible()
    expect(screen.queryByText('Vận hành phiên chơi')).not.toBeInTheDocument()
  })
})
