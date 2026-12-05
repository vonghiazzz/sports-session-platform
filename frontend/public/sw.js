// One origin-wide service worker handles Player Web Push and notification clicks.
// No fetch handler is installed, so the SPA keeps its normal network behavior.
const playerAppPath = '/player-app'
const playerBootstrapPath = /^\/player-session\/[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$/
const playerTurnTag = /^player-turn:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/

function sameOrigin(url) {
  return url.origin === self.location.origin
}

function isPlayerClient(url) {
  return sameOrigin(url) &&
    (url.pathname === playerAppPath || playerBootstrapPath.test(url.pathname))
}

async function openPlayerView() {
  const windows = await self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true,
  })
  const playerView = windows.find((client) => {
    try {
      return isPlayerClient(new URL(client.url))
    } catch {
      return false
    }
  })

  if (playerView) {
    await playerView.focus()
    return
  }
  await self.clients.openWindow(playerAppPath)
}

self.addEventListener('push', (event) => {
  let message
  try {
    message = event.data?.json()
  } catch {
    return
  }

  if (
    message?.type !== 'PLAYER_TURN' ||
    typeof message.matchId !== 'string' ||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(message.matchId) ||
    typeof message.title !== 'string' || !message.title.trim() ||
    typeof message.body !== 'string' || !message.body.trim()
  ) {
    return
  }

  const options = {
    body: message.body,
    icon: '/icons/sports-192.png',
    tag: `player-turn:${message.matchId.toLowerCase()}`,
    renotify: true,
    data: { playerApp: true },
  }
  // Foreground Player View owns the local chime. OS push stays visible but
  // requests silence when a Player client is visible; Host windows do not qualify.
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }).catch(() => [])
    const foreground = windows.some(client => {
      try { return client.visibilityState === 'visible' && isPlayerClient(new URL(client.url)) }
      catch { return false }
    })
    await self.registration.showNotification(message.title, foreground
      ? { ...options, silent: true, renotify: false }
      : options)
  })().catch(() => {}))
})

self.addEventListener('notificationclick', (event) => {
  const notification = event.notification
  if (!playerTurnTag.test(notification.tag)) return

  notification.close()
  event.waitUntil(openPlayerView().catch(() => {}))
})
