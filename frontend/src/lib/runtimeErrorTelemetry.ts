import { apiUrl } from '../api/apiConfig'

export type FrontendRuntimeErrorKind =
  | 'WINDOW_ERROR'
  | 'UNHANDLED_REJECTION'

export type FrontendRouteGroup =
  | 'HOST_HOME'
  | 'SESSION_SETUP'
  | 'LIVE_SESSION'
  | 'CHECK_IN'
  | 'PLAYERS'
  | 'PLAYER_DETAIL'
  | 'PLAYER_CAPABILITY'
  | 'PLAYER_APP'
  | 'PLAYER_SESSION'
  | 'OTHER'

let installed = false

export function classifyRuntimeRoute(pathname: string): FrontendRouteGroup {
  if (pathname === '/') return 'HOST_HOME'
  if (pathname === '/sessions/new') return 'SESSION_SETUP'
  if (pathname === '/player-app') return 'PLAYER_APP'
  if (/^\/player-session\/[^/]+$/.test(pathname)) return 'PLAYER_CAPABILITY'
  if (/^\/sessions\/[^/]+\/player\/[^/]+$/.test(pathname)) {
    return 'PLAYER_SESSION'
  }
  if (/^\/sessions\/[^/]+\/check-in$/.test(pathname)) return 'CHECK_IN'
  if (/^\/sessions\/[^/]+$/.test(pathname)) return 'LIVE_SESSION'
  if (pathname === '/players') return 'PLAYERS'
  if (/^\/players\/[^/]+$/.test(pathname)) return 'PLAYER_DETAIL'
  return 'OTHER'
}

export async function reportFrontendRuntimeError(
  kind: FrontendRuntimeErrorKind,
  pathname = window.location.pathname,
): Promise<void> {
  const body = {
    kind,
    routeGroup: classifyRuntimeRoute(pathname),
  }

  try {
    await fetch(apiUrl('/api/observability/frontend-errors'), {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      keepalive: true,
    })
  } catch {
    // Telemetry must never create a secondary application failure.
  }
}

export function installFrontendRuntimeErrorTelemetry(): void {
  if (installed || typeof window === 'undefined') return
  installed = true

  window.addEventListener('error', () => {
    void reportFrontendRuntimeError('WINDOW_ERROR')
  })
  window.addEventListener('unhandledrejection', () => {
    void reportFrontendRuntimeError('UNHANDLED_REJECTION')
  })
}
