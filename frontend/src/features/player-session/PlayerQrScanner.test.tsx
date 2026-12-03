import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import jsQR from 'jsqr'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PlayerQrRescanButton } from './PlayerQrRescanButton'
import { PlayerQrScanner } from './PlayerQrScanner'
import {
  isDuplicatePlayerScan,
  parsePlayerQrPath,
  QR_DUPLICATE_WINDOW_MS,
  QR_SCAN_INTERVAL_MS,
  shouldProcessQrFrame,
} from './playerQrScannerModel'

vi.mock('jsqr', () => ({
  default: vi.fn(),
}))

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.mocked(jsQR).mockReset()
})

describe('parsePlayerQrPath', () => {
  it('accepts only Player View QR URLs on the current origin', () => {
    expect(
      parsePlayerQrPath(
        window.location.origin +
          '/player-session/550e8400-e29b-41d4-a716-446655440000',
      ),
    ).toBe('/player-session/550e8400-e29b-41d4-a716-446655440000')

    expect(
      parsePlayerQrPath(
        '  /player-session/550e8400-e29b-41d4-a716-446655440001  ',
      ),
    ).toBe('/player-session/550e8400-e29b-41d4-a716-446655440001')
    expect(parsePlayerQrPath('/player-session/token-123')).toBeNull()
    expect(parsePlayerQrPath('/player-session/550e8400-e29b-41d4-a716')).toBeNull()
    expect(parsePlayerQrPath('/sessions/session-1')).toBeNull()
    expect(
      parsePlayerQrPath(
        'https://example.com/player-session/550e8400-e29b-41d4-a716-446655440000',
      ),
    ).toBeNull()
  })
})

describe('QR scan guards', () => {
  it('throttles decode work to roughly 10 FPS', () => {
    expect(QR_SCAN_INTERVAL_MS).toBe(100)
    expect(shouldProcessQrFrame(1_000, 1_099)).toBe(false)
    expect(shouldProcessQrFrame(1_000, 1_100)).toBe(true)
    expect(shouldProcessQrFrame(1_000, 1_250)).toBe(true)
  })

  it('debounces the same accepted Player View path', () => {
    const previous = { path: '/player-session/token-1', at: 1_000 }

    expect(QR_DUPLICATE_WINDOW_MS).toBe(1_500)
    expect(
      isDuplicatePlayerScan(previous, '/player-session/token-1', 2_499),
    ).toBe(true)
    expect(
      isDuplicatePlayerScan(previous, '/player-session/token-1', 2_500),
    ).toBe(false)
    expect(
      isDuplicatePlayerScan(previous, '/player-session/token-2', 1_100),
    ).toBe(false)
  })
})

