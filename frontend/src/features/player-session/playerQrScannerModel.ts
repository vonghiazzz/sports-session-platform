export const QR_SCAN_INTERVAL_MS = 100
export const QR_DUPLICATE_WINDOW_MS = 1_500

export function parsePlayerQrPath(rawValue: string): string | null {
  try {
    const url = new URL(rawValue.trim(), window.location.origin)
    if (url.origin !== window.location.origin) return null
    const match = url.pathname.match(/^\/player-session\/([^/]+)$/)
    if (match === null || match[1].length === 0) return null
    return '/player-session/' + match[1]
  } catch {
    return null
  }
}

export function shouldProcessQrFrame(
  lastDecodeAt: number,
  timestamp: number,
): boolean {
  return timestamp - lastDecodeAt >= QR_SCAN_INTERVAL_MS
}

export function isDuplicatePlayerScan(
  previous: { readonly path: string; readonly at: number } | null,
  path: string,
  now: number,
): boolean {
  return (
    previous !== null &&
    previous.path === path &&
    now - previous.at < QR_DUPLICATE_WINDOW_MS
  )
}
