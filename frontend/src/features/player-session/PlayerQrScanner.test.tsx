import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PlayerQrRescanButton } from './PlayerQrRescanButton'
import { parsePlayerQrPath } from './PlayerQrScanner'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('parsePlayerQrPath', () => {
  it('accepts only Player View QR URLs on the current origin', () => {
    expect(
      parsePlayerQrPath(
        `${window.location.origin}/player-session/550e8400-e29b-41d4-a716-446655440000`,
      ),
    ).toBe('/player-session/550e8400-e29b-41d4-a716-446655440000')

    expect(parsePlayerQrPath('/player-session/token-123')).toBe(
      '/player-session/token-123',
    )
    expect(parsePlayerQrPath('/sessions/session-1')).toBeNull()
    expect(parsePlayerQrPath('https://example.com/player-session/token')).toBeNull()
  })
})

describe('PlayerQrRescanButton', () => {
  it('opens the camera scanner and shows permission recovery guidance', async () => {
    const user = userEvent.setup()
    const getUserMedia = vi.fn().mockRejectedValue(new Error('denied'))
    vi.stubGlobal('navigator', {
      ...navigator,
      mediaDevices: { getUserMedia },
    })

    render(<PlayerQrRescanButton />)

    await user.click(screen.getByRole('button', { name: 'Quét lại QR' }))

    expect(
      screen.getByRole('heading', { name: 'Quét QR Player View' }),
    ).toBeVisible()
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: false,
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    })
    expect(
      await screen.findByText(/Không thể mở camera/i),
    ).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Đóng' }))
    expect(
      screen.queryByRole('heading', { name: 'Quét QR Player View' }),
    ).not.toBeInTheDocument()
  })
})
