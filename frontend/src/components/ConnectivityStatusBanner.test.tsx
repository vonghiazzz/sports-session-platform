import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CONNECTIVITY_STALE_AFTER_MS,
  ConnectivityStatusBanner,
} from './ConnectivityStatusBanner'

const NOW = Date.parse('2026-12-02T06:30:00Z')

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value,
  })
}

function renderBanner(overrides: Partial<Parameters<typeof ConnectivityStatusBanner>[0]> = {}) {
  const onRetry = vi.fn()
  const props = {
    lastUpdatedAt: NOW - 5_000,
    realtimeConnected: true,
    hasBackgroundError: false,
    isRefreshing: false,
    onRetry,
    terminal: false,
    ...overrides,
  }
  return { onRetry, ...render(<ConnectivityStatusBanner {...props} />) }
}

describe('ConnectivityStatusBanner', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    setOnline(true)
  })

  it('shows a healthy realtime state without marking old quiet data stale', () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW)
    setOnline(true)
    renderBanner({
      lastUpdatedAt: NOW - CONNECTIVITY_STALE_AFTER_MS * 3,
      realtimeConnected: true,
    })
    expect(screen.getByText('Realtime đang kết nối')).toBeVisible()
    expect(screen.queryByText('Dữ liệu có thể đang cũ')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Thử đồng bộ lại' })).not.toBeInTheDocument()
  })

  it('shows stale fallback data and offers a manual retry when realtime is down', () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW)
    setOnline(true)
    const { onRetry } = renderBanner({
      lastUpdatedAt: NOW - CONNECTIVITY_STALE_AFTER_MS - 1,
      realtimeConnected: false,
    })
    expect(screen.getByText('Dữ liệu có thể đang cũ')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Thử đồng bộ lại' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('shows offline cached-data guidance and does not offer a pointless retry', () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW)
    setOnline(false)
    renderBanner({ realtimeConnected: false })
    expect(screen.getByText('Mất kết nối mạng')).toBeVisible()
    expect(screen.getByText(/Đang hiển thị dữ liệu gần nhất/)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Thử đồng bộ lại' })).not.toBeInTheDocument()
  })

  it('announces reconnect after the browser comes back online', () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW)
    setOnline(false)
    renderBanner({ realtimeConnected: false })
    expect(screen.getByText('Mất kết nối mạng')).toBeVisible()
    setOnline(true)
    fireEvent(window, new Event('online'))
    expect(screen.getByText('Đã kết nối lại')).toBeVisible()
    expect(screen.getByText('Hệ thống đang đồng bộ dữ liệu mới nhất.')).toBeVisible()
  })

  it('does not call terminal session data stale or offer retry', () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW)
    setOnline(true)
    renderBanner({
      terminal: true,
      realtimeConnected: false,
      lastUpdatedAt: NOW - 60_000,
    })
    expect(screen.getByText('Phiên đã kết thúc')).toBeVisible()
    expect(screen.queryByText('Dữ liệu có thể đang cũ')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Thử đồng bộ lại' })).not.toBeInTheDocument()
  })
})