describe('PlayerQrRescanButton', () => {
  it('opens the camera scanner and shows permission recovery guidance', async () => {
    const user = userEvent.setup()
    const getUserMedia = vi.fn().mockRejectedValue(
      new DOMException('denied', 'NotAllowedError'),
    )
    vi.stubGlobal('navigator', {
      ...navigator,
      mediaDevices: { getUserMedia },
    })

    render(<PlayerQrRescanButton />)

    await user.click(screen.getByRole('button', { name: 'Quét lại QR' }))

    expect(
      screen.getByRole('heading', { name: 'Quét QR màn hình Người chơi' }),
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
      await screen.findByText(/Camera đang bị chặn/i),
    ).toHaveTextContent(/iPhone\/iPad/)
    expect(screen.getByText(/Android:/)).toBeVisible()
    expect(screen.getByText('Quét từ ảnh')).toBeVisible()
    expect(screen.getByLabelText('Hoặc dán liên kết màn hình Người chơi')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Đóng' }))
    expect(
      screen.queryByRole('heading', { name: 'Quét QR màn hình Người chơi' }),
    ).not.toBeInTheDocument()
  })
})

describe('PlayerQrScanner recovery inputs', () => {
  it('accepts a manually pasted Player View link, vibrates, and debounces duplicates', async () => {
    const user = userEvent.setup()
    const onScanned = vi.fn()
    const vibrate = vi.fn()
    vi.stubGlobal('navigator', {
      ...navigator,
      vibrate,
      mediaDevices: {
        getUserMedia: vi.fn().mockRejectedValue(new Error('camera unavailable')),
      },
    })

    render(<PlayerQrScanner onClose={vi.fn()} onScanned={onScanned} />)

    const input = screen.getByLabelText('Hoặc dán liên kết màn hình Người chơi')
    await user.type(input, '/player-session/550e8400-e29b-41d4-a716-446655440002')
    await user.click(screen.getByRole('button', { name: 'Mở link' }))

    expect(onScanned).toHaveBeenCalledTimes(1)
    expect(onScanned).toHaveBeenCalledWith('/player-session/550e8400-e29b-41d4-a716-446655440002')
    expect(vibrate).toHaveBeenCalledWith(80)

    await user.click(screen.getByRole('button', { name: 'Mở link' }))
    expect(onScanned).toHaveBeenCalledTimes(1)
    expect(
      screen.getByText('Mã này vừa được nhận. Không cần quét lại.'),
    ).toBeVisible()
  })

  it('rejects a same-origin Player path whose token is not a UUID', async () => {
    const user = userEvent.setup()
    const onScanned = vi.fn()
    vi.stubGlobal('navigator', {
      ...navigator,
      mediaDevices: {
        getUserMedia: vi.fn().mockRejectedValue(new Error('camera unavailable')),
      },
    })

    render(<PlayerQrScanner onClose={vi.fn()} onScanned={onScanned} />)

    await user.type(
      screen.getByLabelText('Hoặc dán liên kết màn hình Người chơi'),
      '/player-session/not-a-uuid',
    )
    await user.click(screen.getByRole('button', { name: 'Mở link' }))

    expect(onScanned).not.toHaveBeenCalled()
    expect(
      screen.getByText(/không phải màn hình Người chơi của website hiện tại/i),
    ).toBeVisible()
  })

  it('offers camera selection and torch when the browser exposes them', async () => {
    const user = userEvent.setup()
    const applyConstraints = vi.fn().mockResolvedValue(undefined)
    const stop = vi.fn()
    const track = {
      stop,
      getCapabilities: vi.fn().mockReturnValue({ torch: true }),
      getSettings: vi.fn().mockReturnValue({ deviceId: 'back-camera' }),
      applyConstraints,
    }
    const stream = {
      getTracks: vi.fn().mockReturnValue([track]),
      getVideoTracks: vi.fn().mockReturnValue([track]),
    }
    const getUserMedia = vi.fn().mockResolvedValue(stream)
    const enumerateDevices = vi.fn().mockResolvedValue([
      {
        deviceId: 'back-camera',
        groupId: 'group-1',
        kind: 'videoinput',
        label: 'Camera sau',
        toJSON: () => ({}),
      },
      {
        deviceId: 'front-camera',
        groupId: 'group-1',
        kind: 'videoinput',
        label: 'Camera trước',
        toJSON: () => ({}),
      },
    ])
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    vi.stubGlobal('requestAnimationFrame', vi.fn().mockReturnValue(1))
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    vi.stubGlobal('navigator', {
      ...navigator,
      mediaDevices: { getUserMedia, enumerateDevices },
    })

    render(<PlayerQrScanner onClose={vi.fn()} onScanned={vi.fn()} />)

    const cameraSelect = await screen.findByRole('combobox', {
      name: 'Chọn camera',
    })
    expect(cameraSelect).toBeVisible()
    expect(screen.getByRole('option', { name: 'Camera sau' })).toBeVisible()
    expect(screen.getByRole('option', { name: 'Camera trước' })).toBeVisible()

    const torchButton = await screen.findByRole('button', {
      name: 'Bật đèn pin',
    })
    await user.click(torchButton)
    expect(applyConstraints).toHaveBeenCalledWith({
      advanced: [{ torch: true }],
    })
    expect(
      screen.getByRole('button', { name: 'Tắt đèn pin' }),
    ).toHaveAttribute('aria-pressed', 'true')

    await user.selectOptions(cameraSelect, 'front-camera')
    await waitFor(() =>
      expect(getUserMedia).toHaveBeenCalledWith({
        audio: false,
        video: {
          deviceId: { exact: 'front-camera' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      }),
    )
  })

  it('decodes a Player View QR from an uploaded image', async () => {
    const user = userEvent.setup()
    const onScanned = vi.fn()
    const close = vi.fn()
    const drawImage = vi.fn()
    const getImageData = vi.fn().mockReturnValue({
      data: new Uint8ClampedArray([0, 0, 0, 255]),
      width: 1,
      height: 1,
    })
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue({
      drawImage,
      getImageData,
    } as unknown as CanvasRenderingContext2D)
    const bitmapClose = vi.fn()
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({
        width: 400,
        height: 400,
        close: bitmapClose,
      }),
    )
    vi.stubGlobal('navigator', {
      ...navigator,
      vibrate: vi.fn(),
      mediaDevices: {
        getUserMedia: vi.fn().mockRejectedValue(new Error('camera unavailable')),
      },
    })
    vi.mocked(jsQR).mockReturnValue({
      data: '/player-session/550e8400-e29b-41d4-a716-446655440003',
      binaryData: [],
      chunks: [],
      version: 1,
      location: {
        topRightCorner: { x: 1, y: 0 },
        topLeftCorner: { x: 0, y: 0 },
        bottomRightCorner: { x: 1, y: 1 },
        bottomLeftCorner: { x: 0, y: 1 },
        topRightFinderPattern: { x: 1, y: 0 },
        topLeftFinderPattern: { x: 0, y: 0 },
        bottomLeftFinderPattern: { x: 0, y: 1 },
        bottomRightAlignmentPattern: { x: 1, y: 1 },
      },
    })

    render(<PlayerQrScanner onClose={close} onScanned={onScanned} />)

    const file = new File(['qr'], 'player-qr.png', { type: 'image/png' })
    await user.upload(screen.getByLabelText('Chọn ảnh QR'), file)

    await waitFor(() =>
      expect(onScanned).toHaveBeenCalledWith('/player-session/550e8400-e29b-41d4-a716-446655440003'),
    )
    expect(drawImage).toHaveBeenCalled()
    expect(bitmapClose).toHaveBeenCalled()
  })
})
