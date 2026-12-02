import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

vi.mock('./features/player-management/PlayerListPage', () => ({
  PlayerListPage: () => <h1>Danh sách quản lý người chơi</h1>,
}))

vi.mock('./features/player-management/PlayerDetailPage', () => ({
  PlayerDetailPage: () => <h1>Chi tiết quản lý người chơi</h1>,
}))

vi.mock('./features/player-session/PlayerSessionPage', () => ({
  PlayerSessionPage: () => <h1>Trạng thái người chơi trong phiên</h1>,
}))

vi.mock('./features/player-session/PlayerPwaLaunchPage', () => ({
  PlayerPwaLaunchPage: () => <h1>Player PWA launch</h1>,
}))

vi.mock('./features/player-session/PlayerSessionAccessPage', () => ({
  PlayerSessionAccessPage: () => <h1>Trạng thái người chơi qua liên kết</h1>,
}))

vi.mock('./features/check-in/HostCheckInPage', () => ({
  HostCheckInPage: () => <h1>Bàn điểm danh phiên</h1>,
}))

vi.mock('./features/session-discovery/SessionDiscoveryList', () => ({
  SessionDiscoveryList: () => <section aria-label="Phiên gần đây" />,
}))

describe('Player management routing', () => {
  it('keeps Create Session and renders Session discovery on Home', () => {
    render(<App />, { wrapper: MemoryRouter })
    expect(screen.getByRole('link', { name: 'Tạo phiên mới' })).toHaveAttribute(
      'href',
      '/sessions/new',
    )
    expect(screen.getByRole('region', { name: 'Phiên gần đây' })).toBeVisible()
  })

  it('provides an obvious Home navigation path to /players', async () => {
    const user = userEvent.setup()
    render(<App />, { wrapper: MemoryRouter })
    const link = screen.getByRole('link', { name: 'Quản lý người chơi' })
    expect(link).toHaveAttribute('href', '/players')
    await user.click(link)
    expect(
      await screen.findByRole('heading', {
        name: 'Danh sách quản lý người chơi',
      }),
    ).toBeInTheDocument()
  })

  it('routes the stable Player PWA launch URL away from Host Home', async () => {
    render(
      <MemoryRouter initialEntries={['/player-app']}>
        <App />
      </MemoryRouter>,
    )
    expect(
      await screen.findByRole('heading', { name: 'Player PWA launch' }),
    ).toBeVisible()
    expect(
      screen.queryByRole('heading', { name: 'Vận hành phiên chơi' }),
    ).not.toBeInTheDocument()
  })

  it('registers the Player detail route without changing Session routes', async () => {
    render(
      <MemoryRouter initialEntries={['/players/player-1']}>
        <App />
      </MemoryRouter>,
    )
    expect(
      await screen.findByRole('heading', {
        name: 'Chi tiết quản lý người chơi',
      }),
    ).toBeInTheDocument()
  })

  it('registers the Session Participant UUID route for the read-only Player view', async () => {
    render(
      <MemoryRouter initialEntries={['/sessions/session-1/player/participant-12']}>
        <App />
      </MemoryRouter>,
    )
    expect(
      await screen.findByRole('heading', {
        name: 'Trạng thái người chơi trong phiên',
      }),
    ).toBeInTheDocument()
  })

  it('registers the opaque token route as the preferred Player view route', async () => {
    render(
      <MemoryRouter initialEntries={['/player-session/opaque-token']}>
        <App />
      </MemoryRouter>,
    )
    expect(
      await screen.findByRole('heading', {
        name: 'Trạng thái người chơi qua liên kết',
      }),
    ).toBeInTheDocument()
  })

  it('registers the Host Check-In Desk route without changing Player routes', async () => {
    render(
      <MemoryRouter initialEntries={['/sessions/session-1/check-in']}>
        <App />
      </MemoryRouter>,
    )
    expect(
      await screen.findByRole('heading', { name: 'Bàn điểm danh phiên' }),
    ).toBeVisible()
  })
})
