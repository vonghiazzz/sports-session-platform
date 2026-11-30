// The browser handles installation and activation with its default lifecycle.
// With no fetch handler, the Sports app keeps its normal network behavior.
const playerSessionPath = /^\/player-session\/[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$/
const playerTurnTag = /^player-turn:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/

function isExactPlayerLocation(url, pathname) {
  return url.origin === self.location.origin &&
    url.pathname === pathname &&
    url.href === url.origin + pathname
}

function validatedPlayerPath(value) {
  if (typeof value === 'string' && playerSessionPath.test(value)) {
    const url = new URL(value, self.location.origin)
    if (isExactPlayerLocation(url, value)) return url.pathname
  }
  return null
}

async function openPlayerView(pathname) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  const playerView = windows.find((client) => {
    try {
      return isExactPlayerLocation(new URL(client.url), pathname)
    } catch {
      return false
    }
  })
  if (playerView) {
    await playerView.focus()
  } else {
    await self.clients.openWindow(pathname)
  }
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

  const url = validatedPlayerPath(message.url)
  const options = {
    body: message.body,
    icon: '/icons/sports-192.png',
    tag: `player-turn:${message.matchId.toLowerCase()}`,
    renotify: true,
  }
  if (url) options.data = { url }
  event.waitUntil(self.registration.showNotification(message.title, options).catch(() => {}))
})

self.addEventListener('notificationclick', (event) => {
  const notification = event.notification
  if (!playerTurnTag.test(notification.tag)) return

  notification.close()
  const pathname = validatedPlayerPath(notification.data?.url)
  if (pathname) event.waitUntil(openPlayerView(pathname).catch(() => {}))
})
