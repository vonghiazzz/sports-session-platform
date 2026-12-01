import jsQR from 'jsqr'
import { useEffect, useRef, useState } from 'react'

export function parsePlayerQrPath(rawValue: string): string | null {
  try {
    const url = new URL(rawValue, window.location.origin)
    if (url.origin !== window.location.origin) return null
    const match = url.pathname.match(/^\/player-session\/([^/]+)$/)
    if (match === null || match[1].length === 0) return null
    return `/player-session/${match[1]}`
  } catch {
    return null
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
  const [message, setMessage] = useState('Đang mở camera…')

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
    }

    function scanFrame() {
      if (cancelled) return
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
        const image = context.getImageData(0, 0, canvas.width, canvas.height)
        const result = jsQR(image.data, image.width, image.height, {
          inversionAttempts: 'attemptBoth',
        })
        if (result !== null) {
          const path = parsePlayerQrPath(result.data)
          if (path !== null) {
            stop()
            onScanned(path)
            return
          }
          setMessage('QR này không phải mã Player View. Hãy quét mã do host cung cấp.')
        }
      }
      frameRef.current = requestAnimationFrame(scanFrame)
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMessage('Thiết bị này không hỗ trợ mở camera từ trình duyệt.')
        return
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        })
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
        setMessage('Đưa mã QR vào giữa khung hình.')
        frameRef.current = requestAnimationFrame(scanFrame)
      } catch {
        setMessage(
          'Không thể mở camera. Hãy cấp quyền Camera cho trình duyệt/PWA rồi thử lại.',
        )
      }
    }

    void start()
    return () => {
      cancelled = true
      stop()
    }
  }, [onScanned])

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
            <h2 id="player-qr-scanner-title">Quét QR Player View</h2>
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
        <p className="player-qr-status" aria-live="polite">{message}</p>
      </section>
    </div>
  )
}
