import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '../../api/http'
import { resolvePlayerSessionAccess } from '../../api/playerSessionAccessApi'
import { rememberPlayerPwaBinding } from '../../lib/playerPwaIdentity'
import { PlayerPwaLaunchPage } from './PlayerPwaLaunchPage'

vi.mock('../../api/playerSessionAccessApi', () => ({
  resolvePlayerSessionAccess: vi.fn(),
}))

vi.mock('./ResolvedPlayerAccess', () => ({
  ResolvedPlayerAccess: ({
    initialAccess,
    token,
  }: {
    initialAccess: {
      sessionId: string
      sessionParticipantId: string
    }
    token: string
  }) => (
    <main>
      <h1>Player View restored</h1>
      <span>{initialAccess.sessionId}</span>
      <span>{initialAccess.sessionParticipantId}</span>
      <span data-testid="restored-token">{token}</span>
    </main>
  ),
}))

const resolveMock = vi.mocked(resolvePlayerSessionAccess)
const TOKEN_1 = '550e8400-e29b-41d4-a716-446655440000'
const TOKEN_2 = '24efb732-449b-46d9-a3bc-be9ac9038f04'

function wrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
}

function stored(
  token: string,
  sessionId: string,
  sessionParticipantId: string,
) {
  rememberPlayerPwaBinding(token, {
    sessionId,
    sessionParticipantId,
    playerDisplayName: 'Player',
    phoneLast4: null,
  })
}

describe('PlayerPwaLaunchPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    document.title = 'Host app'
    let manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
    if (manifest === null) {
      manifest = document.createElement('link')
      manifest.rel = 'manifest'
      document.head.append(manifest)
    }
    manifest.href = '/manifest.webmanifest'
  })

  it('recovers the exact stored player and session instead of rendering Host View', async () => {
    stored(TOKEN_1, 'session-1', 'participant-1')
    resolveMock.mockResolvedValue({
      sessionId: 'session-1',
      sessionParticipantId: 'participant-1',
      playerDisplayName: 'An',
      phoneLast4: '5678',
    })

    render(<PlayerPwaLaunchPage />, { wrapper: wrapper() })

    expect(
      await screen.findByRole('heading', { name: 'Player View restored' }),
    ).toBeVisible()
    expect(screen.getByText('session-1')).toBeVisible()
    expect(screen.getByText('participant-1')).toBeVisible()
    expect(screen.getByTestId('restored-token')).toHaveTextContent(TOKEN_1)
    expect(resolveMock).toHaveBeenCalledWith(TOKEN_1, expect.any(AbortSignal))
    expect(screen.queryByText('Vận hành phiên chơi')).not.toBeInTheDocument()
    expect(
      document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
        ?.getAttribute('href'),
    ).toBe('/player-manifest.webmanifest')
    expect(document.title).toBe('Người chơi — Phiên thể thao')
  })

  it('uses the most recently verified Player binding across multiple sessions', async () => {
    stored(TOKEN_1, 'session-1', 'participant-1')
    stored(TOKEN_2, 'session-2', 'participant-9')
    resolveMock.mockResolvedValue({
      sessionId: 'session-2',
      sessionParticipantId: 'participant-9',
      playerDisplayName: 'Binh',
      phoneLast4: null,
    })

    render(<PlayerPwaLaunchPage />, { wrapper: wrapper() })

    expect(
      await screen.findByRole('heading', { name: 'Player View restored' }),
    ).toBeVisible()
    expect(screen.getByText('session-2')).toBeVisible()
    expect(screen.getByText('participant-9')).toBeVisible()
    expect(resolveMock).toHaveBeenCalledWith(TOKEN_2, expect.any(AbortSignal))
  })

  it('offers a safe QR re-verification flow if storage is unavailable', () => {
    render(<PlayerPwaLaunchPage />, { wrapper: wrapper() })

    expect(
      screen.getByRole('heading', { name: 'Cần quét lại QR' }),
    ).toBeVisible()
    expect(screen.getByText(/quét lại mã cá nhân do người quản lý cung cấp/i)).toBeVisible()
    expect(resolveMock).not.toHaveBeenCalled()
  })

  it('clears an expired stored access and asks for a new-session QR', async () => {
    stored(TOKEN_1, 'session-1', 'participant-1')
    resolveMock.mockRejectedValue(new HttpError(404, 'not found'))

    render(<PlayerPwaLaunchPage />, { wrapper: wrapper() })

    expect(
      await screen.findByRole('heading', {
        name: 'Phiên cũ không còn khả dụng',
      }),
    ).toBeVisible()
    expect(screen.getByText(/quét QR của phiên mới/i)).toBeVisible()
    expect(localStorage.getItem('sports.player-pwa.binding.v1')).toBeNull()
  })

  it('rejects a stored binding if the resolved participant or session differs', async () => {
    stored(TOKEN_1, 'session-1', 'participant-1')
    resolveMock.mockResolvedValue({
      sessionId: 'session-2',
      sessionParticipantId: 'participant-2',
      playerDisplayName: 'Other',
      phoneLast4: null,
    })

    render(<PlayerPwaLaunchPage />, { wrapper: wrapper() })

    expect(
      await screen.findByRole('heading', {
        name: 'Cần xác minh lại người chơi',
      }),
    ).toBeVisible()
    expect(localStorage.getItem('sports.player-pwa.binding.v1')).toBeNull()
    expect(
      screen.queryByRole('heading', { name: 'Player View restored' }),
    ).not.toBeInTheDocument()
  })
})
