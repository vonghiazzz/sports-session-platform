import jsQR from 'jsqr'
import {
  type ChangeEvent,
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import {
  isDuplicatePlayerScan,
  parsePlayerQrPath,
  shouldProcessQrFrame,
} from './playerQrScannerModel'

type TorchCapabilities = MediaTrackCapabilities & { readonly torch?: boolean }
type TorchConstraints = MediaTrackConstraintSet & { readonly torch?: boolean }

function permissionRecoveryMessage(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
      return 'Camera đang bị chặn. iPhone/iPad: mở Cài đặt → Safari/Chrome → Camera và cho phép. Android: mở thông tin ứng dụng trình duyệt → Quyền → Camera. Sau đó đóng và mở lại trình quét.'
    }
    if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') {
      return 'Không tìm thấy camera phù hợp. Hãy chọn camera khác, dùng ảnh QR hoặc dán liên kết màn hình Người chơi.'
    }
  }
  return 'Không thể mở camera. Hãy kiểm tra quyền Camera, thử camera khác, dùng ảnh QR hoặc dán liên kết màn hình Người chơi.'
}

function decodeCanvas(
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
): string | null {
  const image = context.getImageData(0, 0, canvas.width, canvas.height)
  return (
    jsQR(image.data, image.width, image.height, {
      inversionAttempts: 'attemptBoth',
    })?.data ?? null
  )
}

async function loadQrImage(file: File): Promise<{
  readonly source: CanvasImageSource
  readonly width: number
  readonly height: number
  readonly release: () => void
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file)
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      release: () => bitmap.close(),
    }
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image()
      element.onload = () => resolve(element)
      element.onerror = () => reject(new Error('image-load-failed'))
      element.src = objectUrl
    })
    return {
      source: image,
      width: image.naturalWidth || image.width,
      height: image.naturalHeight || image.height,
      release: () => URL.revokeObjectURL(objectUrl),
    }
  } catch (error) {
    URL.revokeObjectURL(objectUrl)
    throw error
  }
}

