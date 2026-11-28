// The browser handles installation and activation with its default lifecycle.
// With no fetch handler, the Sports app keeps its normal network behavior.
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

  event.waitUntil(self.registration.showNotification(message.title, {
    body: message.body,
    icon: '/icons/sports-192.png',
    tag: `player-turn:${message.matchId.toLowerCase()}`,
  }).catch(() => {}))
})
