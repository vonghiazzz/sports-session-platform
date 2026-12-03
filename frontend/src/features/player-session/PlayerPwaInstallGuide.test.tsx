import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PlayerPwaInstallGuide } from './PlayerPwaInstallGuide'

const originalUserAgent = navigator.userAgent

function environment(userAgent: string, standalone: boolean) {
  Object.defineProperty(navigator, 'userAgent', {
    configurable: true,
    value: userAgent,
  })
  Object.defineProperty(navigator, 'maxTouchPoints', {
    configurable: true,
    value: 5,
  })
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({
      matches: standalone,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  )
}

afterEach(() => {
  Object.defineProperty(navigator, 'userAgent', {
    configurable: true,
    value: originalUserAgent,
  })
  vi.unstubAllGlobals()
})

describe('Player iPhone install guide', () => {
  it('shows Safari Add to Home Screen instructions on iPhone Safari', () => {
    environment(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1',
      false,
    )

    render(<PlayerPwaInstallGuide />)

    expect(
      screen.getByRole('heading', { name: 'Giữ trang người chơi và nhận thông báo' }),
    ).toBeVisible()
    expect(screen.getByText(/Chia sẻ trong Safari/)).toBeVisible()
    expect(screen.getByText(/Thêm vào màn hình chính/)).toBeVisible()
    expect(screen.getByText(/Bật thông báo tới lượt/)).toBeVisible()
    expect(screen.queryByText(/Player View|host|web app/i)).not.toBeInTheDocument()
  })

  it('shows Chrome wording for Chrome on iPhone', () => {
    environment(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) CriOS/131.0 Mobile/15E148 Safari/604.1',
      false,
    )

    render(<PlayerPwaInstallGuide />)

    expect(screen.getByText(/Chia sẻ trong Chrome/)).toBeVisible()
  })

  it('does not show install instructions after opening from the Home Screen', () => {
    environment(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1',
      true,
    )

    const view = render(<PlayerPwaInstallGuide />)

    expect(view.container).toBeEmptyDOMElement()
  })
})