export function PlayerQrScanner({
  onClose,
  onScanned,
}: {
  readonly onClose: () => void
  readonly onScanned: (path: string) => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const frameRef = useRef<number | null>(null)
  const lastDecodeAtRef = useRef(0)
  const lastAcceptedRef = useRef<{ path: string; at: number } | null>(null)
  const [message, setMessage] = useState('Đang mở camera…')
  const [cameras, setCameras] = useState<readonly MediaDeviceInfo[]>([])
  const [selectedDeviceId, setSelectedDeviceId] = useState('')
  const [torchSupported, setTorchSupported] = useState(false)
  const [torchOn, setTorchOn] = useState(false)
  const [manualValue, setManualValue] = useState('')

  const acceptDecodedValue = useCallback(
    (rawValue: string) => {
      const path = parsePlayerQrPath(rawValue)
      if (path === null) {
        setMessage(
          'QR/link này không phải màn hình Người chơi của website hiện tại. Hãy dùng mã do người quản lý cung cấp.',
        )
        return false
      }

      const now = Date.now()
      const previous = lastAcceptedRef.current
      if (isDuplicatePlayerScan(previous, path, now)) {
        setMessage('Mã này vừa được nhận. Không cần quét lại.')
        return false
      }

      lastAcceptedRef.current = { path, at: now }
      setMessage('Đã nhận QR màn hình Người chơi.')
      navigator.vibrate?.(80)
      onScanned(path)
      return true
    },
    [onScanned],
  )

  useEffect(() => {
    let cancelled = false
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { willReadFrequently: true })

    function stop() {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      setTorchSupported(false)
      setTorchOn(false)
    }

    function scanFrame(timestamp: number) {
      if (cancelled) return
      if (shouldProcessQrFrame(lastDecodeAtRef.current, timestamp)) {
        lastDecodeAtRef.current = timestamp
        const video = videoRef.current
        if (
          video !== null &&
          context !== null &&
          video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
          video.videoWidth > 0 &&
          video.videoHeight > 0
        ) {
          const maxWidth = 960
          const scale = Math.min(1, maxWidth / video.videoWidth)
          canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
          canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
          context.drawImage(video, 0, 0, canvas.width, canvas.height)
          const decoded = decodeCanvas(canvas, context)
          if (decoded !== null && acceptDecodedValue(decoded)) {
            stop()
            return
          }
        }
      }
      frameRef.current = requestAnimationFrame(scanFrame)
    }

    async function getCameraStream() {
      const constraints: MediaStreamConstraints = {
        audio: false,
        video: selectedDeviceId
          ? {
              deviceId: { exact: selectedDeviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }
          : {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
      }

      try {
        return await navigator.mediaDevices.getUserMedia(constraints)
      } catch (error) {
        if (selectedDeviceId.length > 0) {
          return navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          })
        }
        throw error
      }
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMessage(
          'Thiết bị này không hỗ trợ camera từ trình duyệt. Hãy dùng ảnh QR hoặc dán liên kết màn hình Người chơi.',
        )
        return
      }

      try {
        const stream = await getCameraStream()
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }

        streamRef.current = stream
        const video = videoRef.current
        if (video === null) {
          stop()
          return
        }
        video.srcObject = stream
        await video.play()
        if (cancelled) {
          stop()
          return
        }

        const videoTrack = stream.getVideoTracks()[0]
        const capabilities =
          videoTrack?.getCapabilities?.() as TorchCapabilities | undefined
        setTorchSupported(capabilities?.torch === true)

        if (navigator.mediaDevices.enumerateDevices) {
          const devices = await navigator.mediaDevices.enumerateDevices()
          if (!cancelled) {
            const videoInputs = devices.filter(
              (device) => device.kind === 'videoinput',
            )
            setCameras(videoInputs)
            if (
              selectedDeviceId.length === 0 &&
              videoTrack?.getSettings().deviceId
            ) {
              setSelectedDeviceId(videoTrack.getSettings().deviceId ?? '')
            }
          }
        }

        setMessage('Đưa mã QR vào giữa khung hình.')
        lastDecodeAtRef.current = 0
        frameRef.current = requestAnimationFrame(scanFrame)
      } catch (error) {
        setMessage(permissionRecoveryMessage(error))
      }
    }

    void start()
    return () => {
      cancelled = true
      stop()
    }
  }, [acceptDecodedValue, selectedDeviceId])

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track?.applyConstraints) return
    const next = !torchOn
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as TorchConstraints],
      })
      setTorchOn(next)
    } catch {
      setTorchSupported(false)
      setTorchOn(false)
      setMessage('Camera này không cho phép bật đèn pin từ trình duyệt.')
    }
  }

  async function scanImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file === undefined) return

    try {
      const image = await loadQrImage(file)
      const canvas = document.createElement('canvas')
      const context = canvas.getContext('2d', { willReadFrequently: true })
      if (context === null) {
        image.release()
        setMessage('Không thể đọc ảnh QR trên thiết bị này.')
        return
      }
      const maxWidth = 1_280
      const scale = Math.min(1, maxWidth / image.width)
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      context.drawImage(image.source, 0, 0, canvas.width, canvas.height)
      image.release()
      const decoded = decodeCanvas(canvas, context)
      if (decoded === null) {
        setMessage('Không tìm thấy mã QR rõ ràng trong ảnh đã chọn.')
        return
      }
      acceptDecodedValue(decoded)
    } catch {
      setMessage('Không thể đọc ảnh này. Hãy chọn ảnh QR khác.')
    }
  }

  function submitManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (manualValue.trim().length === 0) {
      setMessage('Hãy dán liên kết màn hình Người chơi trước khi mở.')
      return
    }
    acceptDecodedValue(manualValue)
  }

  return (
    <div className="player-qr-backdrop" role="presentation">
      <section
        className="player-qr-scanner"
        role="dialog"
        aria-modal="true"
        aria-labelledby="player-qr-scanner-title"
      >
        <div className="player-qr-scanner-header">
          <div>
            <p className="eyebrow">Đổi phiên / quét lại</p>
            <h2 id="player-qr-scanner-title">Quét QR màn hình Người chơi</h2>
          </div>
          <button
            className="secondary-action-button"
            type="button"
            onClick={onClose}
          >
            Đóng
          </button>
        </div>

        <div className="player-qr-camera-frame">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            aria-label="Camera quét QR"
          />
          <div className="player-qr-target" aria-hidden="true" />
        </div>

        <div className="player-qr-camera-actions">
          {cameras.length > 1 && (
            <label>
              <span>Camera</span>
              <select
                aria-label="Chọn camera"
                value={selectedDeviceId}
                onChange={(event) => setSelectedDeviceId(event.target.value)}
              >
                {cameras.map((camera, index) => (
                  <option key={camera.deviceId} value={camera.deviceId}>
                    {camera.label || 'Camera ' + (index + 1)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {torchSupported && (
            <button
              className="secondary-action-button"
              type="button"
              aria-pressed={torchOn}
              onClick={() => void toggleTorch()}
            >
              {torchOn ? 'Tắt đèn pin' : 'Bật đèn pin'}
            </button>
          )}
          <label className="secondary-action-button player-qr-file-action">
            Quét từ ảnh
            <input
              type="file"
              accept="image/*"
              aria-label="Chọn ảnh QR"
              onChange={(event) => void scanImage(event)}
            />
          </label>
        </div>

        <form className="player-qr-manual" onSubmit={submitManual}>
          <label htmlFor="player-qr-manual-link">Hoặc dán liên kết màn hình Người chơi</label>
          <div>
            <input
              id="player-qr-manual-link"
              type="text"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder={window.location.origin + '/player-session/...'}
              value={manualValue}
              onChange={(event) => setManualValue(event.target.value)}
            />
            <button className="secondary-action-button" type="submit">
              Mở link
            </button>
          </div>
        </form>

        <p className="player-qr-status" aria-live="polite">{message}</p>
      </section>
    </div>
  )
}
